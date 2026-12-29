from . import review as qa

SECTIONS = ("可并行执行", "可并行核验", "可提前准备", "必须等待", "完成后推荐")


def enrich(result, tasks, streams=None, who=""):
    zones = {name: [] for name in SECTIONS}
    items = result["items"]
    result["zones"] = zones
    for i in result["order"]:
        h = tasks[i]
        e = h[-1]
        x = items[i]
        st = (streams or {}).get(i, {})
        stage = x["stage"]
        work = h[0]["note"]
        nextstep = ""
        excluded = {qa.ident(v["owner"]) for v in h if v.get("owner")}
        excluded.update(qa.ident(n) for n in qa.linked_parties(h))
        excluded.update(qa.arb.arbiters(h))
        waits = list(x["notes"])
        children = [k for k in x["children"] if tasks[k][-1]["state"] not in ("已办", "已撤回")]
        downstream = []
        for k in children:
            kind = "认领前" if i in items[k]["after"] else "提交前"
            downstream.append(k + "（" + kind + "）")
        if e["state"] == "待复核" and e.get("fixLink"):
            try:
                qa.check_sources(tasks, e)
            except ValueError as err:
                waits.append(str(err))
        zone = ""
        now = ""
        if e["state"] in ("已办", "已撤回"):
            now = "已归档，查阅对应版本。"
            if not qa.verified_source(e) or waits:
                nextstep = "未满足有效前置条件，先核对归档状态。"
                downstream = []
            elif children:
                zone = SECTIONS[4]
        elif st.get("hold") or st.get("ask") or st.get("escalate"):
            zone = SECTIONS[3]
            now = (
                "暂停相关作业，等待本人恢复。"
                if st.get("hold")
                else "查看 inbox，先完成补证或等待指导。"
            )
        elif x["waiting"] or x["blocked"] or x["stale"] or (e["state"] == "待复核" and waits):
            zone = SECTIONS[3]
            now = "先处理下列条件，重新核对版本和范围后继续。"
        elif i in result["batch"]:
            zone = SECTIONS[2] if x["merging"] else SECTIONS[0]
            now = "先认领并核对收件箱。" + work
        elif x["peers"]:
            # 备选不属于当前并行批，也未被硬性阻塞。
            now = "与同路径候选协调，择一先做。"
        elif stage == "待交叉核验" and "take" in qa.peer_options(qa.arb.view(h)):
            if who and qa.ident(who) in excluded:
                zone = SECTIONS[3]
                now = "本人须回避，请交其他独立复核人。"
                waits.append("当前署名不能复核此项")
            else:
                zone = SECTIONS[1]
                now = "独立复核人先查 inbox，再用 take 认领。" + "对照建单要求复查交付与自检证据。"
                if e.get("human") or qa.level(e) == "L4":
                    waits.append("独立核验通过后还须负责人终审")
        elif stage in ("进行中", "退修中") and e["state"] == "进行中":
            now = "由当前负责人继续。" + work
        elif stage == "核验中":
            now = "由已认领的复核人继续。" + work
        else:
            zone = SECTIONS[3]
            now = "按当前流程处理，不重复认领。"
            waits.append(stage)
        if zone:
            zones[zone].append(i)
        if e["state"] not in ("已办", "已撤回") and (nextstep or downstream):
            zones[SECTIONS[4]].append(i)
        x["route"] = dict(
            zone=zone,
            now=now,
            wait="；".join(waits) or "无额外等待条件",
            later=nextstep
            or ("复查下游任务的其他前置。" if children else "按等级核验归档，暂无已登记下游。"),
            targets=downstream,
        )
    return result


def report(tasks, result, key=""):
    if key and key not in tasks:
        raise ValueError("无此任务")
    for name, ids in result["zones"].items():
        if name == SECTIONS[4] and ids and not key:
            print(name, "（按来源任务）")
            for k in ids:
                print(
                    " ",
                    k,
                    "→",
                    result["items"][k]["route"]["later"],
                    " ".join(result["items"][k]["route"]["targets"]),
                )
        elif name != SECTIONS[4] or not key:
            print(name, "、".join(ids) or "暂无")
    print("核验须由符合回避要求的独立人员认领。后续建议不自动建单或授权。")
    for i in [key] if key else result["order"]:
        x = result["items"][i]
        route = x["route"]
        if not key and x["group"] == "已归档" and not route["zone"] and not x["notes"]:
            continue
        e = tasks[i][-1]
        print(f"\n{i} r{e['rev']} · {x['stage']} · {e['title']}")
        print("  认领前", "、".join(x["after"]) or "无", "  提交前", "、".join(x["join"]) or "无")
        print("  现在做", route["now"])
        print("  等待项", route["wait"])
        print("  验证后", route["later"], " ".join(route["targets"]))
        for hint in x["hints"]:
            print("  建议", hint)
