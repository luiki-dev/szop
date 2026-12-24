// What is tested: the frame around every page: the menu, the color scheme,
// focus and toasts.
//
// Cases:
// - the shell shows the menu, the Server dialog and the pages
// - APR-1.4: the color scheme survives a reload and is set before the app runs
// - APR-1.4: an open tab follows the color scheme chosen in another one
// - ACC-7.3: a control under the guest's panel scrolls clear of it when focused
// - ACC-7.3: in a low window the guest's panel stays in it and scrolls inside
// - APP-1.7: the content is at most 720 px wide on a wide screen
// - NFR-2.3: every button and every link in the menu is at least 48 px high
// - every box in the menu is 12 px from the edge and every text and icon 24 px
// - NFR-2.4: everything focused with the keyboard shows a focus ring
// - NFR-2.8: the focus ring is drawn in the ring color, on links as on buttons
// - NFR-2.6: focus stays inside the open menu drawer
// - NFR-2.7: the drawer slides in 200 ms, and not at all with reduced motion
// - APP-1.1: the drawer opens from the left, and a tap on the dimmed page
//   closes it
// - APP-1.10: a page opened from the menu starts at the top; Back returns to
//   where it was scrolled
// - APP-3.1: a toast is centered on the content column, on a phone and a
//   desktop (#465)
// - a page that has just loaded keeps what is typed into it at once, and
//   starts no fade of its own
// - a change of screen fades the whole screen in place, not the page's blocks
// - under reduced motion, which every other test runs with, a change of screen
//   starts no view transition, so a click and typing right after it are kept

import { expectAccessible } from "../support/accessibility.ts";
import { contrastRatio, readRoleColors } from "../support/contrast.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";

// The shell around every page (PH-14b). The menu's status replaces the
// walking skeleton's health page as the one proof that the SPA, the API and
// PostgreSQL talk to each other (OP-087).
test("the shell shows the menu, the Server dialog and the pages", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Lists" }),
  ).toBeVisible();

  const menu = await openMenu(page, isMobile);
  await menu.getByRole("button", { name: "Server: ok" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Server" });
  // The Database row says "up": its term and its value are the second pair.
  await expect(
    dialog
      .getByText("Database", { exact: true })
      .locator("xpath=following-sibling::dd[1]"),
  ).toHaveText("up");
  await dialog.getByRole("button", { name: "OK" }).click();
  await expectAccessible(page);

  await menu.getByRole("link", { name: "Design system" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design system" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

// The user's color scheme (APR-1): kept on the device, and applied by
// public/color-scheme.js before the app's bundle runs, so the page never
// flashes in the wrong scheme.
test("APR-1.4: the color scheme survives a reload and is set before the app runs", async ({
  page,
  isMobile,
}) => {
  const html = page.locator("html");
  await page.goto("/");

  const openSettings = async () => {
    const menu = await openMenu(page, isMobile);
    await menu.getByRole("link", { name: "Settings" }).click();
  };
  await openSettings();
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(html).toHaveClass(/\bdark\b/);
  const [background] = Object.values(
    await readRoleColors(page, ["background"]),
  );
  expect(
    contrastRatio(background ?? [255, 255, 255], [255, 255, 255]),
  ).toBeGreaterThan(10);

  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);

  // With the app's bundle blocked, only the script can have set the class.
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
  await page.unroute("**/assets/*.js");

  await page.reload();
  await page.getByRole("radio", { name: "System" }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html).toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html).not.toHaveClass(/\bdark\b/);
});

test("APR-1.4: an open tab follows the color scheme chosen in another one", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/settings");

  await other.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await other.getByRole("radio", { name: "System" }).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});

test("ACC-7.3: a control under the guest's panel scrolls clear of it when focused", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the panel floats over the page on a desktop only");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/settings");
  const panel = page.getByRole("region", {
    name: "You're using Szop as a guest",
  });
  const control = page
    .getByRole("main")
    .getByRole("link", { name: "Create account" });
  const overlap = async () => {
    const a = await control.boundingBox();
    const b = await panel.boundingBox();
    if (!a || !b) throw new Error("not drawn");
    return (
      a.x < b.x + b.width &&
      b.x < a.x + a.width &&
      a.y < b.y + b.height &&
      b.y < a.y + a.height
    );
  };
  // Under the panel before it has the focus, or the case proves nothing.
  await expect(panel).toBeVisible();
  await expect(control).toBeVisible();
  expect(await overlap()).toBe(true);

  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(control).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await expect.poll(overlap).toBe(false);
});

