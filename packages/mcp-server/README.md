# BoltClaw MCP server

Review local skill source and inspect OpenClaw configuration from an MCP client. This package contains the stdio server. For the dashboard and interactive demo, use the [repository](https://github.com/craigmccart/BoltClaw).

## Run a reviewed build

With Node.js 22 or newer, run `npm ci` and `npm run build` in the repository root. Set your client's stdio command to `node` and pass the absolute path to `packages/mcp-server/dist/index.js` as its argument.

## Tools

| Tool | Purpose |
|---|---|
| `scan_skill` | Read a local file or directory. Report pattern matches, line numbers and scan coverage. |
| `scan_installed_skills` | Check installed Claude Code skill directories or a supplied folder. |
| `get_security_config` | Review OpenClaw settings on disk and separate BoltClaw preferences. |
| `set_security_config` | Update the OpenClaw default sandbox mode or gateway binding and record advisory preferences. |
| `apply_security_profile` | Apply a preset to managed fields and keep unrelated settings. |
| `list_backups`, `restore_backup` | List and restore previous configurations. |

Configuration tools default to `~/.openclaw`. Supply `configDir` to test with a separate directory. BoltClaw preferences do not enforce shell, filesystem, network or browser permissions. A scan reads text without running the skill. No matches does not guarantee safety.

This server runs with the permissions of its local process. Only connect trusted clients. Review tool requests before permitting file access or configuration changes. Matching source lines and paths are returned to the client and may reach its model provider.
