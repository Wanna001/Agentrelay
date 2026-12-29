# AgentRelay

[简体中文](README.zh-CN.md) · [Workflow guide](docs/workflow.md) · [Agent instructions](integrations/README.md) · [Apache-2.0](LICENSE)

Coordinate people and coding agents working in **one local checkout**. Give each task an owner, reserve paths, and hand work to a different reviewer. A local dashboard shows who is working, what is blocked, and which decisions need a human.

The CLI and dashboard share an append-only event history. No model credentials, database server, or cloud account required. The dashboard and workflow messages are in Simplified Chinese.

![AgentRelay dashboard showing a simulated reporting project](docs/dashboard.png)

## Try it

Use Python 3.11 or newer. Windows is the primary tested platform. From a PowerShell terminal with your preferred Python environment active, run

```powershell
git clone https://github.com/Wanna001/Agentrelay.git
cd Agentrelay
python -m pip install .
python examples/demo.py
```

The demo creates a fresh folder of fictional tasks and opens a browser. Stop the server with Ctrl+C or the sidebar button. The demo folder remains available for practice.

## Use your own project

From the project root, run the following once. Initialization refuses to replace existing state.

```powershell
awb init --profile software --name "Example"
awb start
```

Run task commands in a second terminal in the **same project root**. In a new workspace, a small change might start like this.

```powershell
awb new T101 -u Morgan --title "Handle blank rows" -m "Skip blank rows during import" -f src/parser.py
awb claim T101 -r 1 -u Ada -m "Cover empty input first"
awb pulse T101 -r 2 -u Ada -m "Added a test" --next "Run the suite"
awb handoff T101
```

After doing the work, submit actual results with `awb submit`. A different person or agent runs `awb take` and reviews the evidence. See the [full walkthrough](docs/workflow.md) for revision numbers, returns, escalation and human review. All names and results in examples are fictional.

## What the workflow checks

- **Conflicting edits** · Active tasks cannot claim overlapping file or directory paths. Dependencies can gate claiming or submission.
- **Stale decisions** · Task revisions and a separate activity sequence protect against outdated updates.
- **Review independence** · Four levels range from self-checks to specialist review with human sign-off. Two consecutive returns trigger third-party arbitration.
- **Changed files** · Submissions record local file hashes. Reviewers can see changed paths and checks to repeat.
- **Human intervention** · Pause a task, request evidence or decide an approval request in the dashboard. Decisions are records. They never execute the requested operation.

## Privacy and limits

Use a trusted machine and a single shared folder. Names are self-declared. Path claims coordinate cooperating clients and cannot prevent direct edits. Do not expose the loopback server through a proxy. Anyone with access to local files or a browser session may access sensitive data.

Keep `.agentrelay/` private. It contains task notes, signatures, file names, and hashes. It has its own ignore file. Check staged files before publishing any project. The dashboard does not serve arbitrary workspace files. See [privacy and release checks](docs/privacy.md).

## Development

```powershell
python -m pip install -e .
python -m unittest discover -s tests -v
```

The Python runtime uses the standard library. Browser assets are bundled. The [optional browser test](tests/browser_smoke.py) uses Playwright and Chromium.
