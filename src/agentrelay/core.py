"""AgentRelay · 在当前项目登记任务、交接、讨论与独立核验。"""

import argparse
import json
import os
import re
import sys
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path

from . import activity as feed
from . import arbitration as arb
from . import changes as delta
from . import review as qa
from . import scheduler
from .locking import exclusive
from .workspace import load_workspace


def bind(root):
    global ROOT, HERE, LOG, CONFIG
    ROOT, CONFIG = load_workspace(root)
    HERE = ROOT / ".agentrelay"
    LOG = HERE / "tasks"


STAGES = ("待认领", "进行中", "受阻", "待授权", "已批准待回填", "待复核", "已办", "已撤回")
CLOSED = STAGES[-2:]
ACTIONS = (
    "new",
    "deps",
    "claim",
    "update",
    "block",
    "request",
    "approve",
    "reject",
    "record",
    "submit",
    "accept",
    "return",
    "release",
    "withdraw",
    "reopen",
) + qa.EXTRA
ID_RE = r"[TW][0-9]{3,8}(?:-[A-Z0-9]+)?"


def next_id(tasks, prefix="T"):
    nums = [int(k[1:]) for k in tasks if re.fullmatch(prefix + r"[0-9]+", k)]
    return f"{prefix}{max(nums, default=0) + 1:03}"


def now():
    return datetime.now().astimezone().replace(microsecond=0)


def check(ok, msg):
    if not ok:
        raise ValueError(msg)


@contextmanager
def lock(name):
    LOG.mkdir(exist_ok=True)
    with exclusive(HERE / name):
        yield


def read(path):
    return path.read_text(encoding="utf-8-sig")


def history():
    tasks = {}
    for p in sorted(LOG.glob("*/*.json")):
        e = json.loads(read(p))
        ident = p.parent.name
        h = tasks.setdefault(ident, [])
        check(
            e["id"] == ident
            and e["rev"] == len(h) + 1
            and p.stem == f"{e['rev']:05}"
            and e["state"] in STAGES
            and all(q in e for q in ("at", "who", "owner", "note", "title", "files", "action")),
            f"记录异常，暂停写入 {p}",
        )
        h.append(e)
    return tasks


def scope(files):
    result = []
    for f in files:
        check(
            f.strip()
            and ".." not in Path(f).parts
            and not Path(f).drive
            and not Path(f).root
            and not any(c in f for c in '*?:<>|"')
            and all(part == part.rstrip(" .") for part in Path(f).parts),
            "请用工作区相对路径，不用通配符",
        )
        path = (ROOT / f).resolve()
        check(path == ROOT / f, "请不要通过链接或目录联接申报范围")
        check(path != ROOT and path.is_relative_to(ROOT), "范围必须在项目根目录内")
        check(
            path.parts[len(ROOT.parts)].casefold() not in (".agentrelay", ".git"),
            "不能申报内部目录",
        )
        result.append(path.relative_to(ROOT).as_posix())
    return sorted(set(result))


def conflicts(a, b):
    return any(
        Path(x) == Path(y) or Path(x) in Path(y).parents or Path(y) in Path(x).parents
        for x in a
        for y in b
    )


