import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

// Browser tests change settings and clear activity. Always own the server and
// use a fresh demo workspace, even if a real dashboard is running on port 3000.
const baseURL = "http://127.0.0.1:34721";
const token = process.env.BOLTCLAW_TEST_TOKEN ?? randomUUID();
process.env.BOLTCLAW_TEST_TOKEN = token;
process.env.BOLTCLAW_SCAN_ROOT = resolve("test-skills");

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 30000,
  webServer: {
    command: "node scripts/demo.mjs",
    env: { PORT: "34721", BOLTCLAW_API_TOKEN: token },
    url: baseURL + "/api/health",
    reuseExistingServer: false,
  },
  use: {
    baseURL,
    browserName: "chromium",
    channel: process.env.BOLTCLAW_BROWSER ?? (process.platform === "win32" ? "msedge" : undefined),
    extraHTTPHeaders: { "x-boltclaw-token": token },
    screenshot: "only-on-failure",
  },
});
