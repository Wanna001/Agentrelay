"""从不可变的任务事件推导连续退修。第三方只出具处理意见，不能验收。"""

import re
from datetime import datetime, timedelta

OPS = ("arb-take", "arb-release", "arb-report")
OPTIONS = {"待仲裁": ["arb-take"], "仲裁中": ["arb-report", "arb-release"]}
VERDICTS = ("支持执行方", "支持核验方", "部分成立", "另立任务", "证据不足")
HOURS = 24
from . import review as qa


def cycle(h):
    start = next((i for i in range(len(h) - 1, -1, -1) if h[i]["action"] == "reopen"), 0)
    return h[start:]


def rounds(h):
    return [x for x in h if x["action"] == "return"]


def streak(h):
    n = 0
    for x in reversed(h):
        if x["action"] in ("reopen", "accept", "resolve", "revise", "arb-report", "withdraw"):
            break
        n += x["action"] == "return"
    return n


def view(h):
    """只投影当前阶段。旧版在途修订可重提，正式认领仲裁后锁定版本。"""
    e = h[-1]
    if (
        e.get("owner")
        and e["state"] in ("进行中", "受阻", "待复核")
        and qa.phase(e) not in ("仲裁中", "争议待裁定", "待人工终审")
        and streak(h) >= 2
    ):
        return dict(e, state="待复核", phase="待仲裁")
    return e


def baseline(h):
    first = next((x for x in cycle(h) if x["action"] in ("submit", "link-fix")), None)
    if not first:
        return None
    return dict(
        rev=first["rev"],
        requirements=h[0]["note"],
        files=first["files"],
        version=first.get("version", ""),
        level=qa.level(first),
    )


def items(x, n):
    if x.get("issues"):
        return x["issues"]
    # 历史自由文本只按明确标题拆分；不能逐项定位则保留整条意见。
    msg = x["note"]
    matches = list(re.finditer(r"(严重|一般)(?:[①-⑳]|\d+(?=【))", msg))
    if matches and [m[1] for m in matches] == ["严重"] * (x.get("major") or 0) + ["一般"] * (
        x.get("minor") or 0
    ):
        rows = [
            (m[1], msg[m.end() : matches[j + 1].start() if j + 1 < len(matches) else None].strip())
            for j, m in enumerate(matches)
        ]
    else:
        rows = [("原记录", msg)]
    return [
        dict(id=f"{x['id']}-R{n}-{j:03}", severity=k, kind="历史记录", text=t)
        for j, (k, t) in enumerate(rows, 1)
    ]


def record_issues(h, e, a):
    n = len(rounds(h)) + 1
    entries = getattr(a, "issue", None) or []
    total = e["major"] + e["minor"]
    qa.need(total > 0, "退修需填写至少一项未解决问题")
    if not entries and total == 1:
        entries = ["新增|" + a.note.strip()]
    qa.need(len(entries) == total, "请按先严重后一般逐项填写 --issue，条数须等于未解决问题总数")
    last = rounds(cycle(h))
    previous = {it["id"]: it for it in items(last[-1], n - 1)} if last else {}
    prior_text = {qa.ident(it["text"]) for it in previous.values()}
    current_text = set()
    used = set()
    result = []
    for j, entry in enumerate(entries, 1):
        kind, _, text = entry.partition("|")
        kind = kind.strip()
        key = f"{e['id']}-R{n}-{j:03}"
        if kind == "遗留":
            key, _, text = text.partition("|")
            key = key.strip()
            qa.need(key in previous and key not in used, "遗留编号必须来自上一轮，且不可重复")
        else:
            qa.need(qa.ident(text) not in prior_text, "上轮相同问题请使用遗留编号并附本轮复测依据")
            qa.need(
                kind == "新增" or (last and kind == "整改引入"),
                "格式为 新增|说明、整改引入|说明 或 遗留|原编号|说明",
            )
        qa.need(text.strip(), "问题须写清位置、影响和复测要求")
        qa.need(qa.ident(text) not in current_text, "同一问题不得重复计数")
        current_text.add(qa.ident(text))
        used.add(key)
        result.append(
            dict(
                id=key, kind=kind, severity="严重" if j <= e["major"] else "一般", text=text.strip()
            )
        )
    e["issues"] = result


def excluded(h):
    people = qa.linked_parties(h)
    last = rounds(h)[-1]["rev"]
    for x in h:
        # 上线前已认领新一轮、尚未给出结论者，可本人明确转入仲裁。
        if x["rev"] > last and x["action"] in ("take", "unassign"):
            continue
        people.update(x.get(k) for k in ("owner", "reviewer", "decider") if x.get(k))
        if x["action"] in qa.PEER + qa.HUMAN + ("approve", "reject", "withdraw"):
            people.add(x["who"])
    return sorted(people)


def arbiters(h):
    return {qa.ident(x["who"]) for x in h if x["action"] == "arb-take"}


