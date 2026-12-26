// What is tested: the language as the user's own: the "Language" card of the
// settings page, and what a session's language does to the app.
//
// Cases:
// - the card:
//   - LNG-1.1, LNG-1.6: a choice changes every text at once, is saved, and the
//     field keeps the focus
//   - LNG-1.1: a visitor's catalog is asked for anew
//   - LNG-1.10: "(Language)" and the languages under their own names
//   - LNG-1.9: off while there is no connection
//   - LNG-1.6: a choice that is not saved, or whose texts do not load, leaves
//     the old language and says so
//   - two quick choices end with the later one, also when the first fails
//   - a change on its way while the language changes keeps its message
//   - ACC-4.8, ACC-7.3: no second trip to the import, no panel opened again
// - the session:
//   - LNG-1.6, LNG-1.7: the start and a login take the user's language
//   - LNG-1.7: a user without one keeps the device's
//   - LNG-1.6: a later answer of the same session does not switch back
//   - LNG-1.8: after logging out the language stays; the next login brings the
//     account's again

import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImportSummary, Language } from "@szop/shared";
import { smallCatalog } from "../test/catalog.ts";
import { desktopQuery } from "../shell/use-media-query.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const load = vi.hoisted(() => ({ uk: vi.fn<() => Promise<void>>() }));
vi.mock("../locales/uk.po", async (original) => {
  await load.uk();
  return original();
});
const { currentLanguage, switchLanguage } = await import("./language.ts");

beforeEach(() => {
  load.uk.mockResolvedValue();
});

afterEach(() => {
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
});

const failed = () => new HttpResponse(null, { status: 500 });
const ania = (language?: Language | null) => ({
  user: { name: "Ania", email: "ania@example.com", language },
});

// The user on the server, and what was sent to it. `answer` replaces the
// save's.
function serve(
  session: ReturnType<typeof ania> | null,
  answer?: (language: Language) => Promise<Response | undefined>,
) {
  const api = { session, sent: [] as Language[], asked: 0 };
  server.use(
    http.get("/api/auth/get-session", () => {
      api.asked += 1;
      return HttpResponse.json(api.session);
    }),
    http.put("/api/language", async ({ request }) => {
      const { language } = (await request.json()) as { language: Language };
      api.sent.push(language);
      return (
        (await answer?.(language)) ?? new HttpResponse(null, { status: 204 })
      );
    }),
  );
  return api;
}

const field = () =>
  screen.findByRole("combobox", {
    name: /Interface language|Język interfejsu/,
  });
const choose = async (language: Language) => {
  await userEvent.selectOptions(await field(), language);
};
const title = (name: string) =>
  screen.findByRole("heading", { level: 1, name });

describe("the Language card", () => {
  it("LNG-1.1, LNG-1.6: a choice changes the texts at once, is saved, and the field keeps the focus", async () => {
    const hold = Promise.withResolvers<undefined>();
    const api = serve(ania("en"), () => hold.promise);
    await renderApp("/settings");
    await title("Settings");

    await choose("pl");

    // Still on its way.
    await title("Ustawienia");
    expect(document.title).toBe("Ustawienia · Szop");
    await waitFor(() => {
      expect(api.sent).toEqual(["pl"]);
    });
    expect(await field()).toHaveValue("pl");
    expect(await field()).toHaveFocus();
    hold.resolve(undefined);
  });

  it("LNG-1.1: a visitor's catalog is asked for anew, in the new language", async () => {
    const asked: (string | null)[] = [];
    server.use(
      http.get("/api/catalog", ({ request }) => {
        asked.push(request.headers.get("Accept-Language"));
        return HttpResponse.json(smallCatalog);
      }),
    );
    await renderApp("/settings");

    await choose("pl");

    await waitFor(() => {
      expect(asked.at(-1)).toBe("pl");
    });
    expect(asked[0]).toBe("en");
  });

  it("LNG-1.10: the title says Language in every language, and each language its own name", async () => {
    await renderApp("/settings");
    const card = await screen.findByRole("region", { name: "Language" });
    expect(
      within(card)
        .getAllByRole("option")
        .map((option) => [option.textContent, option.lang]),
    ).toEqual([
      ["English", "en"],
      ["Polski", "pl"],
      ["Українська", "uk"],
    ]);

    await choose("pl");

    expect(
      await screen.findByRole("region", { name: "Język (Language)" }),
    ).toBeInTheDocument();
  });

  it("LNG-1.9: the language cannot be changed while there is no connection", async () => {
    await renderApp("/settings");
    expect(await field()).toBeEnabled();

    act(() => {
      onlineManager.setOnline(false);
    });

    await waitFor(async () => {
      expect(await field()).toBeDisabled();
    });
  });

  it("LNG-1.6: a choice that is not saved gives the old language back and says so", async () => {
    serve(ania("en"), () => Promise.resolve(failed()));
    await renderApp("/settings");

    await choose("pl");

    expect(
      await screen.findAllByText(/The language wasn't changed\./),
    ).not.toHaveLength(0);
    await title("Settings");
    expect(await field()).toHaveValue("en");
    expect(await field()).toHaveFocus();
  });

  it("LNG-1.6: a language whose texts do not load is not saved, and the app says so", async () => {
    load.uk.mockRejectedValue(new Error("offline"));
    const api = serve(ania("en"));
    await renderApp("/settings");

    await choose("uk");

    expect(
      await screen.findAllByText(/The language wasn't changed\./),
    ).not.toHaveLength(0);
    expect(await field()).toHaveValue("en");
    expect(api.sent).toEqual([]);
  });

  it("LNG-1.6: two quick choices end with the later one, also when the first is not saved", async () => {
    const hold = Promise.withResolvers<Response>();
    const api = serve(ania("en"), (language) =>
      language === "pl" ? hold.promise : Promise.resolve(undefined),
    );
    await renderApp("/settings");

    await choose("pl");
    await title("Ustawienia");
    await choose("uk");
    await title("Налаштування");
    hold.resolve(failed());

    expect(await screen.findAllByText(/Мову не змінено\./)).not.toHaveLength(0);
    await waitFor(() => {
      expect(api.sent).toEqual(["pl", "uk"]);
    });
    expect(currentLanguage()).toBe("uk");
  });

  it("LNG-1.1: a change on its way while the language changes keeps its message, and the cache is right", async () => {
    const hold = Promise.withResolvers<undefined>();
    server.use(
      http.patch("/api/workspace", async () => {
        await hold.promise;
        return failed();
      }),
    );
    await renderApp("/settings");
    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Currency" }),
      "PLN",
    );

    await choose("pl");
    await title("Ustawienia");
    hold.resolve(undefined);

    // The message comes after the redraw.
    await waitFor(() => {
      expect(document.body).toHaveTextContent(
        /currency wasn't saved|walut[ay]/i,
      );
    });
    await waitFor(() => {
      expect(
        document.querySelector<HTMLSelectElement>("#settings-currency"),
      ).toHaveValue("EUR");
    });
  });

  it("ACC-4.8: a change of the language does not lead to the import again", async () => {
    serve(ania("en"));
    server.use(
      http.get("/api/import", () =>
        HttpResponse.json({
          lists: [
            {
              id: "0198a000-0000-7000-8000-000000000001",
              name: "Weekly shop",
              itemCount: 3,
            },
          ],
          ownProductCount: 0,
          ownCategoryCount: 0,
          ownUnitCount: 0,
          templates: [],
          ownOrderCount: 0,
        } satisfies ImportSummary),
      ),
    );
    const router = await renderApp("/settings");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    await act(() => router.navigate("/settings"));

    await choose("pl");

    await title("Ustawienia");
    expect(router.state.location.pathname).toBe("/settings");
  });

  it("ACC-7.3: a change of the language does not open the guest's panel again", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    const router = await renderApp("/");
    const icon = () => document.querySelector("[data-guest-icon]");
    await waitFor(() => {
      expect(icon()).toHaveAttribute("aria-expanded", "true");
    });
    await act(() => router.navigate("/settings"));

    await choose("pl");

    await title("Ustawienia");
    expect(icon()).toHaveAttribute("aria-expanded", "false");
  });
});