def transition(tasks, a, confirm=input):
    op, i, who, note = a.action, a.id, a.who.strip(), a.note.strip()
    check(re.fullmatch(ID_RE, i), "任务编号示例：T101 / W101 / T101-API")
    check(who and note, "需署名并写明具体进展或理由")
    h = tasks.get(i, [])
    check(op == "return" or not getattr(a, "issue", None), "--issue 仅用于退修")
    check(
        op == "arb-report" or not (getattr(a, "verdict", None) or getattr(a, "keep", None)),
        "仲裁参数仅用于 arb-report",
    )
    if op != "link-fix":
        check(
            not getattr(a, "source", None) and getattr(a, "source_rev", None) is None,
            "来源参数仅用于 link-fix",
        )
    if op not in ("new", "raise-level"):
        check(
            not getattr(a, "level", None) and not getattr(a, "human", False),
            "分级只在新建或上调风险时指定",
        )
    if op == "new":
        check(not h and a.title and a.title.strip(), "任务已存在或未写标题")
        a.default_level = CONFIG["default_level"]
        e = dict(
            id=i,
            title=a.title.strip(),
            owner="",
            state="待认领",
            files=scope(a.files),
            priority=a.priority,
        )
        qa.define(e, a)
    else:
        check(h, "没有这项任务")
        e = h[-1].copy()
        check(a.rev == len(h), f"需按最新版本操作，当前为 -r {len(h)}。先查看 show {i}")
        e.setdefault("level", qa.level(e))
        e["human"] = e["level"] == "L4" or (e["level"] == "L2" and bool(e.get("human")))
        e.setdefault("returns", sum(x["action"] in ("return", "revise") for x in h))
        stage = qa.phase(arb.view(h))
        if stage in arb.OPTIONS:
            allowed = arb.OPTIONS[stage] + ["withdraw"]
            if qa.phase(e) == "核验中":
                allowed += ["unassign"]
            if stage == "待仲裁" and e["state"] in ("进行中", "受阻"):
                allowed += ["update", "block", "submit"]
            check(
                op in allowed,
                "已触发连续退修仲裁。独立第三位认领者请先 arb-take，核对 brief 后用 arb-report 登记，或 unassign 释放原核验",
            )
        if op in ("claim", "link-fix", "approve", "reject", "withdraw"):
            check(
                qa.ident(who) not in arb.arbiters(h), "仲裁者不得转任执行、关联提交或人工决定角色"
            )
        s = e["state"]
        owner = qa.ident(e["owner"]) == qa.ident(who)
        working = s in ("进行中", "受阻")
        if op == "deps":
            check(not a.files, "调整前置时不可更换写入范围")
        elif op == "claim":
            check(s == "待认领", "当前无法认领")
            e.update(owner=who, state="进行中")
        elif op == "link-fix":
            qa.link_fix(tasks, h, e, a)
            check(
                not arb.arbiters(h).intersection(qa.ident(v) for v in e["fixLink"]["excluded"]),
                "仲裁者不能参与关联整改",
            )
        elif op in ("update", "block", "request", "submit", "release"):
            check(owner and working, "仅负责人可更新进行中或受阻的任务")
            e["state"] = dict(
                update="进行中", block="受阻", request="待授权", submit="待复核", release="待认领"
            )[op]
            if op == "release":
                e["owner"] = ""
            if op == "request":
                check(
                    a.risk and a.rollback and a.risk.strip() and a.rollback.strip(),
                    "请填 --risk 和 --rollback",
                )
                e.update(risk=a.risk, rollback=a.rollback, request=note, requestRev=len(h) + 1)
            if op == "submit":
                check(a.test and a.test.strip(), "请填 --test 说明实际检查与局限")
                e.update(test=a.test.strip(), result=note)
                qa.submit(e, a, len(h) + 1)
        elif op in ("approve", "reject", "withdraw"):
            check(
                (op == "withdraw" and s not in CLOSED)
                or (op == "reject" and s in ("待授权", "已批准待回填"))
                or (op == "approve" and s == "待授权"),
                "不符合当前审批状态",
            )
            check(qa.independent(h, who), "执行人不得自批")
            check(not a.files, "不能在审批时变更范围")
            print(json.dumps(h[-1], ensure_ascii=False, indent=2))
            if op == "approve":
                print("仅本次申请，批准后24小时内限执行一次，范围变化或未执行须重新申请。")
            token = f"{op} {i} {len(h)}"
            check(
                confirm("仅项目负责人本人操作。核对对象，决定及版本后输入 " + token + " > ")
                == token,
                "未确认，不登记决定",
            )
            e["state"] = dict(approve="已批准待回填", reject="受阻", withdraw="已撤回")[op]
            if op == "approve":
                e["until"] = (now() + timedelta(hours=24)).isoformat()
        elif op == "record":
            check(owner and s == "已批准待回填", "仅负责人可回填已批准事项")
            check(a.outcome in ("完成", "失败", "未执行"), "请填写 --outcome 完成/失败/未执行")
            e["state"] = "进行中" if a.outcome == "完成" else "受阻"
            e["outcome"] = a.outcome
        elif op in qa.PEER + qa.HUMAN + arb.OPS + ("raise-level",):
            if op in ("accept", "signoff"):
                qa.check_sources(tasks, e)
            qa.apply(h, e, a, confirm)
        elif op == "reopen":
            check(s in CLOSED, "只能重开归档任务")
            qa.reset(e)
            e.pop("arbitration", None)
            e.pop("baseline", None)
            e.update(state="待认领", owner="")
        else:
            raise ValueError("未知操作")
        if a.files:
            check(op in ("update", "claim"), "仅认领和进展更新可以重新声明工作范围")
            e["files"] = scope(a.files)
    scheduler.configure(tasks, e, a)
    scheduler.guard(tasks, e, op, conflicts)
    if op == "withdraw":
        qa.reset(e)
    if e["state"] not in CLOSED + ("待认领",):
        for k, events in tasks.items():
            x = events[-1]
            if k != i and x["state"] not in CLOSED + ("待认领",):
                check(
                    not conflicts(e["files"], x["files"]),
                    f"与 {k} {x['owner']} 写入范围冲突，请先协调",
                )
    e.update(who=who, at=now().isoformat(), note=note, rev=len(h) + 1, action=op)
    if op in ("submit", "link-fix") or op == "arb-take":
        e["baseline"] = arb.baseline(h + [e])
    if op in ("submit", "unassign") and arb.streak(h) >= 2:
        e["phase"] = "待仲裁"
    if e["state"] != "已批准待回填":
        e.pop("until", None)
    if e["state"] not in ("已批准待回填", "待授权"):
        for field in ("request", "requestRev", "risk", "rollback"):
            e.pop(field, None)
    if op != "record":
        e.pop("outcome", None)
    if e["state"] not in ("待复核", "已办"):
        e.pop("test", None)
        e.pop("result", None)
    # 保持状态推演无文件写入；核对清单只在正式登记锁内进行。
    e.pop("delta", None)
    e.pop("passed", None)
    return e


