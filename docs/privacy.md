# Local data and publication checklist

## Data boundaries

- Run in a trusted project root. AgentRelay reads its configuration and event history from `.agentrelay/`. Initialization does not search ancestor directories or rewrite existing agent instructions.
- Task descriptions, signatures, activity, decisions, relative paths, versions, and file digests are stored locally as plaintext. The dashboard displays these to the local session. Approval links are single-use and expire after 45 seconds. Treat the terminal, browser history and clipboard as sensitive.
- The UI polls declared paths for modification times. Submission and verification read scoped files and explicit dependencies to compare SHA-256 digests. Directory scopes include descendants. Avoid broad scopes. The scanner skips .git, .agentrelay, .venv, node_modules and __pycache__ directories. A hash does not anonymize a predictable input.
- No arbitrary workspace file download route is exposed. No telemetry, external fonts or model calls are required. Browser preferences and starred task IDs use local storage. The last reviewer name is kept in session storage.
- Keep the server on loopback. Session cookies, revision checks and path claims support cooperation on trusted systems. They cannot protect against an untrusted local user, malicious checkout or direct edits to the event store.

## Before sharing code

1. Use synthetic tasks for documentation and screenshots. Check image metadata and visible names.
2. Stage only reviewed source files, tests, documentation and license files. Check `git diff --cached --name-only`, `git diff --cached` and commit author metadata.
3. Exclude runtime state, notes, private datasets, logs, shortcuts, environments and build caches. Ignore rules do not remove previously tracked files. Inspect history before making a repository public.
4. Build from a clean checkout. Inspect distribution contents and test installation in an empty folder. Share only the audited commit.

If sensitive information was published, stop distribution and assess access. Removing a branch or reverting a commit cannot recall existing copies.