def info(h, now):
    e = view(h)
    p = qa.phase(e)
    rows = []
    active = cycle(h)
    for n, x in enumerate(rounds(h), 1):
        if x["rev"] < active[0]["rev"]:
            continue
        sub = next(
            (v for v in active if v["rev"] > x["rev"] and v["action"] in ("submit", "link-fix")),
            None,
        )
        rows.append(
            dict(
                rev=x["rev"],
                who=x["who"],
                at=x["at"],
                version=x.get("version", ""),
                issues=items(x, n),
                response=sub
                and dict(
                    rev=sub["rev"],
                    note=sub["note"],
                    test=sub["test"],
                    evidence=sub.get("selfEvidence", ""),
                ),
            )
        )
    data = dict(
        count=len(rows),
        streak=streak(h),
        baseline=baseline(h),
        rounds=rows,
        report=e.get("arbitration"),
        arbiter=e.get("arbiter", ""),
    )
    if p in OPTIONS:
        due = datetime.fromisoformat(rows[-1]["at"]) + timedelta(hours=HOURS)
        data.update(
            excluded=excluded(h),
            due=due.isoformat(),
            overdue=now >= due,
            reserved=h[-1].get("reviewer", "") if qa.phase(h[-1]) == "核验中" else "",
        )
    return data


def apply(h, e, a):
    op = a.action
    who = a.who.strip()
    qa.need(op in OPTIONS.get(qa.phase(view(h)), []), "仲裁阶段不适用，请核对最新版本")
    qa.need(
        qa.ident(who) not in {qa.ident(n) for n in excluded(h)},
        "第三方须独立于历任执行、复核、整改、关联提交和人工决定人",
    )
    if op == "arb-take":
        if qa.phase(h[-1]) == "核验中":
            qa.need(
                qa.ident(h[-1]["reviewer"]) == qa.ident(who),
                "已有在途核验，请原认领者转入仲裁或先 unassign",
            )
        sub = next(x for x in reversed(h) if x["action"] in ("submit", "link-fix"))
        qa.need(sub.get("test") and sub.get("result"), "缺少原交付和自检记录")
        # 二次退修后曾重提的，必须锚定最新提交，不能沿用旧版本。
        e.update(
            state="待复核",
            phase="仲裁中",
            arbiter=who,
            verified=False,
            submitRev=sub["rev"],
            version=sub.get("version", f"{e['id']}-r{sub['rev']}"),
            test=sub["test"],
            result=sub["result"],
            selfEvidence=sub.get("selfEvidence", ""),
        )
        e.pop("fix", None)
        e.pop("reviewer", None)
        return
    qa.need(qa.ident(who) == qa.ident(e["arbiter"]), "须由已认领的第三方本人办理")
    e.pop("arbiter")
    if op == "arb-release":
        e.update(phase="待仲裁")
        return
    verdict = qa.get(a, "verdict")
    method = qa.get(a, "method")
    evidence = qa.get(a, "evidence")
    qa.need(method and evidence and verdict in VERDICTS, "须有仲裁结论、方法、独立证据")
    if qa.level(e) == "L4":
        qa.need(qa.get(a, "specialty") and qa.get(a, "challenge"), "L4 须写专项方向和边界检查")
    last = rounds(h)[-1]
    ids = [x["id"] for x in items(last, len(rounds(h)))]
    keep = [k.strip() for k in qa.get(a, "keep").split(",") if k.strip()]
    qa.need(
        len(set(keep)) == len(keep) and set(keep) <= set(ids), "只可保留本轮存在的编号，不得重复"
    )
    if verdict == "支持核验方":
        qa.need(not keep or set(keep) == set(ids), "支持核验方须保留全部问题")
        keep = ids
    elif verdict == "部分成立":
        qa.need(0 < len(keep) < len(ids), "部分成立须用 --keep 指定部分有效编号")
    else:
        qa.need(not keep, "此结论不适用 --keep")
    report = dict(
        who=who,
        rev=len(h) + 1,
        returnRev=last["rev"],
        submitRev=e["submitRev"],
        verdict=verdict,
        keep=keep,
        note=a.note.strip(),
        method=method,
        evidence=evidence,
        specialty=qa.get(a, "specialty"),
        challenge=qa.get(a, "challenge"),
    )
    for key in (
        "peerRev",
        "reviewNote",
        "major",
        "minor",
        "method",
        "sources",
        "challenge",
        "specialty",
        "issues",
    ):
        e.pop(key, None)
    e.update(arbitration=report, verified=False, conclusion="第三方意见已登记，须重新独立核验")
    if verdict == "证据不足":
        e.update(
            phase="争议待裁定",
            peerRev=len(h) + 1,
            reviewNote=report["note"],
            method=method,
            sources=evidence,
            conclusion="第三方提请人工裁定",
        )
    elif keep:
        e.update(
            state="进行中",
            phase="退修中",
            fix=True,
            reviewNote=report["note"],
            conclusion="按冻结清单整改后重提",
        )
    else:
        e.update(phase="待交叉核验")