const logIn = async () => {
  await userEvent.type(
    await screen.findByRole("textbox", { name: /^E-?mail$/ }),
    "ania@example.com",
  );
  await userEvent.type(
    screen.getByLabelText(/^(Password|Hasło)$/),
    "a long password",
  );
  await userEvent.click(
    within(screen.getByRole("main")).getByRole("button", {
      name: /^(Log in|Zaloguj się)$/,
    }),
  );
};

describe("the session's language", () => {
  it("LNG-1.6, LNG-1.7: at the start the app takes the user's language", async () => {
    serve(ania("pl"));
    await renderApp("/settings");
    await title("Ustawienia");
  });

  it("LNG-1.7: a login takes the account's language", async () => {
    const api = serve(null);
    server.use(
      http.post("/api/auth/sign-in/email", () => {
        api.session = ania("pl");
        return HttpResponse.json({});
      }),
    );
    const hold = Promise.withResolvers<undefined>();
    server.use(
      http.get("/api/import", async () => {
        await hold.promise;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const router = await renderApp("/login");
    await logIn();
    await waitFor(() => {
      expect(api.asked).toBeGreaterThan(2);
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    // The form is not emptied by the change while the login is on its way.
    expect(screen.getByRole("textbox", { name: "Email" })).toHaveValue(
      "ania@example.com",
    );
    hold.resolve(undefined);

    await title("Listy");
    expect(router.state.location.pathname).toBe("/");
  });

  it("LNG-1.7: a user without a language keeps the device's", async () => {
    const api = serve(ania(null));
    await switchLanguage("pl");
    await renderApp("/settings");
    await waitFor(() => {
      expect(api.asked).toBeGreaterThan(0);
    });
    await title("Ustawienia");
  });

  it("LNG-1.6: a later answer of the same session does not switch the language back", async () => {
    const api = serve(ania("en"));
    await renderApp("/settings");
    await choose("pl");
    await title("Ustawienia");

    // The server answers with the old language still.
    const before = api.asked;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => {
      expect(api.asked).toBeGreaterThan(before);
    });

    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(currentLanguage()).toBe("pl");
  });

  it("LNG-1.8: after logging out the language stays, and LNG-1.7: the next login asks for it again", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    const api = serve(ania("pl"));
    server.use(
      http.post("/api/auth/sign-out", () => {
        api.session = null;
        return HttpResponse.json({});
      }),
      http.post("/api/auth/sign-in/email", () => {
        api.session = ania("uk");
        return HttpResponse.json({});
      }),
    );
    const router = await renderApp("/");
    await title("Listy");

    await userEvent.click(screen.getByRole("button", { name: /Wyloguj/ }));

    await waitFor(() => {
      expect(screen.getAllByRole("link", { name: /Zaloguj/ })).not.toHaveLength(
        0,
      );
    });
    await title("Listy");

    // Chosen on another device in between.
    await act(() => router.navigate("/login"));
    await logIn();
    await title("Списки");
  });
});
