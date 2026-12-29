"""Loopback-only approval dashboard. No project file serving."""

import hashlib
import io
import json
import os
import secrets
import threading
import time
import webbrowser
from argparse import Namespace
from contextlib import redirect_stdout
from datetime import datetime
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from . import activity as feed
from . import core as board
from . import review as qa

APP_DIR = Path(__file__).resolve().parent / "web"
HUMAN_ACTIONS = ("approve", "reject", "signoff", "revise", "resolve", "withdraw")
MAX_BODY = 65536


def scope_snapshot(tasks):
    touched, recent = {}, []
    for key, h in tasks.items():
        event = h[-1]
        if event["state"] in board.CLOSED:
            continue
        for rel in event["files"]:
            path = board.ROOT / rel
            stamp, folder = "", False
            try:
                if path.resolve() == path and path.is_relative_to(board.ROOT):
                    stamp = (
                        datetime.fromtimestamp(path.stat().st_mtime)
                        .astimezone()
                        .isoformat(timespec="seconds")
                    )
                    folder = path.is_dir()
                    recent.append(dict(at=stamp, label=key, path=rel))
            except OSError:
                pass
            touched.setdefault(key, []).append([rel, stamp, folder])
    return touched, sorted(recent, key=lambda r: r["at"], reverse=True)[:6]


def build_experts(tasks):
    """汇总全部参与过执行、独立核验、人工终审或建单的专家序列。"""
    roster = {}

    def slot(name):
        clean = (name or "").strip()
        if not clean:
            return None
        key = qa.ident(clean)
        item = roster.get(key)
        if item is None:
            item = {
                "key": key,
                "name": clean,
                "roles": [],
                "ownedActive": [],
                "ownedClosed": [],
                "reviewActive": [],
                "reviewDone": [],
                "decided": [],
                "createdCount": 0,
                "eventCount": 0,
                "stats": dict(reviews=0, returns=0, disputes=0, reports=0, upheld=0, removed=0),
                "lastAt": "",
                "lastAction": "",
                "lastTaskId": "",
            }
            roster[key] = item
        return item

    def add_role(item, role):
        if role not in item["roles"]:
            item["roles"].append(role)

    def add_unique(bucket, task_id):
        if task_id not in bucket:
            bucket.append(task_id)

    for task_id, hist in tasks.items():
        latest = hist[-1]
        is_closed = latest["state"] in board.CLOSED
        owner = slot(latest.get("owner"))
        if owner:
            add_role(owner, "执行负责")
            add_unique(owner["ownedClosed"] if is_closed else owner["ownedActive"], task_id)

        reviewer = slot(latest.get("reviewer"))
        if reviewer:
            add_role(reviewer, "独立核验")
            if qa.phase(latest) == "核验中":
                add_unique(reviewer["reviewActive"], task_id)

        if qa.phase(latest) == "仲裁中":
            agent = slot(latest["arbiter"])
            add_role(agent, "第三方仲裁")
            add_unique(agent["reviewActive"], task_id)
        decider = slot(latest.get("decider"))
        if decider:
            add_role(decider, "人工终审")
            add_unique(decider["decided"], task_id)

        for ev in hist:
            if ev["action"] == "policy-archive":
                continue
            actor = slot(ev.get("who"))
            if not actor:
                continue
            actor["eventCount"] += 1
            at = ev.get("at", "")
            if at >= actor["lastAt"]:
                actor["lastAt"] = at
                actor["lastAction"] = ev.get("action", "")
                actor["lastTaskId"] = task_id
            act = ev.get("action", "")
            if act in ("claim", "update", "block", "submit", "request", "record"):
                add_role(actor, "执行负责")
            elif act in qa.arb.OPS:
                add_role(actor, "第三方仲裁")
                if act == "arb-report":
                    add_unique(actor["reviewDone"], task_id)
                    actor["stats"]["reports"] += 1
                    report = ev["arbitration"]
                    if report["verdict"] in ("支持核验方", "部分成立", "支持执行方"):
                        prev = hist[report["returnRev"] - 1]
                        stats = slot(prev["who"])["stats"]
                        total = len(qa.arb.items(prev, len(qa.arb.rounds(hist[: prev["rev"]]))))
                        stats["upheld"] += len(report["keep"])
                        stats["removed"] += total - len(report["keep"])
            elif act in qa.PEER:
                add_role(actor, "独立核验")
                if act in ("accept", "return", "dispute", "sample"):
                    add_unique(actor["reviewDone"], task_id)
                    actor["stats"]["reviews"] += 1
                    actor["stats"]["returns"] += int(act == "return")
                    actor["stats"]["disputes"] += int(act == "dispute")

            elif act in ("approve", "reject", "withdraw") + qa.HUMAN:
                add_role(actor, "人工终审")
                add_unique(actor["decided"], task_id)
            elif act == "new":
                actor["createdCount"] += 1
                add_role(actor, "协调建单")

    result = list(roster.values())
    for item in result:
        # 避免同一任务同时重复计入“正在核验”和“已核验记录”
        active_set = set(item["reviewActive"])
        item["reviewDone"] = [tid for tid in item["reviewDone"] if tid not in active_set]
        item["totalTasks"] = len(
            set(item["ownedActive"])
            | set(item["ownedClosed"])
            | set(item["reviewActive"])
            | set(item["reviewDone"])
            | set(item["decided"])
        )
    result.sort(
        key=lambda x: (
            len(x["ownedActive"]) + len(x["reviewActive"]),
            len(x["reviewDone"]) + len(x["ownedClosed"]) + len(x["decided"]),
            x["lastAt"],
        ),
        reverse=True,
    )
    return result


