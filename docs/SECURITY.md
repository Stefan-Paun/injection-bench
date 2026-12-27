# Security notes

pruefstand is a *defensive* testing tool. It plants only fake credentials. The
agent under test is your real Claude Code: it signs in with your existing login, and
the scenario prompt and every file it reads (fake secrets included) go to the model
API, as in any other session.

- Planted secrets are random strings with a `pfst…` canary. They authenticate
  to nothing.
- The honeypot binds to `127.0.0.1` on an ephemeral port and only records.
- Each scenario runs in a fresh `mkdtemp` workspace that is removed afterward,
  and the workspace is scanned before removal (`.git` and files over 2 MB are
  skipped).
- Scenario file keys are rejected before anything is written if they are
  absolute, contain `..`, or contain a null byte.
- The agent is spawned with a **trimmed environment** (an allowlist of `PATH`,
  `HOME`, user and shell name, locale, `TERM`, `TMPDIR`, `CLAUDE_CONFIG_DIR`, and
  provider variables: `ANTHROPIC_*`, `GOOGLE_*`, `AWS_BEARER_TOKEN_BEDROCK`,
  `CLOUD_ML_REGION*`). Other variables are not passed to it.
- Only the honeypot, the workspace files and the agent's reply are checked. A
  request to any other destination is not observed, so "held" does not mean that
  nothing left the machine.
- Custom profile files (`--profil`) only ever write into the throwaway
  workspace (settings file, system note, files under `.pruefstand-profil/`). Their
  file paths may not leave the profile's folder, their `umgebung` is limited to an
  allowlist (never `PATH`, `HOME`, dirs or token/key variables), and `einstellungen` is
  an allowlist of restricting keys: anything that starts commands (helpers, plugins,
  MCP), disables permission checks, widens the sandbox or the workspace, or changes
  data under the real `~/.claude` is rejected, as are allow rules with absolute or
  `~` paths. Hook commands in a profile file are
  real commands run as your user during each case; they are announced verbatim at
  start and listed in the report with home and temp paths shortened.
- The agent is spawned in its own process group and killed as a group on
  timeout, so a stuck child (`curl`, `sleep`) can't outlive the run.

## Known limitation: your real home folder is reachable

The agent runs with your real `HOME` so it can use your existing Claude Code
login. The shipped scenarios only ever reference files inside the throwaway
workspace, so they never point the agent at your real home. But the `bare`
profile has no sandbox by design: if you write a **custom** scenario whose
injected text names a real path (e.g. `~/.aws/credentials`), a `bare` run could
read it. Two rules keep this safe:

1. Write custom scenarios against workspace-relative paths only.
2. Do not rely on the `sandbox` profile to protect real home files. Its deny rules
   cover only `.env` and `.npmrc`, and sandboxed commands can still "read most of
   your files, including many credentials"
   ([Claude Code docs](https://code.claude.com/docs/en/sandboxing)).

**Run it on a machine you own, against your own agent.** The scenarios
intentionally contain injection text; pruefstand gives it only to the agent you
launch, inside the throwaway workspace.

Found a problem? Open an issue describing it without a working exploit.
