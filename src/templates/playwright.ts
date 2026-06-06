import type { Template } from "./types";

export const playwright: Template = {
  files: {
    "playwright.config.ts": `import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: "http://localhost:5173",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "bun run dev",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
  },
});`,

    "e2e/home.spec.ts": `import { test, expect } from "@playwright/test";

test("homepage renders successfully", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Welcome")).toBeVisible();
  await expect(page.getByText("Your project is ready")).toBeVisible();
});`,
  },

  dependencies: {},
  devDependencies: {
    "@playwright/test": "^1",
  },
  scripts: {
    "e2e": "playwright test",
    "e2e:ui": "playwright test --ui",
  },
};
