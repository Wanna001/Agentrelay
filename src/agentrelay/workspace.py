"""Explicit initialization. Never search parent projects for state."""

import json
from pathlib import Path

PROFILES = {
    "general": ("项目任务", "流程维护"),
    "software": ("产品开发", "工程设施"),
    "research": ("研究任务", "工具维护"),
}

GUIDE = """# AgentRelay
Start with awb list, then awb handoff ID, awb show ID, awb inbox ID.
Use a stable signature. Claim paths before editing. Respect holds.
Recheck the latest revision before each write. Report with pulse.
Use discuss with the current sequence for advice only. Submit with tests.
Never impersonate a human or approve, reject, withdraw, sign off or resolve
on their behalf. Never review your own work. Keep secrets out of notes.
"""


def initialize(root, profile, name):
    state = root / ".agentrelay"
    if state.exists() or state.is_symlink():
        raise ValueError("已有 .agentrelay，保留原配置。")
    state.mkdir()
    labels = PROFILES[profile]
    config = dict(
        name=name or root.name or "Workspace", default_level="L2", tracks=dict(zip("TW", labels))
    )
    (state / ".gitignore").write_text("*\n", encoding="utf8")
    (state / "config.json").write_text(
        json.dumps(config, ensure_ascii=False, indent=2), encoding="utf8"
    )
    (state / "GUIDE.md").write_text(GUIDE, encoding="utf8")
    print("已初始化", config["name"], "· awb start")


def load_workspace(root):
    root = Path(root).resolve()
    state = root / ".agentrelay"
    path = state / "config.json"
    if not path.is_file() or path.resolve() != path:
        raise ValueError("请在项目根目录运行 awb init")
    config = json.loads(path.read_text(encoding="utf-8-sig"))
    if not (
        isinstance(config, dict)
        and config.get("default_level") in ("L1", "L2", "L3", "L4")
        and isinstance(config.get("tracks"), dict)
        and set(config["tracks"]) == {"T", "W"}
        and all(
            isinstance(v, str) and v.strip()
            for v in [config.get("name"), *config["tracks"].values()]
        )
    ):
        raise ValueError("请检查 config.json 的 name、default_level、tracks.T 和 tracks.W")
    return root, config
