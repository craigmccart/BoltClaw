<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/craigmccart/BoltClaw/main/assets/boltclaw-logo-dark.svg">
  <img src="https://raw.githubusercontent.com/craigmccart/BoltClaw/main/assets/boltclaw-logo-light.svg" alt="BoltClaw" height="56">
</picture>

[![npm](https://img.shields.io/npm/v/boltclaw?style=flat-square&label=npm)](https://www.npmjs.com/package/boltclaw)
[![CI](https://img.shields.io/github/actions/workflow/status/craigmccart/BoltClaw/ci.yml?style=flat-square&label=CI)](https://github.com/craigmccart/BoltClaw/actions/workflows/ci.yml)
[![Licence](https://img.shields.io/github/license/craigmccart/BoltClaw?style=flat-square&label=licence)](LICENSE)

> Review an agent skill before installing it. BoltClaw highlights suspicious code and instructions, shows the matching lines and explains what to check next.

![BoltClaw overview with the sample scan and OpenClaw configuration review](assets/overview.png)

## Try it locally

With Node.js 22 or newer, run these commands in this repository.

```sh
npm ci
npm run demo
```

Open the **Authenticated URL** printed in the terminal. Choose **Run sample scan** for three findings in a synthetic release helper. Expand a finding to inspect the line and suggested action. Try **Clean sample** to compare results. The demo uses temporary settings and bundled examples. It needs no agent, account, Docker installation or model.

![Sample report showing the line and recommended checks for dynamic evaluation](assets/scan-report.png)

## What it checks

| Workflow | What happens |
|---|---|
| Scanner | Review a file, a local directory under the scan root or a public GitHub repository. The dashboard fetches GitHub sources with Git. |
| Installed skills | Review up to 50 immediate skill directories, with the highest priorities first. |
| OpenClaw settings | Inspect the default sandbox mode, gateway binding and bundled skill allowlist. Preview changes, save with backups and verify the files on disk. |
| Activity | See local scan, configuration change and restore history. Clear the log from this tab. |

## Threat model and limits

A third-party skill may contain code or instructions you would not knowingly run. BoltClaw reads source text without executing it. Pattern matches can come from comments or legitimate code. A clean report cannot rule out harmful behaviour.

- Scans report **complete**, **incomplete** or **empty** coverage. Inspected text formats include Markdown, JavaScript, TypeScript, Python, shell, JSON, YAML, TOML and plain text. The scanner skips unsupported files, symbolic links inside directories and files over 2 MiB. Directory traversal stops at depth 10 and 5,000 candidate files. Skipped folders count once, regardless of their contents.
- Claude Code skill discovery and OpenClaw configuration are separate. A generic `SKILL.md` does not identify a particular agent. Static source inspection cannot certify a live MCP server.
- The configuration score covers the three OpenClaw settings above. BoltClaw's shell, filesystem, browser and network preferences are advisory. They do not change Claude Code permissions. Gateway binding controls the listener. Runtime enforcement depends on the agent and host.
- Treat reports, local logs and backups as private. Reports can include matching source lines. The dashboard uses a local token, removes it from the URL and retains it for the tab. Keep the authenticated link private.

## Use your own files

`npm run dev` builds the workspaces and starts the React dashboard and Express API together on `127.0.0.1:3000`. Restart after editing the source. The dashboard reads settings on load. Only saving or restoring changes the configuration.

| Environment variable | Default |
|---|---|
| `BOLTCLAW_SCAN_ROOT` | `~/.claude/skills` for dashboard path scans |
| `CLAUDE_SKILLS_DIR` | `~/.claude/skills` for the installed skills list |
| `OPENCLAW_CONFIG_PATH` | `~/.openclaw/openclaw.json`. Point it at an `openclaw.json` file. The sidecar and backups live beside it. |
| `BOLTCLAW_STATE_DIR` | `~/.openclaw` for the token and local activity log |
| `BOLTCLAW_API_TOKEN` | Generated locally. If supplied, append `?token=` and the URL-encoded value to the dashboard URL yourself. |

Only standard JSON objects are supported for editing. Preserve any JSON5 or legacy configuration separately. Stop active work before changing configuration and check the agent after applying it. A successful save confirms what was written to disk.

## Other ways to run

- **Docker**. Run `npm run docker:up` and find the private URL with `docker logs boltclaw-dashboard`. The dashboard and OpenClaw share a named demo volume. Ollama stays on the private Compose network. No model is required for scans. Run `npm run docker:down` to stop the stack. Named volumes persist.
- **MCP client**. The [stdio server](packages/mcp-server/README.md) exposes the scanner and configuration tools directly. The npm badge tracks that package. The dashboard is built from this repo.

## Verify a change

```sh
npm run build
npm run test:unit
npm test
```

The browser tests start a disposable dashboard on port 34721. Windows uses Edge. Elsewhere install Chromium first with `npx playwright install chromium`. CI runs both suites on Linux.

[Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [MIT licence](LICENSE)
