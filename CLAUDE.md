# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

BoltClaw reviews agent skills and MCP source as text. The local dashboard and stdio package share the scanner. Configuration writes target OpenClaw. Sidecar preferences are advisory. See README.md for the supported workflows and boundaries.

## Tech Stack

- **Backend:** Node.js (Express), TypeScript
- **Frontend:** React (single-page app, functional components), TypeScript, Tailwind CSS
- **Container:** Docker for isolated agent testing
- **Testing:** Playwright and node:test
- **Validation:** Zod for API request schemas
- **Monorepo:** npm workspaces

## Monorepo Structure

```
boltclaw/
├── docker/               # Hardened agent container + docker-compose
│   ├── docker-compose.yml
│   ├── Dockerfile.dashboard
│   └── openclaw-defaults/ # Seed config (to be retargeted in Phase 2)
├── packages/
│   ├── config-engine/    # Parse, validate, backup, and write agent config + boltclaw.json
│   ├── skill-scanner/    # Static checks, coverage and pattern scoring
│   ├── dashboard/        # React frontend + Express API server
│   └── mcp-server/       # MCP server exposing BoltClaw tools to Claude
├── tests/                # Playwright end-to-end tests (5 suites)
├── playwright.config.ts
└── package.json          # Monorepo root with npm workspaces
```

## Common Commands

```bash
npm run docker:up        # Start containers (agent + Ollama + Dashboard)
npm run docker:down      # Stop all containers
npm run dev              # Build and serve the dashboard on port 3000
npm run build            # Build all packages
npm run test:unit        # Run unit tests (no containers needed)
npm test                 # Run Playwright E2E tests (starts a temporary server)
npm run test:ui          # Run Playwright with interactive UI
```

## Security Principles

These are non-negotiable design constraints:

- BoltClaw must never require more permissions than the agent it is securing
- All config changes must be reversible (automatic backups)
- Default to the most restrictive settings; users opt in to more access
- Scan all skills and MCP servers before they touch the agent runtime
- Every security toggle needs a plain-English explanation of what it does, its risk level, and what breaks if disabled

## Docker Container Setup

The dashboard and OpenClaw share a named demo volume. Ollama is internal to Compose. See the README for running and stopping the stack.
