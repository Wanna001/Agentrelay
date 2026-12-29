"""按已登记的任务依赖和写入范围计算实时建议，不另存待办状态。"""

import re
from graphlib import CycleError, TopologicalSorter

from . import review as qa

FIELDS = ("after", "join")
ID = r"[TW][0-9]{3,8}(?:-[A-Z0-9]+)?"
CLOSED = ("已办", "已撤回")
GROUPS = (
    "本批可领",
    "可并行准备",
    "候选冲突",
    "等待前置",
    "等待路径",
    "执行中",
    "等待核验",
    "需跟进",
    "已归档",
)


def refs(e):
    return e.get("after", []) + e.get("join", [])


def configure(tasks, e, args):
    """只有显式登记产生硬约束。修改仅限未开始的任务创建人。"""
    op = args.action
    supplied = any(getattr(args, k, None) is not None for k in FIELDS)
    clear = getattr(args, "clear_deps", False)
    if op == "deps":
        h = tasks[e["id"]]
        qa.need(
            e["state"] == "待认领" and qa.ident(h[0]["who"]) == qa.ident(args.who),
            "仅创建者可调整待认领任务的前置关系，请先协调交接",
        )
        qa.need(supplied != clear, "请列全前置，或单独用 --clear-deps 清空")
    else:
        qa.need(not clear and (not supplied or op == "new"), "前置关系仅可在 new 或 deps 登记")
    if not supplied and not clear:
        return
    for field in FIELDS:
        values = []
        for raw in getattr(args, field, None) or []:
            parts = re.split(r"[,，\s]+", raw.strip().upper())
            for key in parts:
                qa.need(
                    re.fullmatch(ID, key) and key != e["id"] and key in tasks,
                    f"前置任务 {key} 不存在、格式错误或指向自己",
                )
                qa.need(key not in values, f"前置任务重复 {key}")
                values.append(key)
        e[field] = values
    qa.need(not set(e["after"]).intersection(e["join"]), "同一前置不能同时用于认领和提交")
    graph = {i: refs(h[-1]) for i, h in tasks.items()}
    graph[e["id"]] = refs(e)
    try:
        TopologicalSorter(graph).prepare()
    except CycleError as ex:
        raise ValueError("形成循环依赖：" + " → ".join(ex.args[1])) from None


def reason(tasks, key, memo):
    if key in memo:
        return memo[key]
    if key not in tasks:
        return "任务缺失"
    x = tasks[key][-1]
    if not qa.verified_source(x):
        phase = qa.phase(qa.arb.view(tasks[key]))
        return "核验信息不全" if phase == "已验证" else phase
    memo[key] = "循环依赖"
    for pre in refs(x):
        if reason(tasks, pre, memo) or x.get("depRevs", {}).get(pre) != tasks[pre][-1]["rev"]:
            memo[key] = "上游 " + pre + " 已变化，需重核"
            return memo[key]
    memo[key] = ""
    return ""


def pending(tasks, e, fields=FIELDS, memo=None):
    memo = {} if memo is None else memo
    return [
        key + "（" + why + "）"
        for field in fields
        for key in e.get(field, [])
        if (why := reason(tasks, key, memo))
    ]


def path_wait(tasks, e, conflicts):
    """已认领会持有路径直至关闭。不得抢占尚未完成的祖先的产出路径。"""
    todo = list(refs(e))
    seen = set()
    clashes = []
    while todo:
        k = todo.pop()
        if k in seen or k not in tasks:
            continue
        seen.add(k)
        x = tasks[k][-1]
        if x["state"] not in CLOSED and conflicts(e["files"], x["files"]):
            clashes.append(k)
        todo.extend(refs(x))
    return sorted(clashes)


def guard(tasks, e, op, conflicts):
    if not refs(e):
        return
    start = ("claim", "update", "request", "approve")
    submit = ("submit", "link-fix")
    finish = ("accept", "signoff", "sample")
    if op not in start + submit + finish:
        return
    waits = pending(tasks, e, ("after",) if op in start else FIELDS)
    qa.need(not waits, "请先完成前置并通过核验：" + "、".join(waits))
    clashes = path_wait(tasks, e, conflicts)
    qa.need(not clashes, "需为前置任务保留写入路径：" + "、".join(clashes))
    versions = {key: tasks[key][-1]["rev"] for key in refs(e)}
    if op in submit:
        e["depRevs"] = versions
    if op in finish:
        qa.need(
            e.get("depRevs") == versions, "提交后前置版本变化，请先退修或重开，再对齐新版本提交"
        )


def hints(tasks, i):
    # 文本提及仅作提示，不自动增加依赖。
    first = tasks[i][0]
    text = first["title"] + " " + first["note"]
    linked = set(refs(tasks[i][-1]))
    messages = []
    mentioned = sorted(
        (set(re.findall(r"(?<![A-Z0-9])" + ID + r"(?![A-Z0-9-])", text)) & tasks.keys())
        - linked
        - {i}
    )

    def label(k):
        last = tasks[k][-1]
        return f"{k} r{last['rev']}（{qa.phase(qa.arb.view(tasks[k]))}）"

    if mentioned:
        messages.append("描述提及 " + "、".join(map(label, mentioned)) + "，请核对关联版本")
    return messages


