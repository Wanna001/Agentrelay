"""只负责版本化的成果核验。操作授权仍由协作.py 独立处理。"""

import json
import unicodedata

from . import arbitration as arb

LEVELS = ("L1", "L2", "L3", "L4")
PEER = ("take", "unassign", "accept", "return", "dispute", "sample")
HUMAN = ("signoff", "revise", "resolve")
EXTRA = ("take", "unassign", "dispute", "sample", "raise-level", "link-fix") + HUMAN + arb.OPS
FIELDS = (
    "reviewer",
    "method",
    "sources",
    "major",
    "minor",
    "specialty",
    "reviewNote",
    "peerRev",
    "decision",
    "decider",
    "submitRev",
    "selfEvidence",
    "version",
    "conclusion",
    "verified",
    "challenge",
    "fixLink",
    "issues",
    "arbiter",
)


def need(ok, msg):
    if not ok:
        raise ValueError(msg)


def ident(s):
    return "".join(unicodedata.normalize("NFKC", s).casefold().split())


def get(a, key):
    return (getattr(a, key, None) or "").strip()


def independent(h, name):
    return ident(name) not in {ident(x["owner"]) for x in h if x["owner"]}


def linked_parties(h):
    """关联提交人和参与整改的执行人保留在历史中，不能换一轮自审。"""
    return {
        name
        for event in h
        if event["action"] == "link-fix"
        for name in event["fixLink"]["excluded"]
    }


def can_link(e):
    return (
        e["state"] == "进行中"
        and e.get("fix")
        and e.get("owner")
        and level(e) in ("L2", "L3", "L4")
        and e["action"] in ("return", "revise", "update", "arb-report")
    )


def verified_source(e):
    return (
        e.get("state") == "已办"
        and phase(e) == "已验证"
        and e.get("verified") is True
        and e.get("major") == 0
        and e.get("minor") == 0
        and e.get("version")
        and e.get("reviewer")
        and e.get("owner")
    )


def check_sources(tasks, e):
    link = e.get("fixLink")
    if not link:
        return
    for ref in link["sources"]:
        key = ref["id"]
        need(key != e["id"], "不能循环关联整改任务")
        source = tasks.get(key)
        need(
            source
            and source[-1]["rev"] == ref["rev"]
            and verified_source(source[-1])
            and source[-1]["version"] == ref["version"],
            f"{key} 的已验证版本已变化或无效，请核对来源，退修后重新关联",
        )


def link_fix(tasks, h, e, a):
    need(can_link(e), "仅可关联已退修、未受阻且有负责人的任务")
    who = a.who.strip()
    need(
        e["action"] != "update" or ident(e["owner"]) == ident(who),
        "原负责人正在修订，请由其核对后关联，避免覆盖在途工作",
    )
    issue = next(
        (
            x
            for x in reversed(h)
            if x["action"] in ("return", "revise", "submit", "link-fix", "reopen", "arb-report")
        ),
        None,
    )
    need(issue and issue["action"] in ("return", "revise", "arb-report"), "需有本轮明确的退修意见")
    key = get(a, "source")
    need(key != e["id"] and key in tasks, "请指定另一个已验证的来源任务 --source")
    src = tasks[key][-1]
    need(src["rev"] == getattr(a, "source_rev", None), "来源版本变化，请核对 --source-rev")
    need(verified_source(src), "来源必须已独立核验并归档，严重和一般问题均为零")
    need(
        get(a, "test") and get(a, "evidence"),
        "逐项说明整改，提供 --test 复测与 --evidence 证据定位",
    )
    need(not get(a, "version"), "关联版本由来源任务生成，无需填写 --version")
    prior = src.get("fixLink", {})
    refs = [
        dict(
            id=key,
            rev=src["rev"],
            version=src["version"],
            owner=src["owner"],
            reviewer=src["reviewer"],
        )
    ] + prior.get("sources", [])
    # 姓名、版本、退修依据全部取自登记记录，不让提交人指定修复署名。
    excluded = {x["owner"] for x in tasks[key] if x["owner"]} | linked_parties(tasks[key]) | {who}
    link = dict(
        sources=refs,
        submittedBy=who,
        excluded=sorted(excluded),
        returnRev=issue["rev"],
        originalVersion=issue.get("version", ""),
        reason=issue.get("decision") or issue.get("reviewNote") or issue["note"],
        major=issue.get("major"),
        minor=issue.get("minor"),
    )
    reset(e)
    e.update(
        state="待复核",
        phase="待交叉核验",
        verified=False,
        submitRev=len(h) + 1,
        result=a.note.strip(),
        test=get(a, "test"),
        selfEvidence=get(a, "evidence"),
        version=f"{key}@r{src['rev']} / {src['version']}",
        fixLink=link,
    )
    check_sources(tasks, e)


