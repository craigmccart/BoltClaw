import { test, expect } from "@playwright/test";
import { APP_URL } from "./helpers.js";

test.describe("Scanner", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator("nav").getByText("Scanner").click();
  });

  test("shows scanner input and scan button", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Scanner" })).toBeVisible();
    await expect(page.locator("input[type='text']")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Scan", exact: true }),
    ).toBeVisible();
  });

  test("shows error for non-existent path", async ({ page }) => {
    // Must be inside the allowed scan folder, otherwise the path is rejected
    // before existence is checked. docker-compose sets BOLTCLAW_SCAN_ROOT to
    // /test-skills; set it here too if your server uses a different root.
    const scanRoot = process.env.BOLTCLAW_SCAN_ROOT ?? "/test-skills";
    await page
      .locator("input[type='text']")
      .fill(`${scanRoot}/boltclaw-e2e-does-not-exist`);
    await page.getByRole("button", { name: "Scan", exact: true }).click();
    // Wait for the error banner to appear
    await expect(page.locator("text=Path does not exist")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("scan API rejects path traversal", async ({ request }) => {
    const res = await request.post("/api/scan", {
      data: { path: "/tmp/../etc/passwd" },
    });
    expect(res.ok()).toBeFalsy();
  });

  test("scan API rejects shell injection characters", async ({ request }) => {
    const res = await request.post("/api/scan", {
      data: { path: "/tmp/skills; rm -rf /" },
    });
    expect(res.ok()).toBeFalsy();
  });

  test("sample results show evidence, then replace it on a clean scan", async ({
    page,
  }) => {
    await page.getByText("Run sample scan").click();
    await expect(page.getByText("3 findings to review")).toBeVisible();
    await expect(page.locator("details[open]")).toContainText(
      "Dynamic code execution",
    );
    await page.getByText("Clean sample").click();
    await expect(page.getByText(/No threats matched/)).toBeVisible();
    await expect(page.locator("details")).toHaveCount(0);
  });
  test("upload and installed sample review", async ({ page }) => {
    await page.locator("input[type=file]").setInputFiles({
      name: "sample.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("Meeting notes"),
    });
    await expect(page.getByText("sample.md", { exact: true })).toBeVisible();
    await page.getByText("Scan all samples").click();
    await expect(page.getByText(/skills reviewed/)).toBeVisible();
  });
  test("uploads are bounded and unsupported files report empty coverage", async ({
    request,
  }) => {
    const upload = (name: string, buffer: Buffer) =>
      request.post("/api/scan/upload", {
        multipart: {
          file: { name, mimeType: "application/octet-stream", buffer },
        },
      });
    const large = await upload("large.md", Buffer.alloc(2097153));
    expect(large.status()).toBe(413);
    const unsupported = await upload("archive.zip", Buffer.from("example"));
    expect(await unsupported.json()).toMatchObject({
      status: "empty",
      skippedFiles: 1,
      scannedFiles: 0,
    });
    const text = await upload("SKILL.md", Buffer.from('Example: eval("2+2")'));
    const report = await text.json();
    expect(report.status).toBe("complete");
    expect(report.matches[0]).toMatchObject({ file: "SKILL.md", line: 1 });
  });
  test("GitHub links reach repository validation without external network calls", async ({
    request,
  }) => {
    const response = await request.post("/api/scan", {
      data: { path: "https://github.com/invalid" },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).error).toMatch(/github/i);
  });
});
