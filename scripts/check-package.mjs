import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const packages = readJson(process.argv[2]);
const { version } = readJson("package.json");
const manifest = readJson("packages/mcp-server/package.json");

assert.equal(packages.length, 1);
const [pkg] = packages;
assert.equal(pkg.name, "boltclaw");
assert.equal(pkg.version, version);
assert.equal(pkg.filename, `boltclaw-${version}.tgz`);
assert.equal(manifest.repository.url, "https://github.com/craigmccart/BoltClaw");
assert.equal(manifest.bin.boltclaw, "dist/index.js");
assert.deepEqual(pkg.files.map(({ path }) => path).sort(), [
  "README.md",
  "dist/index.js",
  "package.json",
]);

if (process.env.GITHUB_REF_TYPE === "tag") {
  assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "Expected a stable release");
  assert.equal(process.env.GITHUB_REF_NAME, `v${version}`, "Tag must match the package version");
}
console.log(`Verified ${pkg.filename} (${pkg.integrity})`);
