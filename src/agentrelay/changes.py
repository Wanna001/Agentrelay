"""Compare scoped files on submission. Store digests, never file contents."""

import hashlib

from . import arbitration as arb

TYPES = ("local", "shared", "release")
EXCLUDE = {".agentrelay", ".git", ".venv", "node_modules", "__pycache__"}


def managed(event):
    return bool(event.get("files") or event.get("manifest"))


def collect(root, paths):
    manifest = {}

    def visit(path):
        if path.name.lower() in EXCLUDE:
            return
        if path.is_symlink() or path.resolve() != path:
            raise ValueError("请勿在核验范围包含链接或目录联接")
        key = path.relative_to(root).as_posix()
        if path.is_dir():
            for child in sorted(path.iterdir()):
                visit(child)
        elif path.is_file():
            with path.open("rb") as stream:
                manifest[key] = hashlib.file_digest(stream, "sha256").hexdigest()
        elif not path.exists():
            manifest[key] = None
        else:
            raise ValueError("仅支持普通文件")

    for rel in paths:
        path = root / rel
        if not path.resolve().is_relative_to(root):
            raise ValueError("范围已变化，拒绝读取项目外文件")
        visit(path)
    return manifest


def latest(history, action):
    return next(
        (
            e
            for e in reversed(arb.cycle(history))
            if e["action"] == action or (action == "submit" and e["action"] == "link-fix")
        ),
        {},
    )


def review_plan(history):
    event = latest(history, "submit")
    info = event.get("delta", {})
    issues = latest(history, "return").get("issues", [])
    return dict(
        mode=info.get("mode", "全面"),
        check=info.get("check", "核对全部交付"),
        issues=[i["id"] for i in issues],
    )


def compare(board, history, event, args):
    previous = latest(history, "submit")
    deps = board.scope(args.dep_file) if args.dep_file else previous.get("dependencies", [])
    manifest = collect(board.ROOT, event["files"] + deps)
    old = previous.get("manifest", {})
    changed = sorted(
        k
        for k in manifest.keys() | old.keys()
        if k not in old or k not in manifest or old[k] != manifest[k]
    )
    kind = (
        "shared"
        if event["action"] == "link-fix" and args.action == "link-fix"
        else (args.change or "local")
    )
    incremental = (
        bool(old)
        and bool(latest(history, "return").get("passed"))
        and kind == "local"
        and deps == previous.get("dependencies", [])
        and event["files"] == previous.get("files")
        and bool(args.impact)
        and not any(p == k or k.startswith(p + "/") for k in changed for p in deps)
    )
    return dict(
        manifest=manifest,
        dependencies=deps,
        delta=dict(
            mode="增量" if incremental else "全面",
            changed=changed,
            kind=kind,
            impact=args.impact or "",
            check="复测所有退修问题，检查变更并抽查未改项" if incremental else "核对全部交付",
        ),
    )


def register(board, tasks, history, event, args):
    action = event["action"]
    if action in ("submit", "link-fix"):
        event.update(compare(board, history, event, args))
    elif action == "return" and args.passed:
        event["passed"] = args.passed.strip()
    elif action in ("accept", "signoff", "sample"):
        submitted = latest(history, "submit")
        if "manifest" in submitted:
            current = collect(board.ROOT, submitted["files"] + submitted["dependencies"])
            board.check(current == submitted["manifest"], "提交后文件变化，请退修并重新提交")


def handoff(board, tasks, history, stream, args):
    event = arb.view(history)
    print(
        event["id"],
        "r" + str(event["rev"]),
        event["title"],
        event["state"],
        event["owner"],
        "--seq",
        stream["seq"],
    )
    print("要求", history[0]["note"])
    print("范围", *event["files"])
    print("当前记录", event["note"])
    for key in ("hold", "ask", "escalate", "last", "discussion"):
        if stream.get(key):
            print(key, stream[key]["note"], stream[key].get("next", ""))
    issues = latest(history, "return").get("issues", [])
    if args.issue_id:
        issues = [i for i in issues if i["id"] == args.issue_id]
        board.check(issues, "找不到该问题")
    board.check(args.page > 0, "页码从 1 开始")
    for issue in issues[(args.page - 1) * 10 : args.page * 10]:
        print(issue["id"], issue["severity"], issue["text"])
    if managed(event):
        if event["state"] in ("待复核", "已办"):
            print("提交时核验范围", review_plan(history))
        else:
            print("当前差异预判", compare(board, history, event, args)["delta"])
