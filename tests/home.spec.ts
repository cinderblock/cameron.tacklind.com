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
      "Full-Stack Roboticist in the San Francisco Bay Area. From BLDC to LLMs, from robots to reason.",
    );
  });

  test("has Open Graph tags", async ({ page }) => {
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Cameron Tacklind - Full-Stack Roboticist",
    );
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute(
      "content",
      "website",
    );
  });

  test("has a canonical link and social card image", async ({ page }) => {
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://cameron.tacklind.com/",
    );
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      "https://cameron.tacklind.com/og.png",
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );
  });
});

test.describe("Not found", () => {
  test("unknown paths show the 404 page", async ({ page }) => {
    await page.goto("/no-such-page");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("404");
  });
});

// Far from the build's language and time zone, on both sides of UTC.
for (const [locale, timezoneId] of [
  ["de-DE", "Pacific/Auckland"],
  ["en-US", "Pacific/Honolulu"],
]) {
  test.describe(`Visitor in ${timezoneId}`, () => {
    test.use({ locale, timezoneId });

    test("starts without rebuilding the page", async ({ page }) => {
      const errors: string[] = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/", { waitUntil: "networkidle" });
      // The simulation only loads once the page has started.
      await page.locator("#roboticist").scrollIntoViewIfNeeded();
      await expect(page.locator("#roboticist canvas")).toBeVisible({
        timeout: 20_000,
      });
      expect(errors.filter((e) => e.includes("Hydration failed"))).toEqual([]);
    });
  });
}

test.describe("Email address", () => {
  test("opens an email, and copies", async ({ page, context, browserName }) => {
    if (browserName === "chromium")
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("link", { name: "cameron@tacklind.com" }),
    ).toHaveAttribute("href", "mailto:cameron@tacklind.com");
    await page.getByRole("button", { name: "Copy email address" }).click();
    await expect(page.locator(".email-status")).toHaveText("Copied");
    if (browserName === "chromium")
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        "cameron@tacklind.com",
      );
  });

  test("selects the address when the browser refuses to copy", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Copy email address" }).click();
    await expect(page.locator(".email-status")).toHaveText(
      "Selected, ready to copy",
    );
    expect(await page.evaluate(() => String(getSelection()))).toBe(
      "cameron@tacklind.com",
    );
  });
});

test.describe("Gate lights", () => {
  test("starts from the photo, changes pattern, ripples, and goes back", async ({
    page,
  }) => {
    // Without a graphics card, compiling the light patterns takes many seconds.
    test.slow();
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/", { waitUntil: "networkidle" });
    const art = page.locator("#artist");
    await expect(art.locator("canvas")).toHaveCount(0);
    await art.getByRole("button", { name: "Play with the lights" }).click();
    const canvas = art.locator("canvas");
    await expect(canvas).toBeVisible({ timeout: 20_000 });
    await expect(art.getByText("Loading the lights…")).toHaveCount(0, {
      timeout: 20_000,
    });

    // Only the middle: the page's moving background shows around the edges.
    const box = (await canvas.boundingBox())!;
    const clip = {
      x: box.x + 20,
      y: box.y + 20,
      width: box.width - 40,
      height: box.height - 40,
    };
    const picture = () => page.screenshot({ clip });

    // Paused, the lights hold still; tapping the ring starts them again.
    await art.getByRole("button", { name: "Pause lights" }).click();
    const still = await picture();
    expect((await picture()).equals(still)).toBe(true);
    await canvas.click({ position: { x: box.width / 2, y: box.height * 0.2 } });
    await expect(
      art.getByRole("button", { name: "Pause lights" }),
    ).toBeVisible();
    await expect.poll(async () => (await picture()).equals(still)).toBe(false);

    await art.getByRole("radio", { name: "Spiral" }).click();
    await expect(
      art.getByRole("img", { name: /running the Spiral pattern/ }),
    ).toBeVisible();
    await art.getByRole("button", { name: "Show photo" }).click();
    await expect(canvas).toHaveCount(0);
    await expect(
      art.getByRole("button", { name: "Play with the lights" }),
    ).toBeFocused();
    await expect(
      art.getByRole("img", { name: /art installation/ }),
    ).toBeVisible();
    expect(errors.filter((e) => !e.includes("@fontsource-variable"))).toEqual(
      [],
    );
  });
});

