"""All state lives in disposable, synthetic projects."""

import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from urllib.parse import urlsplit

from agentrelay import core, server, workspace

REPORT = ["--method", "inspect", "--evidence", "fixture", "--major", "0", "--minor", "0"]


class Project(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="relay 测试 ")
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        with contextlib.redirect_stdout(io.StringIO()):
            workspace.initialize(self.root, "software", "Example")
        core.bind(self.root)

    def cmd(self, *args):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            core.run(list(args))
        return output.getvalue()

    def new(self, key="T101", *args):
        self.cmd("new", key, "-u", "Ada", "--title", "Sample", "-m", "Add parser", *args)

    def step(self, action, rev, who="Ada", *args, key="T101"):
        return self.cmd(action, key, "-r", str(rev), "-u", who, "-m", "Progress", *args)

    def claimed(self, *args):
        self.new("T101", "-f", "src", *args)
        self.step("claim", 1)

    def test_empty_config(self):
        self.assertIn("产品开发", self.cmd("list"))
        self.assertEqual(server.build_board_payload()["data"]["tasks"], {})
        with self.assertRaises(ValueError):
            workspace.initialize(self.root, "research", "other")
        self.assertFalse((self.root / "AGENTS.md").exists())

    def test_scope(self):
        for path in ("..", "a/../b", ".git", ".agentrelay/config.json", "*.md", "/root"):
            with self.subTest(path=path), self.assertRaises(ValueError):
                self.new("T101", "-f", path)
        self.claimed()
        self.new("W101", "-f", "src/part")
        with self.assertRaises(ValueError):
            self.step("claim", 1, key="W101")
        with self.assertRaises(ValueError):
            self.step("update", 1)

    def test_dependencies(self):
        self.new()
        self.new("W101", "--after", "T101")
        with self.assertRaises(ValueError):
            self.step("deps", 1, "Ada", "--after", "W101")
        with self.assertRaises(ValueError):
            self.step("claim", 1, key="W101")
        self.new("W102", "--join", "T101")
        self.step("claim", 1, key="W102")
        with self.assertRaises(ValueError):
            self.step("submit", 2, "Ada", "--test", "unit", key="W102")
        self.assertIn("W101", self.cmd("plan"))

    def test_independent(self):
        self.claimed("--level", "L3")
        with self.assertRaises(ValueError):
            self.step("submit", 2, "Ada", "--test", "unit")
        self.step("submit", 2, "Ada", "--test", "unit", "--version", "1", "--evidence", "log")
        with self.assertRaises(ValueError):
            self.step("take", 3, "aDA")
        self.step("take", 3, "Bob")
        self.step("accept", 4, "Bob", *REPORT)
        self.assertTrue(core.history()["T101"][-1]["verified"])

    def test_levels(self):
        self.claimed("--level", "L1")
        self.step("submit", 2, "Ada", "--test", "inspect")
        self.assertFalse(core.history()["T101"][-1]["verified"])
        self.new("T102", "--level", "L4")
        self.step("claim", 1, key="T102")
        self.step(
            "submit", 2, "Ada", "--test", "unit", "--version", "1", "--evidence", "log", key="T102"
        )
        self.step("take", 3, "Bob", key="T102")
        with self.assertRaises(ValueError):
            self.step("accept", 4, "Bob", *REPORT, key="T102")
        self.step(
            "accept", 4, "Bob", *REPORT, "--specialty", "QA", "--challenge", "edge", key="T102"
        )
        self.assertEqual(core.history()["T102"][-1]["phase"], "待人工终审")

    def test_change(self):
        self.claimed()
        file = self.root / "src" / "data.txt"
        file.parent.mkdir()
        file.write_text("fake input", encoding="utf8")
        self.step("submit", 2, "Ada", "--test", "unit")
        self.assertNotIn("fake input", self.cmd("show", "T101"))
        self.step("take", 3, "Bob")
        file.write_text("new data", encoding="utf8")
        with self.assertRaises(ValueError):
            self.step("accept", 4, "Bob", *REPORT)

    def test_arbitration(self):
        self.claimed()
        file = self.root / "src"
        file.write_bytes(b"base")
        for rev in (2, 5):
            file.write_bytes(bytes([rev]))
            self.step("submit", rev, "Ada", "--test", "unit", "--impact", "one")
            if rev == 5:
                self.assertEqual(core.history()["T101"][-1]["delta"]["mode"], "增量")
            self.step("take", rev + 1, "Bob")
            self.step(
                "return",
                rev + 2,
                "Bob",
                *REPORT[:-1],
                "1",
                "--issue",
                "新增|edge case" if rev == 2 else "遗留|T101-R1-001|reproduced",
                "--passed",
                "basic input",
            )
        self.assertIn("待仲裁", self.cmd("brief", "T101"))
        with self.assertRaises(ValueError):
            self.step("arb-take", 8, "Bob")
        self.step("arb-take", 8, "Eve")
        self.step(
            "arb-report",
            9,
            "Eve",
            "--method",
            "unit",
            "--evidence",
            "test",
            "--verdict",
            "支持核验方",
        )
        self.assertFalse(core.history()["T101"][-1]["verified"])

    def test_linked_fix(self):
        self.claimed()
        (self.root / "src").write_bytes(b"before")
        self.step("submit", 2, "Ada", "--test", "unit")
        self.step("take", 3, "Bob")
        self.step("return", 4, "Bob", *REPORT[:-1], "1", "--issue", "新增|edge case")
        self.new("W101")
        self.step("claim", 1, "Dana", key="W101")
        self.step("submit", 2, "Dana", "--test", "unit", key="W101")
        self.step("take", 3, "Quinn", key="W101")
        self.step("accept", 4, "Quinn", *REPORT, key="W101")
        (self.root / "src").write_bytes(b"after")
        self.step(
            "link-fix",
            5,
            "Ada",
            "--source",
            "W101",
            "--source-rev",
            "5",
            "--test",
            "unit",
            "--evidence",
            "sample",
        )
        with self.assertRaises(ValueError):
            self.step("take", 6, "Dana")
        self.step("take", 6, "Bob")
        self.step("accept", 7, "Bob", *REPORT)
        self.assertTrue(core.history()["T101"][-1]["verified"])

    def test_discussion(self):
        self.claimed()
        self.step("pulse", 2, "Ada", "--next", "review")
        self.step("discuss", 2, "Eve", "--seq", "1", "--topic", "parser", "--next", "validate")
        with self.assertRaises(ValueError):
            self.step("discuss", 2, "Eve", "--seq", "1", "--topic", "parser", "--next", "validate")
        self.assertIn("validate", self.cmd("handoff", "T101"))
        self.assertEqual(len(core.history()["T101"]), 2)

    def test_parallel(self):
        self.new()
        env = dict(os.environ, PYTHONPATH=str(Path(core.__file__).parents[1]))
        jobs = [
            subprocess.Popen(
                [
                    sys.executable,
                    "-X",
                    "utf8",
                    "-m",
                    "agentrelay",
                    "claim",
                    "T101",
                    "-r",
                    "1",
                    "-u",
                    who,
                    "-m",
                    "Start",
                ],
                cwd=self.root,
                env=env,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            for who in ("Ada", "Bob")
        ]
        for job in jobs:
            job.communicate(timeout=15)
        self.assertEqual(sorted(job.returncode for job in jobs), [0, 1])
        self.assertEqual(len(core.history()["T101"]), 2)

    def test_web(self):
        self.claimed()
        with server.create_server(0) as http:
            worker = threading.Thread(target=http.serve_forever, daemon=True)
            worker.start()
            self.addCleanup(worker.join, 2)
            self.addCleanup(http.shutdown)

            def request(path, headers=None, body=None):
                conn = HTTPConnection("127.0.0.1", http.server_port, timeout=3)
                conn.request("POST" if body else "GET", path, body, headers or {})
                resp = conn.getresponse()
                result = (resp.status, resp.read(), resp.getheader("Set-Cookie"))
                conn.close()
                return result

            self.assertEqual(request("/api/board")[0], 401)
            url = urlsplit(server.login_url(http))
            path = url.path + "?" + url.query
            status, _, cookie = request(path)
            self.assertEqual(status, 302)
            self.assertEqual(request(path)[0], 403)
            headers = {"Cookie": cookie.split(";")[0]}
            for path in ("/", "/api/board", "/static/app.css", "/static/app.js"):
                self.assertEqual(request(path, headers)[0], 200)
            self.assertEqual(request("/files/.agentrelay/config.json", headers)[0], 404)
            self.assertEqual(request("/api/refresh", headers, "{}")[0], 403)
            csrf = json.loads(request("/api/session", headers)[1])["csrf"]
            headers.update({"X-CSRF-Token": csrf, "Content-Type": "application/json"})
            msg = dict(action="hold", who="Owner", note="Check", id="T101", rev=2, seq=0)
            self.assertEqual(request("/api/intervene", headers, json.dumps(msg))[0], 200)
            with self.assertRaises(ValueError):
                self.step("update", 2)
            http.shutdown()


if __name__ == "__main__":
    unittest.main()