test("ACC-7.3: in a low window the guest's panel stays in it and scrolls inside", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the panel floats over the page on a desktop only");
  await page.setViewportSize({ width: 1280, height: 300 });
  await page.goto("/");
  const panel = page.getByRole("region", {
    name: "You're using Szop as a guest",
  });
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())?.y).toBeGreaterThanOrEqual(0);

  // The last of the panel, below its fold until the keyboard gets there.
  const create = panel.getByRole("link", { name: "Create account" });
  await expect(create).not.toBeInViewport();
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(create).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await expect(create).toBeInViewport({ ratio: 1 });
});

// Criteria built in PH-14a and PH-14b without a test of their own, covered by
// PH-40 (ADR 0051, decision 18).
const phone = { width: 390, height: 844 };

test("APP-1.7: the content is at most 720 px wide on a wide screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto("/");
  // The shell draws after the load event and replaces its loading frame, so
  // `main` can vanish for a moment: measure until there is a box.
  await expect(async () => {
    const box = await page.getByRole("main").boundingBox();
    expect(box?.width).toBeLessThanOrEqual(720);
  }).toPass();
});

test("NFR-2.3: every button and every link in the menu is at least 48 px high", async ({
  page,
}) => {
  const expectTall = async (selector: string, where: string) => {
    for (const target of await page.locator(selector).all()) {
      if (!(await target.isVisible())) continue;
      const box = await target.boundingBox();
      expect(
        box?.height,
        `${where}: ${(await target.textContent()) ?? ""}`,
      ).toBeGreaterThanOrEqual(48);
    }
  };
  for (const path of ["/", "/design", "/settings"]) {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectTall("main button, nav a, nav button, nav label", path);

    await page.setViewportSize(phone);
    await expectTall("header button, main button", `${path} on a phone`);
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectTall(
      "[role=dialog] a, [role=dialog] button, [role=dialog] label",
      `${path}, the drawer`,
    );
  }
});

test("every box in the menu is 12 px from the edge and every text and icon 24 px", async ({
  page,
}) => {
  const check = async (where: string) => {
    const nav = page.getByRole("navigation", { name: "Menu" });
    const edge = (await nav.boundingBox())?.x ?? 0;
    const boxes = [
      nav.getByRole("link", { name: "Lists", exact: true }),
      nav.getByText("Keep your lists on every device.").locator(".."),
      nav.getByRole("link", { name: "Settings" }),
    ];
    const texts = [
      nav.locator("img"),
      nav.getByRole("link", { name: "Lists", exact: true }).locator("svg"),
      nav.getByText("Setup"),
      nav.getByText("Keep your lists on every device."),
      nav.getByRole("link", { name: "Settings" }).locator("svg"),
    ];
    for (const [index, box] of boxes.entries()) {
      const x = (await box.boundingBox())?.x ?? NaN;
      expect(x - edge, `${where}: box ${String(index)}`).toBeCloseTo(12, 0);
    }
    for (const [index, text] of texts.entries()) {
      // The content's own box: a label's padding is not its text.
      const x = await text.first().evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return (
          element.matches("svg, img") ? element : range
        ).getBoundingClientRect().x;
      });
      expect(x - edge, `${where}: text ${String(index)}`).toBeCloseTo(24, 0);
    }
  };
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await check("the sidebar");
  await page.setViewportSize(phone);
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForFunction(() =>
    document.getAnimations().every(({ playState }) => playState !== "running"),
  );
  await check("the drawer");
});

