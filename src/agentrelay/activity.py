"""工作进展与人工介入。调用者持有登记锁。活动序列与正式成果版本相互独立。"""

import json
import os

from . import __version__
from . import review as qa

VER = __version__
BUILD = "local"
LABEL = {
    "pulse": "进展",
    "escalate": "请求指导",
    "reply": "已答复",
    "ask": "要求补证",
    "hold": "暂停",
    "resume": "恢复",
    "answer": "给出指导",
    "discuss": "讨论",
}
# 讨论单独分类，不能充当执行人心跳、补证、授权或复核。
DISCUSS = ("discuss",)
AGENT = ("pulse", "escalate", "reply")
HUMAN = ("ask", "hold", "resume", "answer")


def folder(b, i):
    return b.LOG.parent / "activity" / i


def status(b, h):
    e = h[-1]
    result = dict(
        seq=0,
        hold=None,
        ask=None,
        escalate=None,
        last=None,
        events=[],
        discussion=None,
        participants=[],
    )
    start = next((x["rev"] for x in reversed(h) if x["action"] == "reopen"), 1)
    for p in sorted(folder(b, e["id"]).glob("*.json")):
        x = json.loads(b.read(p))
        k = x["action"]
        b.check(
            k in LABEL
            and x["id"] == e["id"]
            and x["seq"] == result["seq"] + 1
            and p.stem == f"{x['seq']:08}"
            and 1 <= x["rev"] <= e["rev"],
            f"活动序列异常 {p}",
        )
        result["seq"] = x["seq"]
        result["events"].append(x)
        if x["rev"] < start:
            continue
        if k == "discuss":
            result["discussion"] = x
            if x["who"] not in result["participants"]:
                result["participants"].append(x["who"])
            continue
        if e["state"] in b.CLOSED:
            continue
        if k in ("hold", "ask", "escalate"):
            result[k] = x
        elif k in ("resume", "reply", "answer"):
            result[{"resume": "hold", "reply": "ask", "answer": "escalate"}[k]] = None
        if k in AGENT and x["rev"] == e["rev"]:
            result["last"] = x
    return result


def guard(b, h, op):
    if not h or op in (
        "withdraw",
        "reject",
        "revise",
        "return",
        "dispute",
        "block",
        "unassign",
        "record",
    ):
        return
    s = status(b, h)
    b.check(not s["hold"], "负责人已暂停此任务，请先查看 inbox，等本人恢复")
    if op in (
        "accept",
        "submit",
        "signoff",
        "approve",
        "resolve",
        "release",
        "request",
        "arb-report",
        "arb-take",
    ):
        b.check(not s["ask"] and not s["escalate"], "仍有待补证或待指导事项，先查看 inbox")


def push(b, tasks, p, human=False):
    b.check(isinstance(p, dict), "输入无效")
    i, k = p.get("id"), p.get("action")
    b.check(
        isinstance(i, str) and i in tasks and k in (HUMAN if human else AGENT + DISCUSS),
        "任务或操作无效",
    )
    h = tasks[i]
    e = h[-1]
    s = status(b, h)
    b.check(e["state"] not in b.CLOSED and e["owner"], "需为已认领且未关闭的任务")
    b.check(type(p.get("rev")) is int and p["rev"] == e["rev"], "任务版本变化，请重新查看")
    if human or k in ("reply", "discuss"):
        b.check(
            type(p.get("seq")) is int and p["seq"] == s["seq"], "介入记录变化，请核对最新序号 --seq"
        )

    def val(key):
        v = p.get(key) or ""
        b.check(isinstance(v, str) and len(v) <= 1500, "文字格式无效或超长")
        return v.strip()

    who, note = val("who"), val("note")
    b.check(who and note and len(who) <= 80, "请写署名和具体事项")
    if k == "discuss":
        b.check(
            e["state"] in ("进行中", "受阻")
            and qa.phase(qa.arb.view(h)) in ("进行中", "受阻", "退修中"),
            "仅在执行或等待意见阶段讨论",
        )
        b.check(not s["hold"], "任务已暂停")
        topic = val("topic")
        b.check(
            topic and len(topic) <= 80 and val("next"),
            "请写 --topic 议题（最多80字）及 --next 接续点",
        )
        b.check(
            len(note) <= 900 and len(val("next")) <= 300 and len(val("evidence")) <= 500,
            "讨论意见、接续点和依据请分别控制在900、300、500字内",
        )
        b.check(
            not any(c in who + topic for c in "\r\n\t") and qa.ident(who), "署名与议题须单行填写"
        )
        b.check(
            not p.get("files") and not p.get("impact") and not p.get("advice"),
            "讨论不能声明写入范围或代办其他操作",
        )
    elif human:
        b.check(qa.ident(who) not in qa.arb.arbiters(h), "仲裁者不能代替项目负责人介入")
        b.check(
            qa.independent(h, who) and qa.ident(who) != qa.ident(e.get("reviewer", "")),
            "仅限独立的项目负责人本人介入",
        )
    else:
        reviewing = qa.phase(e) in ("核验中", "仲裁中")
        actors = [e.get("arbiter") or e.get("reviewer")] if reviewing else [e["owner"]]
        if k == "reply":
            actors = [e["owner"], e.get("reviewer", ""), e.get("arbiter", "")]
        else:
            b.check(
                reviewing or e["state"] in ("进行中", "受阻", "已批准待回填"),
                "此阶段无执行或核验工作",
            )
        b.check(
            qa.ident(who) in [qa.ident(a) for a in actors if a], "请由当前执行人或负责核验者登记"
        )
        b.check(k == "reply" or not s["hold"], "任务已暂停")
    if k in ("ask", "hold", "escalate"):
        b.check(not s[k], "同类事项尚未处理")
    if k in ("resume", "reply", "answer"):
        b.check(
            s[{"resume": "hold", "reply": "ask", "answer": "escalate"}[k]], "没有对应待处理事项"
        )
    if k == "escalate":
        b.check(val("impact") and val("advice"), "请写 --impact 和 --advice")
    if k == "reply":
        b.check(val("evidence"), "请给出 --evidence 补充依据或定位")
    x = dict(
        id=i,
        seq=s["seq"] + 1,
        rev=e["rev"],
        at=b.now().isoformat(),
        action=k,
        label=LABEL[k],
        who=who,
        note=note,
        next=val("next"),
        impact=val("impact"),
        advice=val("advice"),
        evidence=val("evidence"),
    )
    if k == "discuss":
        x.update(topic=topic, role="讨论者")
    folder(b, i).mkdir(parents=True, exist_ok=True)
    with (folder(b, i) / f"{x['seq']:08}.json").open("x", encoding="utf-8") as f:
        json.dump(x, f, ensure_ascii=False, indent=2)
        f.flush()
        os.fsync(f.fileno())
    return x


def inbox(b, tasks, i=""):
    b.check(not i or i in tasks, "无此任务")
    for key, h in tasks.items():
        if i and key != i:
            continue
        s = status(b, h)
        if i and s["events"]:
            print(json.dumps(s["events"][-5:], ensure_ascii=False, indent=2))
        for k in ("hold", "ask", "escalate"):
            x = s[k]
            if x:
                print(
                    key,
                    "r" + str(len(h)),
                    "--seq",
                    s["seq"],
                    x["label"],
                    x["who"],
                    x["note"],
                    x["impact"],
                    x["advice"],
                )
