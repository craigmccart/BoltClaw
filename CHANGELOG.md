# Changelog

All notable changes to BoltClaw are documented here.

## [1.2.0] - Unreleased

- Lead with skill review, two inert sample reports and an isolated local demo.
- Report empty and partial scans explicitly and count only files actually read. Identify generic skill manifests separately from Claude Code paths.
- Separate OpenClaw settings from advisory preferences. Preserve unrelated values, verify saves and restore paired backups.
- Limit the dashboard configuration response to managed fields. Callers relying on unrelated configuration fields should read those from the original file.
- Run the browser suite against a disposable server. The Docker demo uses a named configuration volume and keeps Ollama internal.

## [1.1.3] - 2026-12-08

### Security

- **cross-spawn updated to 7.1.2** - `cross-spawn` comes in through the MCP SDK
  (`@modelcontextprotocol/sdk`), and the lock file pinned 7.0.6. That version has three Windows
  command and argument injection bugs, published as advisories in early December 2026:
  - [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) (critical) -
    command injection when spawning batch files
  - [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) (high) - argument
    injection via backslashes before a double quote
  - [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) (high) - command
    injection when the command is not a plain program name or path

  7.1.1 fixes all three. 7.1.2 is the next patch release and also fixes running batch files
  found on PATH. The SDK already allows this version (`^7.0.5`), so only the lock file changed.
- **Low exposure** - BoltClaw's MCP server is the process that gets spawned (by Claude Code or
  another MCP client). It does not spawn untrusted commands, and it does not load the SDK's
  client code that uses `cross-spawn`. The `boltclaw` npm package does not bundle `cross-spawn`
  or ship a lock file, so npm picks the version at install time. Installs made since 28 November
  2026 should already have a fixed version. Older installs, including a cached `npx` copy, may still
  hold 7.0.6, and reinstalling fixes that. The lock file fix matters most for this repo's own
  development setup and Docker build.

## [1.1.2] - 2026-12-07

### Security hardening

- **Scan paths are checked after following symlinks** - path checks used to look at the path as
  typed. A symbolic link or Windows junction already inside the scan folder (for example one
  shipped in a cloned skill repo) could point the scanner somewhere else, such as `~/.ssh`. The
  dashboard now resolves the scan path to its real location and checks that again against the
  scan folder and the blocked paths. Links that point outside, or at nothing, are refused, and
  the scanner is given the checked real path.

### Dependencies

- Dependabot patch and minor updates: `actions/setup-node` 7.2.0, `codeql-action` 4.39.4,
  `@playwright/test` 1.65.1, `express-rate-limit` 8.7.5, `@types/react` 19.3.3,
  `autoprefixer` 10.7.0, `postcss` 8.5.34.

### Docker hardening

- **Supplied token kept out of the logs** - if you set `BOLTCLAW_API_TOKEN`, the dashboard now
  says a token was supplied and prints the plain URL, not the token. If BoltClaw generates the
  token itself, it still prints the Authenticated URL so you can open the dashboard, plus the
  real path of the token file.
- **Dashboard runs as a normal user** - the image now runs as the `node` user (uid 1000), not
  root. The token and audit log live in `/home/node/.openclaw/`. The app code stays owned by
  root, so the server cannot change it.
- **Capabilities dropped** - the dashboard service drops all Linux capabilities and sets
  `no-new-privileges`. GitHub URL scans (git) still work without adding any back.
- **Ollama on loopback only** - Ollama has no login, so its port is now published on
  `127.0.0.1` only, like the dashboard.
- **Smaller image with no dev tools** - the build uses `npm ci` (exact versions from the lock
  file), and the final image carries only the dashboard's production dependencies. Image size
  went from 466 MB to 287 MB.
- **Scan root matches the mount** - docker-compose sets `BOLTCLAW_SCAN_ROOT=/test-skills`, the
  folder it mounts read-only. Point it at your own mounted skills folder to scan those instead.
- **Runtime files ignored by git** - `boltclaw.json` and `backups/` written into
  `docker/openclaw-defaults/` by a running container are now in `.gitignore`.

### Tests

- Four new unit tests cover links inside the scan folder. 33 unit tests in total.
- The "non-existent path" E2E test now uses the Docker scan root (`/test-skills`, or
  `BOLTCLAW_SCAN_ROOT` if set).

## [1.1.1] - 2026-11-18