def build_board_payload():
    """在登记锁保护下读取实时工作台快照与专家序列。"""
    with board.lock("write.lock"):
        tasks = board.history()
        streams = {i: feed.status(board, h) for i, h in tasks.items()}
    touched, recent = scope_snapshot(tasks)
    data = dict(tasks=tasks, touched=touched, alerts=[], project=board.CONFIG)
    data["streams"] = streams
    data["plan"] = board.scheduler.plan(tasks, board.conflicts, streams)
    meta = {}
    for task_id, hist in tasks.items():
        latest = qa.arb.view(hist)
        meta[task_id] = {
            "arbitration": qa.arb.info(hist, board.now()),
            "domain": board.domain(latest),
            "level": qa.level(latest),
            "phase": qa.phase(latest),
            "humanOptions": qa.human_options(latest),
            "peerOptions": qa.peer_options(latest),
            "canWithdraw": latest["state"] not in board.CLOSED,
            "ownersHistory": sorted({x["owner"] for x in hist if x.get("owner")}),
        }
    experts = build_experts(tasks)
    for expert in experts:
        pulse = max(
            (
                x
                for s in streams.values()
                for x in s["events"]
                if qa.ident(x["who"]) == expert["key"]
            ),
            key=lambda x: x["at"],
            default=None,
        )
        if pulse and pulse["at"] >= expert["lastAt"]:
            expert.update(lastAt=pulse["at"], lastAction=pulse["label"], lastTaskId=pulse["id"])
    return {
        "ok": True,
        "now": board.now().isoformat(),
        "data": data,
        "meta": meta,
        "experts": experts,
        "monitor": dict(status="申报路径修改时间", files=recent),
    }


def apply_human_review(payload):
    """按 协作.py 与 核验规则.py 的全部强校验执行人工审核决策。"""
    if not isinstance(payload, dict):
        raise ValueError("请求格式无效")
    task_id = str(payload.get("id", "")).strip()
    action = str(payload.get("action", "")).strip()
    who = str(payload.get("who", "")).strip()
    note = str(payload.get("note", "")).strip()
    confirm_text = str(payload.get("confirm", "")).strip()
    raw_rev = payload.get("rev")
    if not isinstance(raw_rev, int) or isinstance(raw_rev, bool):
        raise ValueError("缺少有效的当前版本号 rev")
    if action not in HUMAN_ACTIONS:
        raise ValueError(
            "Web 人工审核端仅允许执行 approve / reject / signoff / revise / resolve / withdraw"
        )
    if not task_id or not who or not note:
        raise ValueError("请填写任务号、本人署名和决定理由")

    args = Namespace(
        action=action,
        id=task_id,
        rev=raw_rev,
        who=who,
        note=note,
        files=[],
        title="",
        priority="P2",
        level=None,
        human=False,
        risk="",
        rollback="",
        test="",
        outcome="",
        method="",
        evidence="",
        major=None,
        minor=None,
        specialty="",
        challenge="",
        version="",
    )

    with board.lock("write.lock"):
        tasks = board.history()
        if task_id not in tasks:
            raise ValueError("无此任务")
        seq = feed.status(board, tasks[task_id])["seq"]
        if payload.get("seq", 0) != seq:
            raise ValueError("已有新进展，重新查看后再决定")
        with redirect_stdout(io.StringIO()):
            event = board.transition(tasks, args, confirm=lambda _: confirm_text)
        board.write_event(event)

    refresh_error = ""

    return {
        "ok": True,
        "event": event,
        "level": qa.level(event),
        "phase": qa.phase(event),
        "refreshError": refresh_error,
    }


