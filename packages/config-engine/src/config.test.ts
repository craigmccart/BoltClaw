import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  readConfig,
  writeConfig,
  managedConfig,
  listBackups,
  restoreConfig,
  scoreConfig,
  PROFILES,
} from "./index.js";

test("a gateway change preserves unrelated settings and ignores network preferences", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "boltclaw-config-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const seed = {
    gateway: {
      mode: "local",
      bind: "lan",
      auth: { token: "test-only", extra: 7 },
    },
    agents: { defaults: { model: "example" } },
    custom: true,
  };
  await writeFile(join(dir, "openclaw.json"), JSON.stringify(seed));
  const view = managedConfig(await readConfig(dir));
  assert.equal(JSON.stringify(view).includes("test-only"), false);
  const invalid = structuredClone(view);
  Reflect.set(invalid.boltclaw.security, "shell", "invalid");
  await assert.rejects(writeConfig(invalid, dir));
  assert.deepEqual(await listBackups(dir), []);
  const score = scoreConfig(view);
  view.boltclaw.security.network = "allow";
  view.boltclaw.security.shell = "allow";
  assert.deepEqual(scoreConfig(view), score);
  view.openclaw.gateway!.bind = "loopback";
  await writeConfig(view, dir);
  const saved = await readConfig(dir);
  assert.deepEqual(saved.openclaw.gateway, {
    ...seed.gateway,
    bind: "loopback",
  });
  assert.equal(saved.openclaw.custom, true);
  assert.equal(saved.boltclaw.security.network, "allow");
  await writeConfig(PROFILES[0].config, dir);
  const after = await readConfig(dir);
  assert.deepEqual(after.openclaw.gateway, saved.openclaw.gateway);
  assert.deepEqual(after.openclaw.agents?.defaults, {
    model: "example",
    sandbox: { mode: "all" },
  });
  const backups = await listBackups(dir);
  assert.equal(backups.length, 2);
  await restoreConfig(backups[0], dir);
  assert.deepEqual(await readConfig(dir), saved);
  await writeFile(join(dir, "backups", backups[0]), '{"gateway":42}');
  await assert.rejects(restoreConfig(backups[0], dir));
  assert.deepEqual(await readConfig(dir), saved);
});

test("reject malformed config without rewriting it or assuming security defaults", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "boltclaw-invalid-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  assert.ok(scoreConfig(await readConfig(dir)).findings.length);
  const path = join(dir, "openclaw.json");
  for (const input of [
    "{",
    "null",
    '{"gateway":42}',
    '{"skills":{"allowBundled":true}}',
  ]) {
    await writeFile(path, input);
    await assert.rejects(writeConfig(PROFILES[0].config, dir));
    assert.equal(await readFile(path, "utf8"), input);
  }
});