def plan(tasks, conflicts, streams=None, who=""):
    streams = streams or {}
    latest = {i: h[-1] for i, h in tasks.items()}
    held = {i: e for i, e in latest.items() if e["state"] not in CLOSED + ("待认领",)}
    children = {i: [] for i in tasks}
    for i, e in latest.items():
        for key in refs(e):
            if key in children:
                children[key].append(i)
    memo = {}
    # 分层只计算尚未验证的交付依赖。已可准备的任务无需等到该层才开工。
    graph = {i: [k for k in refs(x) if reason(tasks, k, memo)] for i, x in latest.items()}
    levels = {}
    for key in TopologicalSorter(graph).static_order():
        levels[key] = 1 + max((levels[k] for k in graph.get(key, ())), default=0)
    items = {}
    batch = []

    def order(i):
        return latest[i]["priority"], tasks[i][0]["at"], i

    for i in sorted(tasks, key=order):
        e = latest[i]
        st = streams.get(i, {})
        stage = qa.phase(qa.arb.view(tasks[i]))
        before = pending(tasks, e, ("after",), memo)
        join = pending(tasks, e, ("join",), memo)
        blocked = (
            []
            if e["state"] in CLOSED
            else [k for k, x in held.items() if i != k and conflicts(e["files"], x["files"])]
        )
        notes = []
        peers = []
        if before:
            notes.append("认领前等 " + "、".join(before))
        if join:
            notes.append("提交前等 " + "、".join(join))
        if blocked:
            notes.append("写入占用 " + "、".join(blocked))
        reserved = (
            set() if e["state"] in CLOSED else set(path_wait(tasks, e, conflicts)) - set(blocked)
        )
        if reserved:
            blocked.extend(sorted(reserved))
            notes.append("为前置保留路径 " + "、".join(sorted(reserved)))
        stale = e["state"] in ("待复核", "已办") and any(
            k not in latest or e.get("depRevs", {}).get(k) != latest[k]["rev"] for k in refs(e)
        )
        if stale:
            notes.append("前置版本变化，须重新对齐")
        if e["state"] in CLOSED:
            group = "已归档"
        elif st.get("hold") or st.get("escalate") or st.get("ask"):
            group = "需跟进"
            notes.append(
                "已暂停" if st.get("hold") else "待指导" if st.get("escalate") else "待补证"
            )
        elif before:
            group = "等待前置"
        elif blocked:
            group = "等待路径"
        elif e["state"] == "待认领":
            peers = [k for k in batch if conflicts(e["files"], latest[k]["files"])]
            if peers:
                group = "候选冲突"
                notes.append("不可与 " + "、".join(peers) + " 同时写入，可择一先领")
            else:
                batch.append(i)
                group = "可并行准备" if join else "本批可领"
        elif stale or (join and e["state"] == "待复核"):
            group = "需跟进"
        elif e["state"] == "待复核":
            group = "等待核验" if stage in ("待交叉核验", "核验中", "待人工终审") else "需跟进"
        elif e["state"] == "进行中" and stage not in qa.arb.OPTIONS:
            group = "执行中"
        else:
            group = "需跟进"
        items[i] = dict(
            group=group,
            notes=notes,
            depth=levels[i],
            stage=stage,
            after=e.get("after", []),
            join=e.get("join", []),
            children=children[i],
            hints=hints(tasks, i),
            blocked=blocked,
            peers=peers,
            waiting=before,
            merging=join,
            stale=stale,
        )
    ranking = sorted(items, key=lambda i: (GROUPS.index(items[i]["group"]), levels[i], *order(i)))
    from .planning import enrich

    return enrich(dict(batch=batch, items=items, order=ranking), tasks, streams, who)


def display(tasks, result, key=""):
    qa.need(not key or key in tasks, "没有这项任务")
    print("建议并行认领（含可先准备）", "、".join(result["batch"]) or "暂无")
    for i in [key] if key else result["order"]:
        x = result["items"][i]
        e = tasks[i][-1]
        if not key and x["group"] == "已归档" and not (x["stale"] or x["waiting"] or x["merging"]):
            continue
        print(f"{i} r{e['rev']} {e['priority']} {x['group']} · {x['stage']} · {e['title']}")
        if x["depth"] > 1:
            print("  交付顺序 第" + str(x["depth"]) + "层（仅计未验证前置）")
        for label, field in [("认领前", "after"), ("提交前", "join"), ("下游", "children")]:
            if x[field]:
                print("  " + label + "  " + "、".join(x[field]))
        for note in x["notes"]:
            print("  " + note)
        for msg in x["hints"]:
            print("  建议（不拦截） " + msg)