def level(e):
    return e.get("level", "L2")


def phase(e):
    if e["state"] == "待复核":
        return e.get("phase") or "待交叉核验"
    if e["state"] == "已办":
        return e.get("phase") or "历史已办"
    if e.get("fix") and e["state"] in ("进行中", "受阻", "待认领"):
        return "退修中"
    return e["state"]


def reset(e):
    for key in FIELDS + (
        "phase",
        "fix",
    ):
        e.pop(key, None)


def define(e, a):
    grade = get(a, "level") or a.default_level
    need(grade in LEVELS, "分级必须为 L1 至 L4")
    human = bool(getattr(a, "human", False))
    need(grade == "L2" or not human, "--human 仅适用于指定 L2。L4 自动终审")
    e.update(level=grade, human=human or grade == "L4")


def submit(e, a, rev):
    reset(e)
    grade = level(e)
    ref = get(a, "evidence")
    version = get(a, "version")
    if grade in ("L3", "L4"):
        need(ref and version, "L3/L4 须提供 --evidence 数据或证据定位和 --version 成果版本")
    e.update(
        submitRev=rev,
        selfEvidence=ref,
        version=version or f"{e['id']}-r{rev}",
        phase="待交叉核验",
        verified=False,
    )
    if grade == "L1":
        e.update(state="已办", phase="自检归档", conclusion="未独立核验，可抽查")


def report(e, a):
    method = get(a, "method")
    sources = get(a, "evidence")
    major, minor = getattr(a, "major", None), getattr(a, "minor", None)
    need(method and sources, "需记录 --method 核验方法与 --evidence 独立核对依据")
    need(
        all(isinstance(n, int) and n >= 0 for n in (major, minor)),
        "用 --major 和 --minor 分别填未解决问题数，不能为负",
    )
    if level(e) == "L4":
        need(
            get(a, "specialty") and get(a, "challenge"),
            "L4 需 --specialty 专项方向与 --challenge 独立推导、反例或边界检查记录",
        )
    if a.action in ("accept", "sample"):
        need(not (major or minor), "存在未解决问题，请退修或登记争议")
    e.update(
        method=method,
        sources=sources,
        major=major,
        minor=minor,
        specialty=get(a, "specialty"),
        challenge=get(a, "challenge"),
        reviewNote=a.note.strip(),
    )


def fix(e):
    e.update(
        state="进行中",
        phase="退修中",
        fix=True,
        verified=False,
        returns=e.get("returns", 0) + 1,
        conclusion="退修后重新提交",
    )