test.describe("Gate lights without WebGL2", () => {
  test("says so, and offers only the photo", async ({ page }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    await page.goto("/", { waitUntil: "networkidle" });
    const art = page.locator("#artist");
    await art.getByRole("button", { name: "Play with the lights" }).click();
    await expect(
      art.getByText("This browser can't run the lights."),
    ).toBeVisible({ timeout: 20_000 });
    await expect(art.getByRole("button")).toHaveText(["Show photo"]);
  });
});

test.describe("Phone", () => {
  test.use({ viewport: { width: 393, height: 659 } });

  test("scrolls through a section taller than the screen", async ({ page }) => {
    await page.goto("/");
    const top = () =>
      page
        .locator("#roboticist")
        .evaluate((s) => Math.round(s.getBoundingClientRect().top));
    // Scrolling before the page has started can be undone, so repeat until it holds.
    await expect(async () => {
      await page
        .locator("#roboticist")
        .evaluate((s) => s.scrollIntoView({ behavior: "instant" }));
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
  test("loads one section early", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(new URL(r.url()).pathname));
    await page.goto("/", { waitUntil: "networkidle" });
    expect(requests.filter((r) => r.startsWith("/blower/"))).toEqual([]);
    // The button never stops bouncing, so don't wait for it to hold still.
    await page
      .getByRole("button", { name: "Scroll to next section" })
      .click({ force: true });
    await expect(page.locator("#roboticist canvas")).toBeAttached({
      timeout: 20_000,
    });
    await expect(page.locator("#roboticist")).not.toBeInViewport({
      ratio: 0.1,
    });
    expect(requests).not.toContain("/blower/field.bin.gz");
  });

  test("plays, pauses, and cuts", async ({ page }) => {
    await page.goto("/");
    const sim = page.locator("#roboticist");
    await sim.scrollIntoViewIfNeeded();
    await sim
      .getByRole("button", { name: "Pause simulation" })
      .click({ timeout: 20_000 });
    await expect(
      sim.getByRole("button", { name: "Play simulation" }),
    ).toBeVisible();

    await sim.getByRole("radio", { name: "Front" }).click();
    await expect(sim.getByText("Air speed, m/s")).toBeVisible({
      timeout: 20_000,
    });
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
    await sim
      .getByRole("button", { name: "Pause simulation" })
      .click({ timeout: 20_000 });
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
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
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
    await expect(
      sim.getByRole("button", { name: "Play simulation" }),
    ).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("Motor simulation", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.locator("#roboticist").scrollIntoViewIfNeeded();
  });

  test("holds its speed under load, except in open loop", async ({ page }) => {
    const sim = page.locator("#roboticist");
    await sim.getByRole("button", { name: "Motor", exact: true }).click();
    const speed = async () =>
      Number(await sim.locator(".motor-numbers b").first().textContent());
    const current = async () =>
      Number(await sim.locator(".motor-numbers b").last().textContent());
    await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThanOrEqual(48);
    expect(await current()).toBeLessThan(1);

    await sim.getByRole("button", { name: "Load" }).click();
    await expect.poll(current, { timeout: 15_000 }).toBeGreaterThan(2);
    await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThanOrEqual(48);
    await sim.getByRole("radio", { name: "Six-step" }).click();
    await expect(sim.getByText("Switches in six steps")).toBeVisible();
    await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThanOrEqual(47);
    await sim.getByRole("radio", { name: "Open loop" }).click();
    await expect.poll(speed, { timeout: 15_000 }).toBeLessThan(10);
  });

  test("stops while held, and carries on when let go", async ({ page }) => {
    const sim = page.locator("#roboticist");
    await sim.getByRole("button", { name: "Motor", exact: true }).click();
    const speed = async () =>
      Number(await sim.locator(".motor-numbers b").first().textContent());
    await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThanOrEqual(48);
    const box = (await sim.locator(".motor-grip").boundingBox())!;
    await page.mouse.move(box.x + box.height * 0.85, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(speed, { timeout: 15_000 }).toBe(0);
    await page.mouse.up();
    await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThanOrEqual(48);
  });

  test("starts paused with reduced motion, and keeps the airflow loaded", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const sim = page.locator("#roboticist");
    await expect(sim.locator("canvas")).toBeVisible({ timeout: 20_000 });
    await sim.getByRole("button", { name: "Motor", exact: true }).click();
    await expect(sim.getByRole("button", { name: "Play motor" })).toBeVisible();
    // Paused, but shown as if running.
    await expect(sim.locator(".motor-numbers b").first()).toHaveText("50");
    await sim.getByRole("button", { name: "Airflow" }).click();
    await expect(sim.locator(".sim-view canvas")).toBeVisible();
    await expect(sim.locator(".sim-canvas canvas")).toBeHidden();
  });
});

test.describe("Balancing simulation", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await page.locator("#roboticist").scrollIntoViewIfNeeded();
    await page
      .locator("#roboticist")
      .getByRole("button", { name: "Balance", exact: true })
      .click();
  });

  for (const poles of ["1 pole", "2 poles", "3 poles"]) {
    test(`keeps ${poles} up through a push and a move`, async ({ page }) => {
      const sim = page.locator("#roboticist");
      await sim.getByRole("radio", { name: poles }).click();
      const fell: string[] = [];
      await page.exposeFunction("fell", (text: string) => fell.push(text));
      await sim.locator(".sim-canvas + .sim-status").evaluate((status) => {
        const { fell } = window as unknown as { fell(text: string): void };
        new MutationObserver(() => fell(status.textContent!)).observe(status, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      });
      await sim.getByRole("button", { name: "Push" }).click();
      await page.waitForTimeout(1500);
      await sim.getByRole("slider", { name: /Cart position/ }).press("End");
      await page.waitForTimeout(2500);
      expect(fell).toEqual([]);
    });
  }

  test("steers when its cart is dragged, and falls to repeated pushes", async ({
    page,
  }) => {
    const sim = page.locator("#roboticist");
    const box = (await sim.locator(".sim-canvas:visible").boundingBox())!;
    const position = sim.getByRole("slider", { name: /Cart position/ });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.51);
    await page.mouse.down();
    await page.mouse.move(
      box.x + box.width / 2 + box.height * 0.2,
      box.y + box.height * 0.51,
      { steps: 5 },
    );
    await page.mouse.up();
    // The stage shows 1.75 m from top to bottom.
    await expect
      .poll(async () => Math.abs(Number(await position.inputValue()) - 35))
      .toBeLessThanOrEqual(5);
    await sim.getByRole("radio", { name: "2 poles" }).click();
    await expect(async () => {
      await sim.getByRole("button", { name: "Push" }).click();
      await expect(sim.getByText("Down it goes.")).toBeVisible({
        timeout: 100,
      });
    }).toPass({ intervals: [50], timeout: 15_000 });
  });

  test("falls when yanked over, and gets back up", async ({ page }) => {
    // Without a graphics card, the simulation runs in slow motion.
    test.slow();
    const sim = page.locator("#roboticist");
    await sim.getByRole("radio", { name: "3 poles" }).click();
    // A gentle pull on the top weight it can take; a long one it can't.
    const box = (await sim.locator(".sim-canvas:visible").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.133);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.3);
    await expect(sim.getByText("Down it goes.")).toBeVisible({
      timeout: 10_000,
    });
    await page.mouse.up();
    await expect(sim.getByText("Setting it upright…")).toBeVisible({
      timeout: 40_000,
    });
    await expect(sim.getByText("Setting it upright…")).toHaveCount(0, {
      timeout: 40_000,
    });
    await expect(sim.getByText("Down it goes.")).toHaveCount(0);
  });
});

test.describe("Accessibility", () => {
  test("social links navigation has proper aria-label", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Social links" });
    await expect(nav).toBeVisible();
  });
});
