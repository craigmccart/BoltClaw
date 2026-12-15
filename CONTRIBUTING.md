# Contributing to BoltClaw

Thanks for taking a look. BoltClaw is a small, focused security tool and
contributions are welcome - especially new scanner patterns and honest
false-positive reports.

## Before you start

- **Security issues do not go in the issue tracker as bug reports.** See
  [SECURITY.md](SECURITY.md) for how to report them.
- For anything larger than a bug fix, open an issue first so we can agree
  the shape before you write code.

## Setup

```bash
git clone https://github.com/craigmccart/BoltClaw
cd BoltClaw
npm ci
npm run build
npm run test:unit
```

Node 22 or newer is required. Docker is optional. The browser tests start their own demo. Use Edge on Windows or install Chromium with `npx playwright install chromium`.

## The gates

These must pass before a PR can merge. CI runs all three on every pull
request.

```bash
npm run build        # builds all four packages
npm run test:unit    # unit tests, no containers needed
npm test             # Playwright end-to-end tests, uses a temporary configuration
```

## Release the MCP server

Update the root and workspace versions, the lockfile, the server version in
`packages/mcp-server/src/index.ts` and the changelog together. Merge into
`main`, then push a stable tag such as `v1.2.1` at the merged commit.

The [Release workflow](.github/workflows/release.yml) reruns CI and checks
that the tag matches the package. It attaches the tested MCP server tarball
to a GitHub release and publishes the same file to npm with provenance.
The dashboard and private workspace root stay out of the npm package.
A push to `main` alone does not publish.

To test access, run **Release** manually on `main`. This always uses
`npm publish --dry-run` and checks that npm accepted the GitHub identity.
No tag, release or package version is created.

The npm trusted publisher for `boltclaw` must match `craigmccart/BoltClaw`,
`release.yml` and the GitHub environment `npm`, with direct publishing
enabled. The environment allows `main` and tags matching `v*.*.*`.
Only the npm job can request an OIDC token. No npm secret is required.

## Adding a scanner pattern

This is the most useful contribution.

1. **Add the pattern** in `packages/skill-scanner/`. Each pattern belongs to
   one of the six categories: exfiltration, injection, obfuscation,
   permissions, filesystem, execution.
2. **Add a unit test** in `packages/skill-scanner/src/analyzer.test.ts`
   showing the pattern fires on the thing it should catch.
3. **Check the benign case.** A pattern that fires on normal skill or MCP
   server code is worse than no pattern. Add a test proving it stays quiet
   on legitimate code that looks similar.
4. **Write the "Why this matters" text.** Every finding needs a
   plain-English explanation aimed at someone who is not a security expert.

## Design constraints

These come from the project's security principles and are not up for
negotiation in a PR:

- BoltClaw must never need more permissions than the agent it is securing.
- All config changes must be reversible. Writes go through the config
  engine, which backs up first.
- Defaults are the most restrictive setting. Users opt in to more access.
- Every security toggle needs a plain-English explanation, a risk level,
  and a note on what breaks if it is disabled.
- No cloud dependencies for core functionality.

## Pull requests

Small PRs get reviewed quickly. Large PRs that touch several unrelated
things will be sent back for splitting. Add a line to
[CHANGELOG.md](CHANGELOG.md) for anything a user would notice.

By contributing you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