### Security fix

- **API token was readable without authentication** — the dashboard embedded the token in the
  HTML served for any non-root page path, and the server listened on all network interfaces.
  Anyone who could reach port 3000 could read the token and use the API. The token is no longer
  embedded in any page, and the server now listens on `127.0.0.1` by default (`HOST` overrides).
  See SECURITY.md. The `boltclaw` npm package (MCP server) was not affected.
- The dashboard keeps the token for the browser tab, so a reload no longer loses it, and shows a
  plain notice when opened without a token instead of a blank page.
- docker-compose publishes the dashboard port on loopback only.

### Tests

- End-to-end tests now authenticate (they predated token auth and had been failing), and three
  new ones cover token handling. Run them with `BOLTCLAW_API_TOKEN` set. 24 end-to-end, 29 unit.

### Security hardening

- **Scanner no longer follows symlinks** — a scanned skill could previously include a symbolic
  link to a file outside its own directory and have matching lines echoed back in scan results.
- **Rate limiting on the dashboard server** — 600 requests a minute per client by default,
  configurable with `BOLTCLAW_RATE_LIMIT`.
- **File size check and read now use one file handle** — closes a check-then-read race in the
  scanner.
- **Dependency updates** — `npm audit` findings reduced from 20 to 1 (low severity, dev-only
  build tool). Runtime dependencies have none.

### Repo tooling

- CodeQL and Dependabot enabled. CI actions pinned to commit SHAs.
- Added CONTRIBUTING, CODE_OF_CONDUCT, issue and PR templates.
- Unit tests create temp directories with `mkdtemp` instead of predictable names.

## [1.1.0] - 2026-04-22

### Scanner improvements

- **Clipboard access pattern** — new `clipboard-access` pattern (warning) detects skills that
  read from the system clipboard via `navigator.clipboard`, `pyperclip.paste()`, `pbpaste`,
  `xclip -o`, `xdotool getclipboard`, or Win32 clipboard APIs. Clipboard content routinely
  includes passwords, tokens, and private data and is never expected to leave the machine.
- **Screen capture pattern** — new `screen-capture` pattern (warning) detects skills that take
  screenshots via `PIL.ImageGrab`, `pyautogui.screenshot()`, `mss`, `screencapture`, `scrot`,
  or the Electron `desktopCapturer` API. Silent screen capture is a serious privacy risk.
- **mcp-manifest-mismatch tightened** — severity reduced from `warning` to `caution`, pattern
  narrowed to synchronous file/shell operations (`readFileSync`, `readFile`, `execSync`,
  `spawnSync`) only. Removed `fetch`, `axios`, and `exec` which were generating false positives
  on legitimate MCP server code.

### Package metadata

- `packages/mcp-server/package.json` — author field updated to include `support@sonofg0tham.dev`.
- npm version badge added to README.

### Testing

- 2 new unit tests: `clipboard-access` pattern detection, `screen-capture` pattern detection.
- Total unit tests: 26 (9 server validation + 17 skill-scanner analysis).

---

## [1.0.0] - 2026-04-20

First stable release. BoltClaw is a local security dashboard for Claude Code skills and MCP
servers — scan before you install, harden your agent config, and see what your agent can access.

### Security hardening

- **API token authentication** — shared-secret token required on all `/api/*` routes, generated
  on first run and saved to `~/.openclaw/boltclaw-token`. Constant-time comparison prevents
  timing attacks. Token auto-injected into the served dashboard so users don't need to copy-paste.
- **Path traversal prevention** — local scan paths validated against a configurable root
  (`BOLTCLAW_SCAN_ROOT`), with explicit blocks on sensitive paths (`~/.ssh`, `~/.aws`, `/etc/passwd`,
  `.git/config`). Shell metacharacters rejected at the validation layer.
- **GitHub clone safety** — cloned repos capped at 50 MB and 10,000 files. Shallow single-branch
  clone with `--no-tags` and `--filter=blob:limit=10m`. `GIT_TERMINAL_PROMPT=0` prevents credential
  hangs. Redirect following disabled. Post-clone size enforcement catches repos that slip past the
  server-side filter.
- **Dependency hygiene** — all 5 Vite vulnerabilities resolved via `npm audit fix`. Zero known
  vulnerabilities in runtime dependencies. `SECURITY.md` documents the audit policy and current
  status.
