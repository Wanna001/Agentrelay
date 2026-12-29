"""Create a new local playground under the current directory. No network calls."""

import subprocess
import sys
import tempfile
from pathlib import Path


def main():
    root = Path(tempfile.mkdtemp(prefix="relay-demo-", dir=Path.cwd()))
    print("Demo folder:", root, flush=True)

    def awb(*args):
        subprocess.run(
            [sys.executable, "-X", "utf8", "-m", "agentrelay", *args], cwd=root, check=True
        )

    awb("init", "--profile", "software", "--name", "Northwind · 报表工具")

    def task(key, title, note, owner, *deps):
        awb("new", key, "--title", title, "-m", note, "-u", "Morgan", "-f", "src/" + key, *deps)
        if owner:
            awb("claim", key, "-r", "1", "-u", owner, "-m", "核对验收要求和边界示例")

    task("T101", "导入订单数据", "在预览中标出格式错误的行", "Ada")
    awb(
        "pulse",
        "T101",
        "-r",
        "2",
        "-u",
        "Ada",
        "-m",
        "已覆盖空行和重复列名",
        "--next",
        "补充日期格式示例",
    )
    task("T102", "导出月度报表", "保留列顺序并校验合计", "Kai")
    awb(
        "submit",
        "T102",
        "-r",
        "2",
        "-u",
        "Kai",
        "-m",
        "导出逻辑待核验",
        "--test",
        "模拟示例，未执行真实计算",
    )
    task("T103", "补充使用说明", "核对示例和按钮名称", None, "--join", "T102")
    task("W101", "整理测试样例", "在隔离目录验证数据格式", "Uma")
    awb(
        "request",
        "W101",
        "-r",
        "2",
        "-u",
        "Uma",
        "-m",
        "申请更新演示样例",
        "--risk",
        "可能改变示例输出",
        "--rollback",
        "恢复原样例",
    )
    task("W102", "检查运行环境", "核对支持的 Python 版本", None)
    awb("start")


if __name__ == "__main__":
    main()