def write_event(e, a=None):
    if e["rev"] > 1:
        current = history()
        previous = current[e["id"]]
        check(len(previous) + 1 == e["rev"], "版本变化，重新读取任务")
        scheduler.guard(current, e, e["action"], conflicts)
        if e["action"] in ("link-fix", "accept", "signoff"):
            qa.check_sources(current, e)
        if e["action"] == "link-fix" and qa.ident(e["who"]) != qa.ident(previous[-1]["owner"]):
            last = feed.status(sys.modules[__name__], previous)["last"]
            check(
                not last or last["action"] != "pulse",
                "原负责人已上报本轮修订进展，请由其核对后提交关联",
            )
        feed.guard(
            sys.modules[__name__], previous, "submit" if e["action"] == "link-fix" else e["action"]
        )
        delta.register(sys.modules[__name__], current, previous, e, a)
    folder = LOG / e["id"]
    folder.mkdir(exist_ok=True)
    with (folder / f"{e['rev']:05}.json").open("x", encoding="utf-8") as out:
        json.dump(e, out, ensure_ascii=False, indent=2)
        out.flush()
        os.fsync(out.fileno())


def domain(e):
    return (e if isinstance(e, str) else e["id"])[0]


def run(argv):
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "action",
        choices=ACTIONS
        + feed.AGENT
        + feed.DISCUSS
        + ("discussion", "inbox", "show", "list", "plan", "review", "peer", "brief", "handoff"),
    )
    cli.add_argument("--topic", help="discuss 的议题号或标题，discussion 可按议题检索")
    cli.add_argument("--change", choices=delta.TYPES, help="任务提交或交接预判的变更类型")
    cli.add_argument("--passed", help="退修时由独立复核人记录已核项目及证据")
    cli.add_argument(
        "--dep-file", action="append", help="附加只读依赖文件，可重复；不填沿用上次提交"
    )
    cli.add_argument("--page", type=int, default=1, help="交接单分页，从1开始")
    cli.add_argument("--issue-id", help="交接单按编号查看一项退修原文")
    cli.add_argument("--kind", choices=["all", "T", "W"], default="all")
    cli.add_argument("id", nargs="?", default="")
    cli.add_argument("-r", "--rev", type=int)
    cli.add_argument("-u", "--who", default="")
    cli.add_argument("-m", "--note", default="")
    cli.add_argument("-f", "--files", action="append", default=[])
    cli.add_argument("--after", action="append", help="认领前须已验证的任务号，可重复")
    cli.add_argument("--join", action="append", help="允许先做，提交前须已验证的任务号，可重复")
    cli.add_argument("--clear-deps", action="store_true", help="deps 清空前置，须填写变更原因")
    cli.add_argument("--priority", choices=["P1", "P2", "P3"], default="P2")
    cli.add_argument("--level", choices=qa.LEVELS)
    cli.add_argument("--human", action="store_true", help="L2 追加人工终审")
    cli.add_argument("--seq", type=int)
    cli.add_argument("--source", help="link-fix 的已验证来源任务号")
    cli.add_argument("--source-rev", type=int, help="来源当前记录版本（整数）")
    cli.add_argument(
        "--issue",
        action="append",
        help="退修逐项填写，严重在前。新增|说明、遗留|原编号|说明、整改引入|说明",
    )
    cli.add_argument("--verdict", choices=arb.VERDICTS)
    cli.add_argument("--keep", help="部分成立时用逗号列出本轮保留编号")
    cli.add_argument("--major", type=int)
    cli.add_argument("--minor", type=int)
    for arg in [
        "next",
        "impact",
        "advice",
        "title",
        "risk",
        "rollback",
        "test",
        "outcome",
        "method",
        "evidence",
        "specialty",
        "challenge",
        "version",
    ]:
        cli.add_argument("--" + arg)

    a = cli.parse_args(argv)
    check(not a.passed or a.action == "return", "--passed 仅用于独立退修")
    check(not a.change or a.action in ("handoff", "submit"), "--change 仅用于 handoff 或 submit")
    check(
        not a.dep_file or a.action in ("handoff", "submit"), "--dep-file 仅用于 handoff 或 submit"
    )
    check(not a.topic or a.action in ("discuss", "discussion"), "议题只用于 discuss 或 discussion")
    check(
        a.action == "handoff" or not a.issue_id and (a.page == 1 or a.action == "discussion"),
        "分页用于 handoff 或 discussion，按编号定位仅用于 handoff",
    )
    check(a.kind == "all" or a.action == "list", "--kind 仅用于 list")
    if a.action not in ("new", "deps"):
        check(not (a.after or a.join or a.clear_deps), "前置参数仅用于 new 或 deps")
    if a.action in ("review", "peer"):
        check(sys.stdin.isatty(), "请用本机交互终端")
        with lock("write.lock"):
            review_tasks = history()
        if not qa.menu(review_tasks, a):
            return
    if a.action == "handoff":
        with lock("write.lock"):
            tasks = history()
            check(a.id in tasks, "没有这项任务")
            h = tasks[a.id]
            b = sys.modules[__name__]
            status = feed.status(b, h)
        delta.handoff(b, tasks, h, status, a)
        return
    manual = a.action in ("approve", "reject", "withdraw") + qa.HUMAN
    if manual:
        check(sys.stdin.isatty(), "请由项目负责人在本机交互终端确认")
        with lock("write.lock"):
            snapshot_before = history()
        decision = transition(snapshot_before, a)
    with lock("write.lock"):
        tasks = history()
        b = sys.modules[__name__]
        if a.action == "discussion":
            check(a.id in tasks and a.page > 0, "请检查任务号及页码")
            s = feed.status(b, tasks[a.id])
            rows = [
                x
                for x in reversed(s["events"])
                if x["action"] == "discuss" and (a.topic or "") in x["topic"]
            ]
            print(
                a.id,
                "r" + str(tasks[a.id][-1]["rev"]),
                "--seq",
                s["seq"],
                "讨论",
                len(rows),
                "条，最新在前，第",
                a.page,
                "页，每页一条",
            )
            for x in rows[a.page - 1 : a.page]:
                print("#" + str(x["seq"]), x["at"], x["who"], x["topic"])
                print(x["note"])
                if x["evidence"]:
                    print("依据", x["evidence"])
                print("接续", x["next"])
            return
        if a.action in feed.AGENT + feed.DISCUSS:
            x = feed.push(b, tasks, vars(a))
            if x["action"] == "discuss":
                print(
                    "已追加讨论",
                    x["id"],
                    "r" + str(x["rev"]),
                    "#" + str(x["seq"]),
                    x["who"],
                    x["topic"],
                )
                return
            print(json.dumps(x, ensure_ascii=False))
            return
        if a.action == "inbox":
            feed.inbox(b, tasks, a.id)
            return
        if a.action in ("list", "plan"):
            result = scheduler.plan(
                tasks, conflicts, {i: feed.status(b, h) for i, h in tasks.items()}, who=a.who
            )
            if a.action == "plan":
                from .planning import report

                report(tasks, result, a.id)
                return
            for key_domain, heading in CONFIG["tracks"].items():
                if a.kind not in ("all", key_domain):
                    continue
                bucket = [(k, h) for k, h in tasks.items() if domain(k) == key_domain]
                print(heading, f"共 {len(bucket)} 项", "下号", next_id(tasks, key_domain))
                for k, h in bucket:
                    e = arb.view(h)
                    if qa.phase(e) in arb.OPTIONS and arb.info(h, now())["overdue"]:
                        print(k, "仲裁超过24小时，请负责人协调")
                    item = result["items"][k]
                    print(
                        k,
                        "r" + str(e["rev"]),
                        qa.level(e),
                        qa.phase(e),
                        e["owner"],
                        e.get("reviewer", "")
                        if qa.phase(e) == "核验中"
                        else e.get("arbiter")
                        or (h[-1].get("reviewer", "") if qa.phase(h[-1]) == "核验中" else ""),
                        e["title"],
                        " · ".join(item["notes"]),
                    )
            feed.inbox(b, tasks)
            return
        if a.action == "brief":
            check(a.id in tasks, "无此任务")
            h = tasks[a.id]
            e = h[-1]
            brief = dict(
                id=e["id"],
                rev=e["rev"],
                level=qa.level(e),
                phase=qa.phase(arb.view(h)),
                title=e["title"],
                requirements=h[0]["note"],
                sources=e.get("selfEvidence", ""),
                version=e.get("version", ""),
            )
            brief["plan"] = scheduler.plan(tasks, conflicts, {a.id: feed.status(b, h)})["items"][
                a.id
            ]
            if arb.rounds(arb.cycle(h)):
                brief["arbitration"] = arb.info(h, now())
            if e.get("fixLink"):
                brief["fixLink"] = e["fixLink"]
            print(json.dumps(brief, ensure_ascii=False, indent=2))
            return
        if a.action == "show":
            check(a.id in tasks, "无此任务")
            current = arb.view(tasks[a.id])
            print(qa.level(current), qa.phase(current))
            if qa.phase(current) == "待仲裁":
                print(
                    "用 brief 核对编号及回避名单，再 arb-take。若已有在途核验人，须由其本人转入或 unassign。"
                )
            elif qa.phase(current) == "仲裁中":
                print("仲裁人用 brief 核对编号与整改版本，再由本人 arb-report 或 arb-release。")
            print(json.dumps(tasks[a.id], ensure_ascii=False, indent=2))
            feed.inbox(b, tasks, a.id)
            return
        if manual:
            check(snapshot_before[a.id] == tasks.get(a.id), "审批期间记录变更，请重新查看")
            e = decision
        else:
            e = transition(tasks, a)
        write_event(e, a)
        print(
            "已登记",
            e["id"],
            e["rev"],
            qa.level(e),
            qa.phase(arb.view(tasks.get(e["id"], []) + [e])),
        )
