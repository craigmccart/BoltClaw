import { mkdtemp, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "boltclaw-demo-"));
const config = join(dir, "openclaw.json");
await copyFile(resolve("docker/openclaw-defaults/openclaw.json"), config);
Object.assign(process.env, {
  HOST: "127.0.0.1",
  BOLTCLAW_DEMO: "1",
  BOLTCLAW_STATE_DIR: dir,
  OPENCLAW_CONFIG_PATH: config,
  CLAUDE_SKILLS_DIR: resolve("test-skills"),
  BOLTCLAW_SCAN_ROOT: resolve("test-skills"),
  BOLTCLAW_SAMPLE_DIR: resolve("test-skills"),
});
const { start } = await import("../packages/dashboard/dist/server/server.js");
start();
