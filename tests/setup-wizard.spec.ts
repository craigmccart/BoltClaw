import { test, expect } from "@playwright/test";
import { APP_URL } from "./helpers";

test("guided setup previews settings and restores the previous snapshot", async ({
  page,
  request,
}) => {
  await page.goto(APP_URL);
  await page.getByRole("button", { name: "OpenClaw settings" }).click();
  const initial = await (await request.get("/api/config")).json();
  expect(initial.demo).toBe(true);
  await expect(page.locator(".preset")).toHaveCount(4);
  await page.getByRole("button", { name: /^Lockdown/ }).click();
  await expect(page.getByText("Proposed changes")).toBeVisible();
  expect((await (await request.get("/api/config")).json()).config).toEqual(
    initial.config,
  );
  await page.getByText("Save changes").click();
  await expect(page.getByLabel("Default sandbox")).toHaveValue("all");
  const backup = page.getByLabel("Backup", { exact: true });
  await expect(backup.locator("option").nth(1)).toBeAttached();
  await backup.selectOption({ index: 1 });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Restore backup" }).click();
  await expect(page.getByLabel("Default sandbox")).toHaveValue("non-main");
  expect((await (await request.get("/api/config")).json()).config).toEqual(
    initial.config,
  );
});

test("profile presets are available through the API", async ({ request }) => {
  const { profiles } = await (await request.get("/api/profiles")).json();
  expect(profiles.map((p: { id: string }) => p.id)).toEqual([
    "lockdown",
    "balanced",
    "developer",
    "migrate",
  ]);
});
