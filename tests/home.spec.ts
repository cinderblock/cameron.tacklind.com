import { test, expect } from "@playwright/test";

test.describe("Home Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("has correct title", async ({ page }) => {
    await expect(page).toHaveTitle("Cameron Tacklind - Full-Stack Roboticist");
  });

  test("displays name heading", async ({ page }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Cameron Tacklind");
  });

  test("displays tagline", async ({ page }) => {
    await expect(page.locator(".tagline")).toHaveText("Full-Stack Roboticist");
  });

  test("has social links with correct attributes", async ({ page }) => {
    const githubLink = page.getByLabel("GitHub Profile");
    await expect(githubLink).toBeVisible();
    await expect(githubLink).toHaveAttribute("target", "_blank");
    await expect(githubLink).toHaveAttribute("rel", "noopener noreferrer");

    const linkedinLink = page.getByLabel("LinkedIn Profile");
    await expect(linkedinLink).toBeVisible();
    await expect(linkedinLink).toHaveAttribute("target", "_blank");
  });

  test("has proper meta description", async ({ page }) => {
    const metaDescription = page.locator('meta[name="description"]');
    await expect(metaDescription).toHaveAttribute(
      "content",
      "Full-Stack Roboticist in the San Francisco Bay Area. From BLDC to LLMs, from robots to reason."
    );
  });

  test("has Open Graph tags", async ({ page }) => {
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Cameron Tacklind - Full-Stack Roboticist"
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website"
    );
  });
});

// Far from the build's language and time zone, on both sides of UTC.
for (const [locale, timezoneId] of [["de-DE", "Pacific/Auckland"], ["en-US", "Pacific/Honolulu"]]) {
  test.describe(`Visitor in ${timezoneId}`, () => {
    test.use({ locale, timezoneId });

    test("starts without rebuilding the page", async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/", { waitUntil: "networkidle" });
      // The simulation only loads once the page has started.
      await page.locator("#roboticist").scrollIntoViewIfNeeded();
      await expect(page.locator("#roboticist canvas")).toBeVisible({ timeout: 20_000 });
      expect(errors.filter((e) => e.includes("Hydration failed"))).toEqual([]);
    });
  });
}

test.describe("Email address", () => {
  test("opens an email, and copies", async ({ page, context, browserName }) => {
    if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: "cameron@tacklind.com" })).toHaveAttribute(
      "href",
      "mailto:cameron@tacklind.com"
    );
    await page.getByRole("button", { name: "Copy email address" }).click();
    await expect(page.locator(".email-status")).toHaveText("Copied");
    if (browserName === "chromium")
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("cameron@tacklind.com");
  });

  test("selects the address when the browser refuses to copy", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Copy email address" }).click();
    await expect(page.locator(".email-status")).toHaveText("Selected, ready to copy");
    expect(await page.evaluate(() => String(getSelection()))).toBe("cameron@tacklind.com");
  });
});

test.describe("Phone", () => {
  test.use({ viewport: { width: 393, height: 659 } });

  test("scrolls through a section taller than the screen", async ({ page }) => {
    await page.goto("/");
    const top = () => page.locator("#roboticist").evaluate((s) => Math.round(s.getBoundingClientRect().top));
    // Scrolling before the page has started can be undone, so repeat until it holds.
    await expect(async () => {
      await page.locator("#roboticist").evaluate((s) => s.scrollIntoView({ behavior: "instant" }));
      expect(Math.abs(await top())).toBeLessThanOrEqual(1);
    }).toPass();
    await page.mouse.move(200, 600);
    await page.mouse.wheel(0, 80);
    await expect.poll(top).toBeLessThan(0);
    await page.waitForTimeout(1000);
    expect(await top()).toBeGreaterThanOrEqual(-100);
  });
});

test.describe("Blower simulation", () => {
  test("loads only once on screen", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(new URL(r.url()).pathname));
    await page.goto("/", { waitUntil: "networkidle" });
    expect(requests.filter((r) => r.startsWith("/blower/"))).toEqual([]);
    await page.locator("#roboticist").scrollIntoViewIfNeeded();
    await expect(page.locator("#roboticist canvas")).toBeVisible({ timeout: 20_000 });
    expect(requests).not.toContain("/blower/field.bin.gz");
  });

  test("plays, pauses, and cuts", async ({ page }) => {
    await page.goto("/");
    const sim = page.locator("#roboticist");
    await sim.scrollIntoViewIfNeeded();
    await sim.getByRole("button", { name: "Pause simulation" }).click({ timeout: 20_000 });
    await expect(sim.getByRole("button", { name: "Play simulation" })).toBeVisible();

    await sim.getByRole("radio", { name: "Front" }).click();
    await expect(sim.getByText("Air speed, m/s")).toBeVisible({ timeout: 20_000 });
    const position = sim.getByRole("slider", { name: "Cut position" });
    const before = await position.inputValue();
    await position.press("ArrowRight");
    expect(Number(await position.inputValue())).toBeGreaterThan(Number(before));
    await sim.getByRole("radio", { name: "Pressure" }).click();
    await expect(sim.getByText("Pressure, kPa")).toBeVisible();
  });

  test("stops turning when the drag ends", async ({ page }) => {
    await page.goto("/");
    const sim = page.locator("#roboticist");
    await sim.scrollIntoViewIfNeeded();
    await sim.getByRole("button", { name: "Pause simulation" }).click({ timeout: 20_000 });
    const canvas = sim.locator("canvas");
    const box = (await canvas.boundingBox())!;
    // Only the middle: the page's moving background shows around the edges.
    const clip = {
      x: box.x + box.width / 4,
      y: box.y + box.height / 4,
      width: box.width / 2,
      height: box.height / 2,
    };
    const before = await page.screenshot({ clip });
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.4, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, y, { steps: 5 });
    await page.mouse.up();
    // Two frames, so the last move is drawn.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const released = await page.screenshot({ clip });
    expect(released.equals(before)).toBe(false);
    await page.waitForTimeout(500);
    expect((await page.screenshot({ clip })).equals(released)).toBe(true);
  });

  test("starts paused with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const sim = page.locator("#roboticist");
    await sim.scrollIntoViewIfNeeded();
    await expect(sim.getByRole("button", { name: "Play simulation" })).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("Accessibility", () => {
  test("social links navigation has proper aria-label", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Social links" });
    await expect(nav).toBeVisible();
  });
});
