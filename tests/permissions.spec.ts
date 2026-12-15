import { test, expect } from "@playwright/test";
import { APP_URL } from "./helpers.js";

test.describe("Permission Dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator("nav").getByText("OpenClaw settings").click();
  });

  test("separates settings on disk from advisory preferences", async ({
    page,
  }) => {
    await expect(
      page.getByRole("heading", { name: "Advisory preferences" }),
    ).toBeVisible();
    await expect(page.getByLabel("Default sandbox")).toHaveValue("non-main");
    await expect(page.getByLabel("Gateway binding")).toHaveValue("loopback");
    await expect(page.locator(".pref")).toHaveCount(4);
  });

  test("config API returns config and score", async ({ request }) => {
    const res = await request.get("/api/config");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.config).toBeDefined();
    expect(body.config.openclaw).toBeDefined();
    expect(body.config.boltclaw).toBeDefined();
    expect(body.score).toBeDefined();
    expect(body.score.score).toBeGreaterThanOrEqual(0);
    expect(body.score.score).toBeLessThanOrEqual(100);
    expect(body.score.grade).toMatch(/^[A-F]$/);
  });

  test("config write round-trip preserves valid schema", async ({
    request,
  }) => {
    // Read current config
    const readRes = await request.get("/api/config");
    const { config } = await readRes.json();

    // Write it back unchanged
    const writeRes = await request.post("/api/config", { data: config });
    expect(writeRes.ok()).toBeTruthy();
    const writeBody = await writeRes.json();
    expect(writeBody.success).toBe(true);
    expect(writeBody.score).toBeDefined();

    // Read again — should match
    const readRes2 = await request.get("/api/config");
    const { config: config2 } = await readRes2.json();
    expect(config2.openclaw.agents).toEqual(config.openclaw.agents);
    expect(config2.openclaw.gateway.auth).toBeUndefined();
    expect(config2.openclaw.gateway.bind).toBe(config.openclaw.gateway.bind);
    expect(config2.boltclaw.security).toEqual(config.boltclaw.security);
  });
});