class ReviewWebServer(ThreadingHTTPServer):
    # Windows 的 SO_REUSEADDR 可能让两个服务共用一个端口。占用时让 create_server 换端口。
    allow_reuse_address = os.name != "nt"
    daemon_threads = True

    def __init__(self, server_address, handler_cls, session_token=None, csrf_token=None):
        super().__init__(server_address, handler_cls)
        self.session_token = session_token or secrets.token_urlsafe(24)
        self.csrf_token = csrf_token or secrets.token_urlsafe(24)
        self.started_at = board.now().isoformat()
        self.probe_id = secrets.token_hex(16)  # 仅用于区分监听实例，不参与登录或鉴权
        self.last_redeemed = None
        self.login_lock = threading.Lock()
        self.invites = {}

    def invite(self, digest):
        with self.login_lock:
            now = time.monotonic()
            self.invites = {k: v for k, v in self.invites.items() if v > now}
            self.invites[digest] = now + 45

    def redeem(self, tok):
        with self.login_lock:
            digest = hashlib.sha256(tok.encode("utf8")).hexdigest()
            if self.invites.pop(digest, 0) <= time.monotonic():
                return False
            self.last_redeemed = digest
            return True


def make_handler():
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt, *args):
            # 保持控制台整洁，不打印敏感参数
            return

        def allowed_hosts(self):
            port = self.server.server_port
            return {f"127.0.0.1:{port}", f"localhost:{port}"}

        def check_host(self):
            host = (self.headers.get("Host") or "").strip().lower()
            return host in self.allowed_hosts()

        def check_cookie(self):
            raw = self.headers.get("Cookie") or ""
            jar = cookies.SimpleCookie()
            try:
                jar.load(raw)
            except cookies.CookieError:
                return False
            morsel = jar.get(f"relay_{self.server.server_port}")
            if not morsel:
                return False
            return secrets.compare_digest(morsel.value, self.server.session_token)

        def check_csrf_and_origin(self):
            if not self.check_host() or not self.check_cookie():
                return False
            origin = (self.headers.get("Origin") or "").strip().lower()
            if origin:
                allowed = {f"http://{h}" for h in self.allowed_hosts()}
                if origin not in allowed:
                    return False
            fetch_site = (self.headers.get("Sec-Fetch-Site") or "").strip().lower()
            if fetch_site and fetch_site not in ("same-origin", "none"):
                return False
            token = (self.headers.get("X-CSRF-Token") or "").strip()
            return bool(token) and secrets.compare_digest(token, self.server.csrf_token)

        def send_bytes(self, status, body, content_type, extra_headers=None):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def send_json(self, status, obj):
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_bytes(status, body, "application/json; charset=utf-8")

        def send_unauth_html(self):
            html = (
                '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                "<title>需要本地授权会话</title>"
                '<body style="font-family:Microsoft YaHei UI,sans-serif;max-width:560px;margin:64px auto;color:#142d40;line-height:1.7">'
                "<h2>未建立本地审核会话</h2>"
                "<p>请在项目目录运行 <b>awb start</b>，使用新的一次性链接。</p></body></html>"
            ).encode("utf-8")
            self.send_bytes(403, html, "text/html; charset=utf-8")

        def do_GET(self):
            if not self.check_host():
                self.send_json(403, {"ok": False, "error": "禁止非本机 Host 访问"})
                return

            parsed = urlparse(self.path)
            path = parsed.path

            if path == "/ready":
                # 只返回独立的公开标记。探测不能消费登录票据，也不计入页面活动。
                self.send_bytes(200, self.server.probe_id.encode("ascii"), "text/plain")
                return

            if path == "/auth":
                qs = parse_qs(parsed.query)
                tok = (qs.get("token") or [""])[0]
                tab = (qs.get("tab") or ["home"])[0]
                if tab not in ("home", "tasks", "team", "review", "archive", "log"):
                    tab = "home"
                if not tok or not self.server.redeem(tok):
                    self.send_unauth_html()
                    return
                self.send_response(302)
                self.send_header(
                    "Set-Cookie",
                    f"relay_{self.server.server_port}={self.server.session_token}; HttpOnly; SameSite=Strict; Path=/",
                )
                self.send_header("Location", f"/#{tab}")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            if path.startswith("/static/"):
                name = path[len("/static/") :]
                if name not in ("app.js", "app.css"):
                    self.send_json(404, {"ok": False, "error": "静态资源不存在"})
                    return
                target = APP_DIR / name
                if not target.is_file():
                    self.send_json(404, {"ok": False, "error": "静态资源缺失"})
                    return
                ctype = (
                    "application/javascript; charset=utf-8"
                    if name.endswith(".js")
                    else "text/css; charset=utf-8"
                )
                self.send_bytes(200, target.read_bytes(), ctype)
                return

            if not self.check_cookie():
                if path.startswith("/api/"):
                    self.send_json(
                        401, {"ok": False, "error": "会话未认证，请从本地启动入口重新打开"}
                    )
                else:
                    self.send_unauth_html()
                return

            if path == "/" or path == "/index.html":
                html_path = APP_DIR / "index.html"
                csp = (
                    "default-src 'self'; script-src 'self'; style-src 'self'; "
                    "img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'"
                )
                self.send_bytes(
                    200,
                    html_path.read_bytes(),
                    "text/html; charset=utf-8",
                    {"Content-Security-Policy": csp},
                )
                return

            if path == "/api/session":
                self.send_json(
                    200,
                    {
                        "ok": True,
                        "csrf": self.server.csrf_token,
                        "version": feed.VER,
                        "build": feed.BUILD,
                        "port": self.server.server_port,
                        "pid": os.getpid(),
                        "startedAt": self.server.started_at,
                        "rootName": board.CONFIG["name"],
                    },
                )
                return

            if path == "/api/board":
                try:
                    since = (parse_qs(parsed.query).get("since") or [""])[0]
                    payload = cached(since)
                    self.send_json(200, payload)

                except Exception as err:
                    self.send_json(500, {"ok": False, "error": str(err)})
                return

            self.send_json(404, {"ok": False, "error": "路径不存在"})

        def read_json_body(self):
            try:
                length = int(self.headers.get("Content-Length") or "0")
            except ValueError:
                raise ValueError("无效请求长度")
            if length < 0 or length > MAX_BODY:
                raise ValueError("请求体过大")
            raw = self.rfile.read(length) if length else b"{}"
            try:
                return json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                raise ValueError("JSON 解析失败")

        def do_POST(self):
            if not self.check_csrf_and_origin():
                self.send_json(
                    403, {"ok": False, "error": "会话或防跨站校验失败，请刷新页面后重试"}
                )
                return
            path = urlparse(self.path).path
            if path == "/api/rendered":
                if self.headers.get("Content-Length", "0") != "0":
                    self.send_json(400, {"ok": False})
                    return
                self.send_json(200, {"ok": True})
                return
            if path == "/api/intervene":
                try:
                    payload = self.read_json_body()
                    with board.lock("write.lock"):
                        event = feed.push(board, board.history(), payload, human=True)
                    self.send_json(200, {"ok": True, "event": event})
                except ValueError as err:
                    self.send_json(400, {"ok": False, "error": str(err)})
                except Exception as err:
                    self.send_json(500, {"ok": False, "error": str(err)})
                return
            if path == "/api/review":
                try:
                    payload = self.read_json_body()
                    result = apply_human_review(payload)
                    try:
                        result["board"] = cached("")
                    except Exception:
                        result["refreshError"] = "已写入，请刷新，勿重复提交"
                    self.send_json(200, result)
                except ValueError as err:
                    self.send_json(400, {"ok": False, "error": str(err)})
                except Exception as err:
                    self.send_json(500, {"ok": False, "error": str(err)})
                return

            if path == "/api/refresh":
                try:
                    self.send_json(200, cached(""))
                except Exception as err:
                    self.send_json(500, {"ok": False, "error": str(err)})
                return

            if path == "/api/shutdown":
                self.send_json(200, {"ok": True, "message": "正在停止本地 Web 审核服务"})
                threading.Timer(0.15, self.server.shutdown).start()
                return

            self.send_json(404, {"ok": False, "error": "接口不存在"})

    return Handler


def create_server(port=None):
    handler = make_handler()
    if port is None:
        for candidate in range(18770, 18780):
            try:
                return ReviewWebServer(("127.0.0.1", candidate), handler)
            except OSError:
                continue
    return ReviewWebServer(("127.0.0.1", port or 0), handler)


def cached(since):
    payload = build_board_payload()
    state = json.dumps(payload["data"], ensure_ascii=False, sort_keys=True)
    marker = hashlib.sha256(state.encode()).hexdigest()
    if since == marker:
        return dict(
            ok=True, now=payload["now"], marker=marker, unchanged=True, monitor=payload["monitor"]
        )
    return dict(payload, marker=marker)


def login_url(server):
    token = secrets.token_urlsafe(32)
    server.invite(hashlib.sha256(token.encode()).hexdigest())
    return f"http://127.0.0.1:{server.server_port}/auth?token={token}"


def serve(port, launch):
    with create_server(port) as server:
        url = login_url(server)
        print("AgentRelay · 仅本机 · 一次性链接 45 秒内有效，请勿分享", flush=True)
        if not launch or not webbrowser.open(url):
            print(url, flush=True)
        print("Ctrl+C 停止服务", flush=True)
        server.serve_forever()