def apply(h, e, a, confirm):
    who = a.who.strip()
    op = a.action
    p = phase(e)
    grade = level(e)
    rev = len(h) + 1
    if op in arb.OPS:
        arb.apply(h, e, a)
        return
    need(ident(who) not in arb.arbiters(h), "仲裁者不得转为核验人、裁定人或终审人")
    if op == "raise-level":
        need(
            e["state"] in ("待认领", "进行中", "受阻", "待复核")
            and p not in ("争议待裁定", "待人工终审"),
            "请先完成当前决定",
        )
        need(get(a, "level") in LEVELS and a.level > grade, "仅允许向上调级")
        define(e, a)
        if e["state"] == "待复核":
            fix(e)
        return
    need(independent(h, who), "本任务历任执行人均不能参与验收、专项核验或终审")
    need(
        ident(who) not in {ident(n) for n in linked_parties(h)},
        "整改执行人和关联提交人不得自审或终审",
    )
    if op == "sample":
        need(grade == "L1" and p == "自检归档", "仅可抽查 L1 自检归档项")
        report(e, a)
        e.update(
            reviewer=who, phase="已验证", verified=True, peerRev=rev, conclusion="独立抽查通过"
        )
        return
    need(e["state"] == "待复核", "只能核验已提交的成果")
    need(e.get("test") and e.get("result"), "缺少自检或交付记录")
    if not e.get("submitRev"):
        e["submitRev"] = next(
            x["rev"] for x in reversed(h) if x["action"] in ("submit", "link-fix")
        )
    e.setdefault("version", f"{e['id']}-r{e['submitRev']}")
    if op == "take":
        need(p == "待交叉核验", "已经有人认领或当前无需交叉核验")
        e.update(reviewer=who, phase="核验中")
    elif op in ("unassign", "accept", "return", "dispute"):
        need(
            p == "核验中" and ident(e.get("reviewer", "")) == ident(who),
            "须由已认领该版本的复核人处理，先用 take 认领",
        )
        if op == "unassign":
            e.pop("reviewer", None)
            e["phase"] = "待交叉核验"
            return
        report(e, a)
        e.update(peerRev=rev, verified=False)
        if op == "return":
            need(
                not e.get("arbitration"),
                "清单已冻结。仍有问题或发现重大错误，请用 dispute 列证据交人工裁定",
            )
            arb.record_issues(h, e, a)
            fix(e)
            if arb.streak(h) >= 1:
                e.pop("fix", None)
                e.update(
                    state="待复核", phase="待仲裁", conclusion="连续两次退修，待第三方独立复核"
                )
        elif op == "dispute":
            e.update(phase="争议待裁定", conclusion="存在分歧")
        elif grade == "L4" or (grade == "L2" and e.get("human")):
            e.update(phase="待人工终审", conclusion="独立核验通过，待终审")
        else:
            e.update(state="已办", phase="已验证", verified=True, conclusion="独立核验通过")
    elif op in HUMAN:
        need(ident(who) != ident(e.get("reviewer", "")), "终审或裁定应独立于本轮核验人")
        need(
            (p == "待人工终审" and op in ("signoff", "revise"))
            or (p == "争议待裁定" and op in ("resolve", "revise")),
            "缺少独立核验，或该决定不适用",
        )
        expected = ("dispute", "arb-report") if p == "争议待裁定" else ("accept",)
        need(e.get("peerRev") == len(h) and h[-1]["action"] in expected, "请重新核对最新核验版本")
        if e.get("arbitration"):
            need(
                ident(who) not in {ident(x["who"]) for x in h if x["action"] in PEER},
                "仲裁后的人工决定须独立于历任复核人",
            )
        print(json.dumps(h[-1], ensure_ascii=False, indent=2))
        token = f"{op} {e['id']} {len(h)}"
        need(
            confirm("仅限项目负责人本人，核实版本、依据及决定后输入 " + token + " > ") == token,
            "未确认，不登记",
        )
        e.update(decider=who, decision=a.note.strip())
        if op == "signoff":
            e.update(
                state="已办", phase="已验证", verified=True, conclusion="独立核验及人工终审通过"
            )
        elif op == "revise":
            fix(e)
        else:
            # 裁定保留在本条及历史事件中，不能直接跳过重核。
            for k in (
                "reviewer",
                "method",
                "sources",
                "major",
                "minor",
                "peerRev",
                "reviewNote",
                "challenge",
                "specialty",
            ):
                e.pop(k, None)
            e.update(phase="待交叉核验", verified=False, conclusion="已裁定，须重新核验")
    else:
        raise ValueError("未知核验操作")


def peer_options(e):
    if phase(e) in arb.OPTIONS:
        return arb.OPTIONS[phase(e)] + (
            ["unassign"] if phase(e) == "待仲裁" and e["action"] == "take" else []
        )
    if phase(e) == "核验中" and e.get("arbitration"):
        return ["accept", "dispute", "unassign"]
    if can_link(e):
        return ["link-fix"]
    return {
        "待交叉核验": ["take"],
        "核验中": ["accept", "return", "dispute", "unassign"],
        "自检归档": ["sample", "reopen"],
    }.get(phase(e), [])


def human_options(e):
    return {
        "待授权": ["approve", "reject"],
        "已批准待回填": ["reject"],
        "待人工终审": ["signoff", "revise"],
        "争议待裁定": ["resolve", "revise"],
    }.get(phase(e), [])


