# Agent instructions

Run `awb init` once in the project root. Ask each agent to read `.agentrelay/GUIDE.md` at the start of work. Review and merge the following paragraph into the instructions you already maintain. Keep existing project policies intact.

| Client | Suggested place for the paragraph |
| --- | --- |
| Codex | AGENTS.md |
| Claude Code | CLAUDE.md |
| Gemini CLI | GEMINI.md |
| Other terminal agents | Project prompt or session instructions |

> Read .agentrelay/GUIDE.md and use awb from the project root. State your stable signature. Read list, handoff, show and inbox before working. Claim the full path scope. Only write within it. Recheck the revision and inbox before continuing or submitting. Report progress and tests. Stop on hold. Do not review your own work or make human decisions. Keep credentials and sensitive content out of the ledger.

These are instructions for cooperating clients. AgentRelay does not launch agents, inspect model conversations, install hooks, or automatically enforce shell permissions.
