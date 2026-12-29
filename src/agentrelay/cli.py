"""Console entry point."""

import argparse
import sys
from pathlib import Path

from . import __version__, core, workspace


def main():
    args = sys.argv[1:]
    root = Path.cwd().resolve()
    try:
        if args[:1] == ["init"]:
            parser = argparse.ArgumentParser(prog="awb init")
            parser.add_argument("--name")
            parser.add_argument("--profile", choices=workspace.PROFILES, default="general")
            opts = parser.parse_args(args[1:])
            return workspace.initialize(root, opts.profile, opts.name)
        if args[:1] == ["--version"]:
            print(__version__)
            return
        if not args or args[0] in ("--help", "-h"):
            print(
                "AgentRelay · awb init [--profile software|research|general] · awb start [--no-browser]"
            )
            return core.run(["--help"])
        core.bind(root)
        if args[0] == "start":
            from .server import serve

            parser = argparse.ArgumentParser(prog="awb start")
            parser.add_argument("--no-browser", action="store_true")
            parser.add_argument("--port", type=int)
            opts = parser.parse_args(args[1:])
            return serve(opts.port, not opts.no_browser)
        core.run(args)
    except KeyboardInterrupt:
        return
    except (ValueError, OSError, KeyError) as error:
        raise SystemExit(str(error)) from None