- **Audit log persistence** — audit events written to `~/.openclaw/boltclaw-audit.jsonl` and
  reloaded on startup. Sensitive fields (tokens, secrets) redacted before logging.
- **Scan rate limiting** — concurrent scan cap of 3 to prevent resource exhaustion via parallel
  clone requests.
- **CSP headers** — Helmet with a restrictive Content Security Policy on all responses.
- **Automatic config backups** — every config write creates a timestamped backup before applying.

### Skill scanner

- **15 threat patterns across 6 categories** — exfiltration (curl/wget, fetch/axios, webhooks),
  prompt injection (instruction override, system prompt manipulation, role override, tool output
  injection), obfuscation (base64, eval/exec, hex encoding), permissions (sudo/privilege escalation,
  env variable access, undeclared MCP capabilities), filesystem (sensitive file access, write
  operations, Python file writes), execution (Python subprocess, shell execution, browser automation,
  captcha bypass, proxy/anonymisation).
- **Plain-English impact explanations** — every pattern includes a "Why this matters" description
  written for non-expert users, not security professionals.
- **Risk scoring** — 0-100 score based on unique pattern matches (deduplication prevents stacking),
  weighted by severity (danger=50, warning=25, caution=10). Capped at 100. Levels: Safe, Caution,
  Warning, Danger.
- **GitHub URL scanning** — paste a GitHub repo or subdirectory URL directly into the scanner.
- **File upload scanning** — drag-and-drop or file picker for single-file scans.
- **Bulk audit** — scans all skills in `~/.claude/skills` in one click from the Permission Dashboard.

### Bug fixes

- **scoreToLevel boundary** — score of exactly 50 now correctly returns `danger` instead of
  `warning`. The threshold was `<= 50`; corrected to `< 50`. A single high-severity pattern hit
  (curl, sudo, eval) was being under-reported.
- **Two pre-existing TypeScript errors** — `riskOrder[b.riskLevel]` undefined-return fixed with
  `?? 0` nullish coalesce; `check.error` discriminated union narrowing fixed with explicit cast.

### Platform retargeting (Round 3 Phase 1)

BoltClaw was originally built around a fictional "claw ecosystem" (OpenClaw, NanoClaw, NemoClaw).
All user-facing surfaces have been retargeted to the real platforms BoltClaw actually works with:

- Skill scanner targets Claude Code skills (`.claude/skills/`) and MCP servers.
- Two fictional scanner patterns replaced: `nanoclaw-container-escape` and `nanoclaw-sdk-abuse`
  replaced with `mcp-tool-output-injection` (indirect prompt injection via tool output) and
  `mcp-manifest-mismatch` (undeclared capabilities in MCP server code).
- Skills discovery updated to `~/.claude/skills` and the `CLAUDE_SKILLS_DIR` env var.
- All UI strings, MCP tool descriptions, README, CLAUDE.md, and POSITIONING.md updated.
- Competitor table updated to real tools: SecureClaw, AgentVerus, Snyk ToxicSkills, MintMCP,
  Anthropic sandbox-runtime.
- Config engine internals (`openclaw.json`, `OpenClawConfig` types, backup filename prefix) are
  intentionally unchanged — targeted for Phase 2.

### Testing

- **24 unit tests** — 9 in `packages/dashboard/src/server.test.ts` (API validation, clone safety
  flags), 15 in `packages/skill-scanner/src/analyzer.test.ts` (risk scoring, deduplication, score
  cap, platform detection, multi-file scanning, node_modules skip, summary text).
- **21 Playwright E2E tests** across 5 suites covering UI rendering, navigation, API validation,
  security input sanitisation, and config round-trips.
- **GitHub Actions CI** — build and unit tests run on every push and pull request to main.

### Documentation

- README leads with the "why this matters" story (Snyk 36% prompt injection finding).
- `SECURITY.md` — vulnerability reporting policy, dependency hygiene policy, hardening measures.
- `POSITIONING.md` — market analysis, target audience, competitive positioning, pre-showcase checklist.
- `CLAUDE.md` — project context and architecture for AI assistant sessions.

---

## [0.1.0] - 2026-03-23

Initial internal build. Setup Wizard, Skill Scanner, Permission Dashboard, and Audit Log shipped
as a working monorepo. Config engine targeting a placeholder agent schema. Docker stack with
hardened container, Ollama, and dashboard service.