def menu(tasks, a):
    peer = a.action == "peer"
    options = peer_options if peer else human_options
    for i, h in tasks.items():
        e = arb.view(h)
        if options(e):
            print(
                i,
                "r" + str(e["rev"]),
                level(e),
                phase(e),
                e["owner"],
                e.get("reviewer", ""),
                e["title"],
            )
    a.id = input("输入任务号查看，回车退出 > ").strip()
    if not a.id:
        return False
    need(a.id in tasks, "无此任务")
    e = arb.view(tasks[a.id])
    a.rev = e["rev"]
    from .changes import managed, review_plan

    delta = review_plan(tasks[a.id]) if managed(e) else {}
    opts = options(e)
    need(opts, "本入口当前无对应操作")
    print(json.dumps(e, ensure_ascii=False, indent=2))
    if phase(e) in arb.OPTIONS:
        from datetime import datetime

        print(
            json.dumps(
                arb.info(tasks[a.id], datetime.now().astimezone()), ensure_ascii=False, indent=2
            )
        )
    labels = {
        "arb-take": "认领仲裁",
        "arb-release": "释放仲裁",
        "arb-report": "提交第三方意见",
        "link-fix": "关联已验证整改成果，提交独立复核",
        "take": "认领核验",
        "unassign": "释放核验",
        "accept": "独立核验通过",
        "return": "退修",
        "dispute": "提交争议",
        "sample": "抽查通过",
        "reopen": "抽查未通过，重开",
        "approve": "事前授权一次",
        "reject": "驳回或撤销",
        "signoff": "终审通过",
        "revise": "退修",
        "resolve": "裁定后重新核验",
    }
    print("　".join(op + " " + labels[op] for op in opts))
    a.action = input("输入英文操作名，回车退出 > ").strip()
    if not a.action:
        return False
    need(a.action in opts, "无效操作")
    a.who = input("本人署名 > ")
    if a.action == "link-fix":
        for key, history in tasks.items():
            src = history[-1]
            if verified_source(src):
                print(key, "r" + str(src["rev"]), src["version"], src["owner"], src["title"])
        a.source = input("修复来源任务号 > ").strip()
        a.source_rev = int(input("来源任务当前版本号（数字） > "))
        a.evidence = input("逐项对应退修意见的文件、位置或记录 > ")
        a.test = input("复测方法、结果及未核范围 > ")
        a.note = input("整改内容与适用范围 > ")
        return True
    if a.action == "arb-report":
        a.verdict = input("选择结论（" + " / ".join(arb.VERDICTS) + "） > ").strip()
        if a.verdict == "部分成立":
            a.keep = input("保留的本轮问题编号，用英文逗号隔开 > ")
    if a.action in ("accept", "return", "dispute", "sample", "arb-report"):
        if delta and a.action in ("accept", "return"):
            print("当前复核范围", delta["mode"], "核验。", delta["check"])
            print("请逐项核对复测结果，记录抽查证据。")
            print("复测编号", "、".join(delta["issues"]) or "首次或无遗留")
        a.method = input("核验方法 > ")
        a.evidence = input("实际核对的原始材料、页码、数据或脚本 > ")
        if a.action != "arb-report":
            a.major = int(input("未解决严重问题数 > "))
            a.minor = int(input("未解决一般问题数 > "))
        if a.action == "return":
            if delta:
                a.passed = input("已独立通过的项目与证据，留空则下轮全面复核 > ")
            prior = arb.rounds(arb.cycle(tasks[a.id]))
            if prior:
                print(
                    "上轮问题",
                    json.dumps(
                        arb.items(prior[-1], len(arb.rounds(tasks[a.id]))), ensure_ascii=False
                    ),
                )
            a.issue = [
                input(
                    ("严重" if j < a.major else "一般")
                    + "问题（新增|说明、整改引入|说明、遗留|编号|说明） > "
                )
                for j in range(a.major + a.minor)
            ]
        if level(e) == "L4":
            a.specialty = input("专项方向 > ")
            a.challenge = input("独立推导、反例或边界条件核查 > ")
    a.note = input("结论和依据，退修列明改项，争议列明双方判断及验证建议 > ")
    return True