test("NFR-2.4: everything focused with the keyboard shows a focus ring", async ({
  page,
}) => {
  await page.goto("/design");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (let stop = 0; stop < 12; stop++) {
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      // The Checkbox draws its ring on its row (the label), not the input.
      const drawn = (target: Element) => {
        const style = getComputedStyle(target);
        return (
          (style.outlineStyle !== "none" && style.outlineWidth !== "0px") ||
          style.boxShadow !== "none"
        );
      };
      const label = element.closest("label");
      return {
        name: element.textContent.trim() || element.tagName,
        visible: drawn(element) || (label !== null && drawn(label)),
      };
    });
    if (ring) expect(ring.visible, ring.name).toBe(true);
  }
});

test("NFR-2.8: the focus ring is drawn in the ring color, on links as on buttons", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/catalog");
  await expect(page.getByRole("button", { name: "Expand all" })).toBeVisible();

  // The ring is a box-shadow in the --ring color. A probe element is given
  // the color and read back, so both sides are serialized by the browser the
  // same way, whatever color space the palette is written in.
  const focusedRing = () =>
    page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--ring)";
      document.body.append(probe);
      const ring = getComputedStyle(probe).color;
      probe.remove();
      const element = document.activeElement;
      return {
        name: element?.getAttribute("aria-label") ?? element?.textContent,
        ring,
        boxShadow: element ? getComputedStyle(element).boxShadow : "none",
      };
    });

  // Tab to the "Lists" link, then to the "Expand all" button.
  for (const name of ["Lists", "Expand all"]) {
    let focused = await focusedRing();
    for (let stop = 0; stop < 20 && focused.name?.trim() !== name; stop++) {
      await page.keyboard.press("Tab");
      focused = await focusedRing();
    }
    expect(focused.name?.trim()).toBe(name);
    expect(focused.boxShadow, name).toContain(focused.ring);
  }
});

test("NFR-2.6: focus stays inside the open menu drawer", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  // Tabbing past the last element lands on Base UI's focus guard, just
  // outside the drawer, which sends focus back in on the next animation
  // frame: wait for focus to settle rather than read it at once.
  const focusInside = () =>
    drawer.evaluate((node) => node.contains(document.activeElement));
  await expect.poll(focusInside).toBe(true);
  for (let stop = 0; stop < 15; stop++) {
    await page.keyboard.press("Tab");
    await expect.poll(focusInside).toBe(true);
  }
});

test("NFR-2.7: the drawer slides in 200 ms, and not at all with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize(phone);
  for (const [reducedMotion, duration] of [
    ["no-preference", "0.2s"],
    ["reduce", "0s"],
  ] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    expect(
      await drawer.evaluate(
        (node) => getComputedStyle(node).transitionDuration,
      ),
    ).toBe(duration);
  }
});

test("APP-1.1: the drawer opens from the left, and a tap on the dimmed page closes it", async ({
  page,
}) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  // It slides in from the left edge, and stops there.
  await expect.poll(async () => (await drawer.boundingBox())?.x).toBe(0);
  expect((await drawer.boundingBox())?.width).toBeLessThan(phone.width);

  await page.mouse.click(phone.width - 20, phone.height / 2);
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
});

test("APP-1.10: a page opened from the menu starts at the top; Back returns to where it was scrolled", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const scrollY = () => page.evaluate(() => window.scrollY);
  const scrollToBottom = async () => {
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await expect.poll(scrollY).toBeGreaterThan(0);
    return scrollY();
  };
  const heading = (name: string) =>
    page.getByRole("heading", { level: 1, name });

  // Starts at the top. The catalog, with every category open, is much taller
  // than the screen. (Coming from /design, it is still loading when the
  // browser clamps the scroll, which would hide the bug.)
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Expand all" }).click();
  await scrollToBottom();
  await page.getByRole("link", { name: "Design system" }).click();
  await expect(heading("Design system")).toBeVisible();
  await expect.poll(scrollY).toBe(0);

  // Back returns. Browsers also restore the position natively on Back, so
  // this half guards the behavior, not the component. The design page is the
  // one whose height does not depend on data or on what was opened, so its
  // position can be restored.
  const scrolled = await scrollToBottom();
  await page.getByRole("link", { name: "Catalog" }).click();
  await expect(heading("Catalog")).toBeVisible();
  await page.goBack();
  await expect(heading("Design system")).toBeVisible();
  await expect.poll(scrollY).toBe(scrolled);
});

