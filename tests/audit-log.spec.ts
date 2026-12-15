import { test, expect } from "@playwright/test";
import { APP_URL } from "./helpers.js";

test.describe("Audit Log", () => {
  test("shows the audit log page", async ({ page }) => {
    await page.goto(APP_URL);
    await page.click("nav >> text=Activity");
    await expect(page.locator("h1:has-text('Activity')")).toBeVisible();
  });

  test("shows filter buttons", async ({ page }) => {
    await page.goto(APP_URL);
    await page.click("nav >> text=Activity");
    await expect(page.locator("button:has-text('All')")).toBeVisible();
    await expect(page.locator("button:has-text('Info')")).toBeVisible();
    await expect(page.locator("button:has-text('Warning')")).toBeVisible();
    await expect(page.locator("button:has-text('Danger')")).toBeVisible();
  });

  test("audit API returns events array", async ({ request }) => {
    const res = await request.get("/api/audit");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(Array.isArray(body.events)).toBe(true);
  });

  test("actions generate audit events", async ({ request }) => {
    // Clear the log first
    await request.delete("/api/audit");

    // A scan generates a log entry.
    await request.post("/api/scan/sample", { data: { sample: "clean" } });

    // Check the audit log
    const res = await request.get("/api/audit");
    const body = await res.json();
    expect(body.events.length).toBeGreaterThan(0);

    const event = body.events[0];
    expect(event.action).toBe("scan");
    expect(event.severity).toBe("info");
    expect(event.timestamp).toBeDefined();
  });

  test("clear log empties events", async ({ request }) => {
    // Ensure there's at least one event
    await request.post("/api/scan/sample", { data: { sample: "clean" } });

    // Clear
    const delRes = await request.delete("/api/audit");
    expect(delRes.ok()).toBeTruthy();

    // Verify empty
    const res = await request.get("/api/audit");
    const body = await res.json();
    expect(body.events).toHaveLength(0);
  });
});
