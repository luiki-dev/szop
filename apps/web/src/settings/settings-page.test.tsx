// What is tested: the Settings page at /settings.
//
// Cases:
// - SettingsPage:
//   - APR-1.1, APR-2.1, ACC-5.5: "This device" offers a guest and an account
//     the color scheme and Handedness, each saved at once
//   - KEY-3.3: "This device" turns the keyboard shortcuts off, on at first
//   - ACC-5.2, ACC-5.3: a chosen currency shows at once and is sent
//   - LST-8.3: after a choice, offers to change the lists with another
//     currency and says how many it changed, a list shared with me not
//     counted; no offer before a choice, when no list differs, or after Not
//     now; a refused change says so and keeps the offer
//   - ACC-5.3: a failed save puts the old currency back and says so
//   - two quick choices end with the later one
//   - a failed save leaves a later choice on the screen
//   - NET-1.5: two quick choices that both fail end at the currency before them
//   - ACC-5.2: a visitor's first choice makes them a guest
//   - says so when the catalog cannot be loaded, and offers to try again

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { storageKey, storeColorScheme } from "../shell/color-scheme.ts";
import { handednessKey, storeHandedness } from "../shell/handedness.ts";
import { smallCatalog } from "../test/catalog.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { threeLists } from "../test/lists.ts";

afterEach(() => {
  storeColorScheme("system");
  storeHandedness("right");
  document.documentElement.classList.remove("dark");
});