test("APP-3.1: a toast is centered on the content column, on a phone and a desktop (#465)", async ({
  page,
}) => {
  // An account's session, and a log-out that fails: the error toast, on Lists.
  await page.route("**/api/auth/get-session", (route) =>
    route.fulfill({
      json: {
        user: {
          id: "u1",
          name: "Test",
          email: "test@example.com",
          isAnonymous: false,
        },
        session: { id: "s1" },
      },
    }),
  );
  await page.route("**/api/auth/sign-out", (route) => route.abort());
  for (const size of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/");
    if (size.width < 1024) {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await page.getByRole("button", { name: "Log out" }).click();
    const toast = page.locator('[role="alertdialog"][data-type="error"]');
    await expect(toast).toBeVisible();
    // The toast slides in: poll until it is centered.
    await expect
      .poll(
        async () => {
          const box = await toast.boundingBox();
          const main = await page.locator("main").boundingBox();
          expect(box).not.toBeNull();
          expect(main).not.toBeNull();
          if (!box || !main) return Infinity;
          return Math.abs(box.x + box.width / 2 - (main.x + main.width / 2));
        },
        { message: `${String(size.width)}: centered on main` },
      )
      .toBeLessThanOrEqual(2);
  }
});

// React ignores every event while it prepares a view transition, so a fade
// that the router's own update starts on a page that just appeared (its
// scroll restoration) dropped a value typed at once (finding 202). Only a
// change of screen fades.
test("a page that has just loaded keeps what is typed into it at once, and starts no fade of its own", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const fades = { count: 0 };
    Object.assign(window, { fades });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (...args) => {
      fades.count += 1;
      return start(...args);
    };
  });
  // A load after another in the same tab: the router then has scroll
  // positions saved, which it restores in an update of its own.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lists" })).toBeVisible();
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Groceries");
  // A lost value shows only once the update that dropped it is drawn: wait
  // past the router's update and a 200 ms fade.
  await page.waitForTimeout(1000);
  await expect(name).toHaveValue("Groceries");
  const fades = await page.evaluate(
    () => (window as unknown as { fades: { count: number } }).fades.count,
  );
  expect(fades).toBe(0);
});

// A page's blocks animated one by one slide between their places, and are
// drawn above the closing menu's backdrop; one picture of the screen does
// neither.
test("a change of screen fades the whole screen in place, not the page's blocks one by one", async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const animated: string[] = [];
    Object.assign(window, { animated });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (options) => {
      const transition = start(options);
      void transition.ready.then(() => {
        for (const { effect } of document.getAnimations()) {
          const pseudo = (effect as KeyframeEffect).pseudoElement;
          if (pseudo?.startsWith("::view-transition")) animated.push(pseudo);
        }
      });
      return transition;
    };
  });
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Archive" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Archive" }),
  ).toBeVisible();

  const animated = () =>
    page.evaluate(() => (window as unknown as { animated: string[] }).animated);
  await expect
    .poll(animated)
    .toEqual(expect.arrayContaining(["::view-transition-new(root)"]));
  expect((await animated()).filter((name) => !name.endsWith("(root)"))).toEqual(
    [],
  );
});

// React ignores every event while it prepares a view transition, even one
// whose animation is off: under reduced motion none may start.
test("under reduced motion a click and typing right after a change of screen are kept, with no view transition", async ({
  page,
  isMobile,
}) => {
  await page.addInitScript(() => {
    const fades = { count: 0 };
    Object.assign(window, { fades });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (...args) => {
      fades.count += 1;
      return start(...args);
    };
  });
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Design system" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Design system" }),
  ).toBeVisible();
  const again = await openMenu(page, isMobile);
  await again.getByRole("link", { name: "Lists", exact: true }).click();
  await page.getByRole("link", { name: "New list" }).click();
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Groceries");
  // A lost value shows only once the update that dropped it is drawn.
  await page.waitForTimeout(1000);
  await expect(name).toHaveValue("Groceries");
  const fades = await page.evaluate(
    () => (window as unknown as { fades: { count: number } }).fades.count,
  );
  expect(fades).toBe(0);
});