// The server's currency, and what was sent to it. `answer` replaces the save's.
function serveCurrency(
  answer?: (currency: string) => Promise<Response | undefined>,
) {
  let saved = "EUR";
  const sent: unknown[] = [];
  server.use(
    http.get("/api/catalog", () =>
      HttpResponse.json({ ...smallCatalog, currency: saved }),
    ),
    http.patch("/api/workspace", async ({ request }) => {
      const body = (await request.json()) as { currency: string };
      sent.push(body);
      const refused = await answer?.(body.currency);
      if (refused) return refused;
      saved = body.currency;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { sent, saved: () => saved };
}

const select = () => screen.findByRole("combobox", { name: "Currency" });

function gate() {
  let open: () => void = () => undefined;
  const passed = new Promise<void>((resolve) => {
    open = () => {
      resolve();
    };
  });
  return { open, passed };
}

describe("SettingsPage", () => {
  it("KEY-3.3: the switch turns the letters off on this device; they are on at first", async () => {
    const router = await renderApp("/settings");
    const shortcuts = await screen.findByRole("checkbox", {
      name: "Keyboard shortcuts",
    });
    expect(shortcuts).toBeChecked();

    await userEvent.click(shortcuts);
    expect(shortcuts).not.toBeChecked();
    expect(localStorage.getItem("szop-keyboard-shortcuts")).toBe("off");
    await userEvent.keyboard("gl");
    expect(router.state.location.pathname).toBe("/settings");

    await userEvent.click(shortcuts);
    await userEvent.keyboard("gl");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("ACC-5.2, ACC-5.3: a chosen currency shows at once and is sent", async () => {
    const hold = gate();
    const api = serveCurrency(async () => {
      await hold.passed;
      return undefined;
    });
    await renderApp("/settings");
    const field = await select();
    expect(field).toHaveValue("EUR");
    expect(
      within(field).getByRole("option", { name: "PLN - Polish Zloty (zł)" }),
    ).toBeInTheDocument();
    expect(within(field).getAllByRole("option")).toHaveLength(10);

    await userEvent.selectOptions(field, "PLN");

    // Still on its way.
    await waitFor(() => {
      expect(api.sent).toEqual([{ currency: "PLN" }]);
    });
    expect(field).toHaveValue("PLN");
    hold.open();
    await waitFor(() => {
      expect(api.saved()).toBe("PLN");
    });
    expect(field).toHaveValue("PLN");
  });

  it("ACC-5.3: a failed save puts the old currency back and says so", async () => {
    serveCurrency(() =>
      Promise.resolve(new HttpResponse(null, { status: 500 })),
    );
    await renderApp("/settings");

    await userEvent.selectOptions(await select(), "PLN");

    expect(
      await screen.findAllByText(/The currency wasn't saved/),
    ).not.toHaveLength(0);
    expect(await select()).toHaveValue("EUR");
  });

  it("two quick choices end with the later one, on the screen and on the server", async () => {
    const hold = gate();
    const api = serveCurrency(async (currency) => {
      if (currency === "PLN") await hold.passed;
      return undefined;
    });
    await renderApp("/settings");

    await userEvent.selectOptions(await select(), "PLN");
    await userEvent.selectOptions(await select(), "CHF");
    // The later save waits for the first, so the server cannot get them in the
    // wrong order; the pause gives it the time to leave if it did not wait.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.sent).toEqual([{ currency: "PLN" }]);
    hold.open();

    await waitFor(() => {
      expect(api.saved()).toBe("CHF");
    });
    expect(api.sent).toEqual([{ currency: "PLN" }, { currency: "CHF" }]);
    expect(await select()).toHaveValue("CHF");
  });

  it("a failed save leaves a later choice on the screen", async () => {
    const first = gate();
    const second = gate();
    const api = serveCurrency(async (currency) => {
      if (currency !== "PLN") {
        await second.passed;
        return undefined;
      }
      await first.passed;
      return new HttpResponse(null, { status: 500 });
    });
    await renderApp("/settings");

    await userEvent.selectOptions(await select(), "PLN");
    await userEvent.selectOptions(await select(), "CHF");
    first.open();

    expect(
      await screen.findAllByText(/The currency wasn't saved/),
    ).not.toHaveLength(0);
    expect(await select()).toHaveValue("CHF");
    second.open();
    await waitFor(() => {
      expect(api.saved()).toBe("CHF");
    });
  });

  it("NET-1.5: two quick choices that both fail end at the currency before them", async () => {
    const hold = gate();
    const api = serveCurrency(async () => {
      await hold.passed;
      return new HttpResponse(null, { status: 500 });
    });
    await renderApp("/settings");
    // The reload after the last failure would say the truth; it never comes.
    server.use(http.get("/api/catalog", () => new Promise(() => undefined)));

    await userEvent.selectOptions(await select(), "PLN");
    await userEvent.selectOptions(await select(), "CHF");
    hold.open();

    await waitFor(() => {
      expect(api.sent).toHaveLength(2);
    });
    await waitFor(async () => {
      expect(await select()).not.toHaveValue("CHF");
    });
    expect(await select()).toHaveValue("EUR");
  });

  it("ACC-5.2: a visitor's first choice makes them a guest", async () => {
    let guest = false;
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json(null)),
      http.post("/api/auth/sign-in/anonymous", () => {
        guest = true;
        return HttpResponse.json({});
      }),
    );
    const api = serveCurrency(() =>
      Promise.resolve(
        guest
          ? undefined
          : HttpResponse.json(
              { error: { code: "unauthorized", message: "Sign-in required" } },
              { status: 401 },
            ),
      ),
    );
    await renderApp("/settings");

    await userEvent.selectOptions(await select(), "PLN");

    await waitFor(() => {
      expect(api.saved()).toBe("PLN");
    });
    expect(guest).toBe(true);
    expect(await select()).toHaveValue("PLN");
  });

  it("says so when the catalog cannot be loaded, and offers to try again", async () => {
    let up = false;
    server.use(
      http.get("/api/catalog", () =>
        up
          ? HttpResponse.json(smallCatalog)
          : new HttpResponse(null, { status: 500 }),
      ),
    );
    await renderApp("/settings");

    expect(
      await screen.findByRole("heading", {
        name: "The prices' currency could not be loaded.",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Currency" })).toBeNull();
    expect(
      screen.getByRole("region", { name: "This device" }),
    ).toBeInTheDocument();

    up = true;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await select()).toHaveValue("EUR");
  });

  it.each([
    ["a guest", null],
    ["an account", { user: { name: "Ania", email: "ania@example.com" } }],
  ])(
    "APR-1.1, APR-2.1, ACC-5.5: This device offers %s both settings, saved at once",
    async (_, session) => {
      server.use(
        http.get("/api/auth/get-session", () => HttpResponse.json(session)),
      );
      await renderApp("/settings");

      expect(
        await screen.findByRole("heading", { level: 1, name: "Settings" }),
      ).toBeInTheDocument();
      const card = within(
        await screen.findByRole("region", { name: "This device" }),
      );
      expect(
        card.getByRole("radiogroup", { name: "Color scheme" }),
      ).toBeInTheDocument();
      expect(
        card.getByRole("radiogroup", { name: "Handedness" }),
      ).toBeInTheDocument();

      fireEvent.click(card.getByRole("radio", { name: "Dark" }));
      fireEvent.click(card.getByRole("radio", { name: "Left" }));

      expect(localStorage.getItem(storageKey)).toBe("dark");
      expect(document.documentElement).toHaveClass("dark");
      expect(localStorage.getItem(handednessKey)).toBe("left");
    },
  );

  // Two lists to change, one already in PLN, one archived, one shared with me.
  const serveLists = () => {
    const [a, b, c] = threeLists;
    const sent: unknown[] = [];
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: [
            a,
            b,
            { ...c, currency: "PLN" },
            {
              ...c,
              id: "0198a000-0000-7000-8000-000000000009",
              archivedAt: "2026-10-30T12:00:00.000Z",
            },
            {
              ...c,
              id: "0198a000-0000-7000-8000-000000000008",
              role: "editor",
            },
          ],
          hasWorkspace: true,
        }),
      ),
      http.post("/api/lists/currency", async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ changed: 2 });
      }),
    );
    return sent;
  };
  const offer = { name: "Change your lists' currency too?" };

  it("LST-8.3: offers to change the lists after a choice, and says how many changed", async () => {
    serveCurrency();
    const sent = serveLists();
    await renderApp("/settings");
    const field = await select();
    expect(screen.queryByRole("group", offer)).not.toBeInTheDocument();

    await userEvent.selectOptions(field, "PLN");
    const group = await screen.findByRole("group", offer);
    expect(group).toHaveTextContent(
      "2 of your lists have another currency. The amounts won't be converted.",
    );
    await userEvent.click(
      within(group).getByRole("button", { name: "Change in 2 lists" }),
    );

    const result = await screen.findByText("Changed the currency in 2 lists.");
    expect(result.closest('[role="status"]')).not.toBeNull();
    expect(screen.queryByRole("group", offer)).not.toBeInTheDocument();
    expect(sent).toEqual([{ currency: "PLN" }]);
  });

  it("LST-8.3: a refused change says so and keeps the offer", async () => {
    serveCurrency();
    serveLists();
    server.use(
      http.post(
        "/api/lists/currency",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await renderApp("/settings");
    await userEvent.selectOptions(await select(), "PLN");

    await userEvent.click(
      await screen.findByRole("button", { name: "Change in 2 lists" }),
    );

    // Twice: the toast and its announcement.
    expect(
      await screen.findAllByText(/The currency of your lists wasn't changed\./),
    ).not.toHaveLength(0);
    expect(
      screen.getByRole("button", { name: "Change in 2 lists" }),
    ).toBeEnabled();
  });

  it("LST-8.3: Not now closes the offer, and another choice counts again", async () => {
    serveCurrency();
    serveLists();
    await renderApp("/settings");
    await userEvent.selectOptions(await select(), "PLN");
    await userEvent.click(
      await screen.findByRole("button", { name: "Not now" }),
    );
    expect(screen.queryByRole("group", offer)).not.toBeInTheDocument();

    await userEvent.selectOptions(await select(), "USD");

    expect(
      await screen.findByRole("button", { name: "Change in 3 lists" }),
    ).toBeInTheDocument();
  });

  it("LST-8.3: no offer when no list has another currency", async () => {
    serveCurrency();
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: threeLists, hasWorkspace: true }),
      ),
    );
    await renderApp("/settings");
    await userEvent.selectOptions(await select(), "PLN");
    await screen.findByRole("group", offer);

    await userEvent.selectOptions(await select(), "EUR");

    await waitFor(() => {
      expect(screen.queryByRole("group", offer)).not.toBeInTheDocument();
    });
  });
});
