// What is tested: the Create account page, opened through the real routes with
// the API's answers replaced.
//
// Cases:
// - RegisterPage:
//   - shows the four fields, each password with Show
//   - ACC-2.1: shows an error on leaving a field, and all of them on submit
//   - ACC-2.2: counts the password as the server does, an emoji as 2
//   - ACC-2.1: signs up, remembers the address and goes to the sent page
//   - LIM-4.8: a 429 [Too many requests] shows the server's text and a 503
//     [Service unavailable] the screen's own, keeps the form filled and the
//     button active
//   - ACC-2.3: shows password_breached under Password
//   - shows another refusal, or an unreachable API, above the button
//   - a sign-up answered 499 with a message shows that message; a 500 [Internal
//     server error] or a 401 [Unauthorized] shows the text about the connection
//   - takes the old failure away while the next try is pending
//   - ACC-2.7: the checkbox shows, ticked, with the list count when
//     hasWorkspace
//   - ACC-2.7: is hidden without a workspace and keepGuestData: true is sent
//   - Cancel goes to the page before the journey, however far in it
//   - Cancel with no page before goes to Lists
//   - with an account's session, goes to Lists
//   - stays on the form for a guest's session
//   - ACC-2.12: each field is checked on leaving it, and a valid one shows no
//     error
//   - ACC-2.1: an error is rechecked as the field changes, and goes once the
//     value is valid
//   - ACC-2.1: sends the address trimmed, takes the browser's own submit over,
//     and the name comes back on Start again
//   - makes Create account busy while the call runs, and ignores a second click
//   - ACC-2.7: says what moves into the account (only the catalog, or one list
//     and the catalog)
//   - NFR-3.4: with an account's session the form is never drawn
//   - OP-166: a cleared field loses its error, leaving it empty shows none,
//     and Create account shows it
//   - ACC-2.1: a corrected password takes the mismatch away from the repeat
// - RegisterPage: language and currency:
//   - ACC-2.13: a visitor gets the language in use and its currency, and both
//     follow a change of language
//   - ACC-2.13: a guest sees their own currency, and a change of language
//     leaves it; none is sent, so a later change in Settings stays
//   - ACC-2.13: a guest's currency is sent when picked by hand, or when the
//     data is not kept
//   - ACC-2.13: while the sign-up is sent, Language and Currency change nothing
//     and keep the focus
//   - ACC-2.13: a successful sign-up empties what was typed
//   - ACC-2.13: a picked currency survives a change of language
//   - ACC-2.13: what was typed survives a change of language, the focus is on
//     Language, and no storage holds the password
//   - ACC-2.13: leaving the page forgets what was typed
//   - ACC-2.13: until the catalog answers, Currency is disabled and none is
//     sent
//   - ACC-2.13: with no catalog, Currency shows the language's and only a
//     picked one is sent
//   - a guest's new language stays after leaving the page
//   - a language that is not saved gives the old one back and keeps what was
//     typed

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse, type JsonBodyType } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { switchLanguage } from "../i18n/language.ts";
import { smallCatalog } from "../test/catalog.ts";
import { renderApp } from "../test/render-app.tsx";
import { threeLists } from "../test/lists.ts";
import { server } from "../test/server.ts";
// Loaded here, not on the first route that needs it, so that Stryker counts
// the module's own top-level code as static and runs every test on it.
import "./register-page.tsx";
import { clearDraft } from "./register-draft.ts";
import {
  registeredAddress,
  saveRegisteredAddress,
} from "./registered-address.ts";

const password = "a long enough phrase";

beforeEach(() => {
  clearDraft();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

function serveWorkspace(lists = threeLists) {
  server.use(
    http.get("/api/lists", () =>
      HttpResponse.json({ lists, hasWorkspace: true }),
    ),
  );
}

function captureSignUp(status = 200, body: JsonBodyType = { token: null }) {
  const bodies: unknown[] = [];
  server.use(
    http.post("/api/auth/sign-up/email", async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(body, { status });
    }),
  );
  return bodies;
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Your name"), "Ania");
  await user.type(screen.getByLabelText("Email"), "ania@example.com");
  await user.type(screen.getByLabelText("Password"), password);
  await user.type(screen.getByLabelText("Repeat password"), password);
}

describe("RegisterPage", () => {
  it("shows the four fields, each password with Show", async () => {
    await renderApp("/register");

    expect(
      await screen.findByRole("heading", { name: "Create account" }),
    ).toBeVisible();
    for (const label of ["Your name", "Email", "Password", "Repeat password"]) {
      expect(await screen.findByLabelText(label)).toBeVisible();
    }
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Show password" }),
    );
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Repeat password")).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("ACC-2.1: shows an error on leaving a field, and all of them on submit", async () => {
    const user = userEvent.setup();
    await renderApp("/register");

    await user.type(await screen.findByLabelText("Email"), "ania");
    await user.tab();
    expect(screen.getByText("Enter a valid email address.")).toBeVisible();

    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Repeat password"), "other");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Enter your name.")).toBeVisible();
    expect(screen.getByText("Use at least 15 characters.")).toBeVisible();
    expect(screen.getByText("The passwords don't match.")).toBeVisible();
    expect(screen.getByLabelText("Your name")).toBeInvalid();
    expect(screen.getByLabelText("Your name")).toHaveFocus();
  });

  it("ACC-2.2: counts the password as the server does, an emoji as 2", async () => {
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await renderApp("/register");
    const emoji = "😀".repeat(7); // 14 code units
    await user.type(await screen.findByLabelText("Your name"), "Ania");
    await user.type(screen.getByLabelText("Email"), "ania@example.com");
    await user.type(screen.getByLabelText("Password"), emoji);
    await user.type(screen.getByLabelText("Repeat password"), emoji);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(screen.getByText("Use at least 15 characters.")).toBeVisible();
    expect(bodies).toEqual([]);
  });

  it("ACC-2.1: signs up, remembers the address and goes to the sent page", async () => {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    const bodies = captureSignUp();
    const user = userEvent.setup();
    const router = await renderApp("/register");

    await fill(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
    expect(bodies).toEqual([
      {
        name: "Ania",
        email: "ania@example.com",
        password,
        keepGuestData: true,
        currency: "EUR",
      },
    ]);
    expect(registeredAddress()).toBe("ania@example.com");
  });

  it.each([
    [
      "a 429 shows the server's text",
      429,
      {
        error: {
          code: "too_many_requests",
          message: "Too many tries. Try again in 12 minutes.",
        },
      },
      "Too many tries. Try again in 12 minutes.",
    ],
    [
      "a 503 shows the screen's text",
      503,
      { error: { code: "service_unavailable", message: "x" } },
      "Creating an account isn't working right now. Try again in a few minutes.",
    ],
  ])(
    "LIM-4.8: %s, keeps the form filled and the button active",
    async (_, status, body, shown) => {
      captureSignUp(status, body);
      const user = userEvent.setup();
      await renderApp("/register");

      await fill(user);
      await user.click(screen.getByRole("button", { name: "Create account" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(shown);
      expect(screen.getByLabelText("Email")).toHaveValue("ania@example.com");
      expect(
        screen.getByRole("button", { name: "Create account" }),
      ).toBeEnabled();
    },
  );

  it("ACC-2.3: shows password_breached under Password", async () => {
    captureSignUp(400, {
      code: "password_breached",
      message: "This password appears in known data leaks. Choose another.",
    });
    const user = userEvent.setup();
    const router = await renderApp("/register");

    await fill(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      await screen.findByText(
        "This password appears in known data leaks. Choose another.",
      ),
    ).toBeVisible();
    expect(screen.getByLabelText("Password")).toBeInvalid();
    expect(screen.getByLabelText("Password")).toHaveFocus();
    expect(router.state.location.pathname).toBe("/register");
    expect(registeredAddress()).toBeNull();

    // Kept until the value changes.
    await user.tab();
    expect(screen.getByText(/known data leaks/)).toBeVisible();
    await user.type(screen.getByLabelText("Password"), "x");
    expect(screen.queryByText(/known data leaks/)).toBeNull();
  });

  it("shows another refusal, or an unreachable API, above the button", async () => {
    server.use(
      http.post("/api/auth/sign-up/email", () => HttpResponse.error()),
    );
    const user = userEvent.setup();
    await renderApp("/register");

    await fill(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Couldn't create the account. Check your connection and try again.",
    );
    expect(alert).toHaveFocus();
  });

  it.each([
    [499, "Nope."],
    [500, "Couldn't create the account. Check your connection and try again."],
    [401, "Couldn't create the account. Check your connection and try again."],
  ])("a sign-up answered %i with a message shows %j", async (status, shown) => {
    captureSignUp(status, { message: "Nope." });
    const user = userEvent.setup();
    await renderApp("/register");

    await fill(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect((await screen.findByRole("alert")).textContent).toBe(shown);
  });

  it("takes the old failure away while the next try is pending", async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.post("/api/auth/sign-up/email", () =>
        ++calls === 1
          ? HttpResponse.json({ message: "Nope." }, { status: 429 })
          : delay("infinite"),
      ),
    );
    await renderApp("/register");
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope.");

    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(calls).toBe(2);
  });

  it("ACC-2.7: the checkbox shows, ticked, with the list count when hasWorkspace", async () => {
    serveWorkspace();
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await renderApp("/register");

    const box = await screen.findByRole("checkbox", {
      name: "Keep this browser's lists",
    });
    expect(box).toBeChecked();
    expect(
      screen.getByText(/3 lists and your catalog move into the account/),
    ).toBeVisible();

    await fill(user);
    await user.click(box);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ keepGuestData: false });
  });

  it("ACC-2.7: is hidden without a workspace and keepGuestData: true is sent", async () => {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await renderApp("/register");

    await fill(user);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ keepGuestData: true });
  });

  it("Cancel goes to the page before the journey, however far in it", async () => {
    const user = userEvent.setup();
    saveRegisteredAddress("ania@example.com");
    const router = await renderApp("/catalog");
    await screen.findByRole("heading", { name: "Catalog" });
    await router.navigate("/register");
    await router.navigate({ pathname: "/register/sent" });
    await user.click(
      await screen.findByRole("link", { name: "Wrong address? Start again" }),
    );
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("Cancel with no page before goes to Lists", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/register");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(router.state.location.pathname).toBe("/");
  });

  it("with an account's session, goes to Lists", async () => {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Ania", email: "ania@example.com", isAnonymous: false },
        }),
      ),
    );
    const router = await renderApp("/register");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("stays on the form for a guest's session", async () => {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: {
            name: "Anonymous",
            email: "x@y.placeholder.invalid",
            isAnonymous: true,
          },
        }),
      ),
    );
    const router = await renderApp("/register");

    expect(await screen.findByLabelText("Your name")).toBeVisible();
    expect(router.state.location.pathname).toBe("/register");
  });

  it("ACC-2.12: each field is checked on leaving it, and a valid one shows no error", async () => {
    const user = userEvent.setup();
    await renderApp("/register");
    const name = await screen.findByLabelText("Your name");
    const email = screen.getByLabelText("Email");
    const pass = screen.getByLabelText("Password");
    const repeat = screen.getByLabelText("Repeat password");
    const refused = (field: HTMLElement) =>
      field.getAttribute("aria-invalid") === "true";

    await user.type(name, "   ");
    await user.tab();
    expect(screen.getByText("Enter your name.")).toBeVisible();
    await user.type(name, "Ania");
    await user.tab();
    expect(refused(name)).toBe(false);

    await user.type(email, "ania");
    await user.tab();
    expect(screen.getByText("Enter a valid email address.")).toBeVisible();
    await user.clear(email);
    await user.type(email, "ania@example.com");
    await user.tab();
    expect(refused(email)).toBe(false);

    // 14 characters are refused, 15 are enough.
    await user.type(pass, "a".repeat(14));
    await user.tab();
    expect(screen.getByText("Use at least 15 characters.")).toBeVisible();
    await user.type(pass, "a");
    await user.tab();
    expect(refused(pass)).toBe(false);

    await user.type(repeat, "b");
    await user.tab();
    expect(screen.getByText("The passwords don't match.")).toBeVisible();
    await user.clear(repeat);
    await user.type(repeat, "a".repeat(15));
    await user.tab();
    expect(refused(repeat)).toBe(false);
  });

  it("ACC-2.1: an error is rechecked as the field changes, and goes once the value is valid", async () => {
    const user = userEvent.setup();
    await renderApp("/register");
    const email = await screen.findByLabelText("Email");

    // No error yet: typing shows none.
    await user.type(email, "ania");
    expect(email).not.toHaveAttribute("aria-invalid");
    await user.tab();
    expect(email).toHaveAttribute("aria-invalid", "true");

    await user.type(email, "@example.com");
    expect(email).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    // The other fields' errors stay as they were.
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByLabelText("Your name")).toBeInvalid();
    await user.type(screen.getByLabelText("Your name"), "A");
    expect(screen.getByLabelText("Your name")).not.toHaveAttribute(
      "aria-invalid",
    );
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("ACC-2.1: sends the address trimmed, takes the browser's own submit over, and the name comes back on Start again", async () => {
    const bodies = captureSignUp();
    const user = userEvent.setup();
    const router = await renderApp("/register");
    await fill(user);
    await user.type(screen.getByLabelText("Email"), "  ");
    await user.click(screen.getByLabelText("Email"));
    await user.keyboard("{Home}  ");
    const form = screen.getByLabelText("Email").closest("form");
    expect(fireEvent.submit(form as HTMLFormElement)).toBe(false);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
    expect(bodies).toMatchObject([{ email: "ania@example.com" }]);
    expect(registeredAddress()).toBe("ania@example.com");

    await user.click(
      await screen.findByRole("link", { name: "Wrong address? Start again" }),
    );
    expect(await screen.findByLabelText("Your name")).toHaveValue("Ania");
  });

  it("makes Create account busy while the call runs, and ignores a second click", async () => {
    let calls = 0;
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post("/api/auth/sign-up/email", async () => {
        calls++;
        await gate;
        return HttpResponse.json({ token: null });
      }),
    );
    const user = userEvent.setup();
    const router = await renderApp("/register");
    await fill(user);
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toHaveAttribute("aria-busy", "true");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(calls).toBe(1);
    release();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
  });

  it.each([
    [[], /^Your catalog moves into the account/],
    [threeLists.slice(0, 1), /^1 list and your catalog move into/],
  ])("ACC-2.7: says what moves into the account (%j)", async (lists, text) => {
    serveWorkspace(lists);
    await renderApp("/register");

    expect(await screen.findByText(text)).toBeVisible();
  });

  it("NFR-3.4: with an account's session the form is never drawn", async () => {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Ania", email: "ania@example.com", isAnonymous: false },
        }),
      ),
    );
    const seen = vi.fn();
    const watcher = new MutationObserver(() => {
      if (screen.queryByLabelText("Your name")) seen();
    });
    watcher.observe(document.body, { childList: true, subtree: true });
    const router = await renderApp("/register");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    watcher.disconnect();
    expect(seen).not.toHaveBeenCalled();
  });

  it("OP-166: a cleared field loses its error, leaving it empty shows none, and Create account shows it", async () => {
    const user = userEvent.setup();
    await renderApp("/register");
    const field = await screen.findByLabelText("Email");
    await user.type(field, "ania");
    await user.tab();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await user.clear(field);
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.tab();
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(field).toHaveAttribute("aria-invalid", "true");
  });

  it("ACC-2.1: a corrected password takes the mismatch away from the repeat", async () => {
    const user = userEvent.setup();
    await renderApp("/register");
    const first = await screen.findByLabelText("Password");
    await user.type(first, "a long enough phrasex");
    await user.type(
      screen.getByLabelText("Repeat password"),
      "a long enough phrase",
    );
    await user.tab();
    expect(screen.getByText("The passwords don't match.")).toBeVisible();

    await user.type(first, "{Backspace}");
    expect(screen.queryByText("The passwords don't match.")).toBeNull();
  });
});

describe("RegisterPage: language and currency", () => {
  function serveGuest(currency?: "USD") {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: currency ? threeLists : [],
          hasWorkspace: currency !== undefined,
        }),
      ),
      http.get("/api/catalog", () =>
        HttpResponse.json({ ...smallCatalog, currency: currency ?? "EUR" }),
      ),
    );
  }

  // The memory router leaves the window's address, which tells a redraw of
  // this page from leaving it.
  async function open() {
    window.history.replaceState(null, "", "/register");
    return await renderApp("/register");
  }

  const languageField = () =>
    screen.findByRole("combobox", { name: /Language|Język|Мова/ });
  const currencyField = () =>
    screen.findByRole("combobox", { name: /Currency|Waluta|Валюта/ });

  async function choose(
    user: ReturnType<typeof userEvent.setup>,
    language: "pl" | "uk",
  ) {
    await user.selectOptions(await languageField(), language);
    await screen.findByRole("heading", {
      name: language === "pl" ? "Załóż konto" : "Створити акаунт",
    });
  }

  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(
      screen.getByRole("button", { name: /Create account|Załóż konto/ }),
    );

  it("ACC-2.13: a visitor gets the language in use and its currency, and both follow a change of language", async () => {
    serveGuest();
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await open();

    expect(await languageField()).toHaveValue("en");
    await waitFor(async () => {
      expect(await currencyField()).toBeEnabled();
    });
    expect(await currencyField()).toHaveValue("EUR");
    expect(
      screen.getByText("For prices in the catalog and on new lists."),
    ).toBeVisible();

    await choose(user, "uk");

    expect(await currencyField()).toHaveValue("UAH");
    await user.type(screen.getByLabelText("Ваше ім’я"), "Ola");
    await user.type(
      screen.getByLabelText("Електронна пошта"),
      "ola@example.com",
    );
    await user.type(screen.getByLabelText("Пароль"), password);
    await user.type(screen.getByLabelText("Повторіть пароль"), password);
    await user.click(screen.getByRole("button", { name: "Створити акаунт" }));
    await waitFor(() => {
      expect(bodies).toEqual([expect.objectContaining({ currency: "UAH" })]);
    });
  });

  it("ACC-2.13: a guest sees their own currency, and a change of language leaves it; none is sent, so a later change in Settings stays", async () => {
    serveGuest("USD");
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await open();
    await fill(user);
    await waitFor(async () => {
      expect(await currencyField()).toHaveValue("USD");
    });

    await choose(user, "pl");

    expect(await currencyField()).toHaveValue("USD");
    await submit(user);
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).not.toHaveProperty("currency");
  });

  it.each([
    ["picked by hand", "CZK", false],
    ["the data is not kept", undefined, true],
  ])(
    "ACC-2.13: a guest's currency is sent when %s",
    async (_, picked, untick) => {
      serveGuest("USD");
      const bodies = captureSignUp();
      const user = userEvent.setup();
      await open();
      await fill(user);
      await waitFor(async () => {
        expect(await currencyField()).toHaveValue("USD");
      });
      if (picked) await user.selectOptions(await currencyField(), picked);
      if (untick) await user.click(screen.getByRole("checkbox"));

      await submit(user);

      await waitFor(() => {
        expect(bodies).toEqual([
          expect.objectContaining({ currency: picked ?? "USD" }),
        ]);
      });
    },
  );

  it("ACC-2.13: while the sign-up is sent, Language and Currency change nothing and keep the focus", async () => {
    serveGuest();
    server.use(
      http.post("/api/auth/sign-up/email", async () => {
        await delay(100);
        return HttpResponse.json(
          { error: { code: "service_unavailable", message: "x" } },
          { status: 503 },
        );
      }),
    );
    const user = userEvent.setup();
    await open();
    await fill(user);
    await waitFor(async () => {
      expect(await currencyField()).toBeEnabled();
    });
    const language = await languageField();
    language.focus();

    // As a shortcut would: the focus stays where it is.
    fireEvent.submit(language.closest("form") as HTMLFormElement);
    expect(language).toHaveAttribute("aria-disabled", "true");
    expect(await currencyField()).toHaveAttribute("aria-disabled", "true");
    await user.selectOptions(language, "pl");
    await user.selectOptions(await currencyField(), "CZK");

    expect(language).toHaveValue("en");
    expect(await currencyField()).toHaveValue("EUR");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Creating an account isn't working right now.",
    );
    expect(language).not.toHaveAttribute("aria-disabled");
  });

  it("ACC-2.13: a successful sign-up empties what was typed", async () => {
    serveGuest();
    captureSignUp();
    const user = userEvent.setup();
    const router = await open();
    await fill(user);

    await submit(user);
    // The address changes before the form is gone.
    await screen.findByRole("heading", { name: "Check your inbox" });
    await act(() => router.navigate("/register"));

    expect(await screen.findByLabelText("Your name")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("ACC-2.13: a picked currency survives a change of language", async () => {
    serveGuest();
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await open();
    await fill(user);
    await waitFor(async () => {
      expect(await currencyField()).toBeEnabled();
    });
    await user.selectOptions(await currencyField(), "CZK");

    await choose(user, "pl");

    expect(await currencyField()).toHaveValue("CZK");
    await submit(user);
    await waitFor(() => {
      expect(bodies).toEqual([expect.objectContaining({ currency: "CZK" })]);
    });
  });

  it("ACC-2.13: what was typed survives a change of language, the focus is on Language, and no storage holds the password", async () => {
    serveGuest("USD");
    const user = userEvent.setup();
    await open();
    await fill(user);
    await user.click(
      await screen.findByRole("checkbox", {
        name: "Keep this browser's lists",
      }),
    );

    await choose(user, "pl");

    expect(await languageField()).toHaveFocus();
    expect(screen.getByLabelText("Twoje imię")).toHaveValue("Ania");
    expect(screen.getByLabelText("E-mail")).toHaveValue("ania@example.com");
    expect(screen.getByLabelText("Hasło")).toHaveValue(password);
    expect(screen.getByLabelText("Powtórz hasło")).toHaveValue(password);
    expect(await screen.findByRole("checkbox")).not.toBeChecked();
    const stored = JSON.stringify([
      Object.entries(localStorage),
      Object.entries(sessionStorage),
      window.history.state,
      window.location.href,
    ]);
    expect(stored).not.toContain(password);
  });

  it("ACC-2.13: leaving the page forgets what was typed", async () => {
    serveGuest();
    const user = userEvent.setup();
    const router = await renderApp("/register");
    await fill(user);

    await act(() => router.navigate("/login"));
    await screen.findByRole("heading", { name: "Log in" });
    await act(() => router.navigate("/register"));

    expect(await screen.findByLabelText("Your name")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("ACC-2.13: until the catalog answers, Currency is disabled and none is sent", async () => {
    serveGuest("USD");
    server.use(
      http.get("/api/catalog", async () => {
        await delay("infinite");
        return HttpResponse.json(smallCatalog);
      }),
    );
    const bodies = captureSignUp();
    const user = userEvent.setup();
    await open();
    await fill(user);

    expect(await currencyField()).toBeDisabled();
    await submit(user);

    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).not.toHaveProperty("currency");
  });

  it.each([
    ["none", undefined],
    ["the picked one", "CZK"],
  ])(
    "ACC-2.13: with no catalog, Currency shows the language's and only a picked one is sent: %s",
    async (_, picked) => {
      serveGuest("USD");
      server.use(
        http.get("/api/catalog", () => new HttpResponse(null, { status: 500 })),
      );
      const bodies = captureSignUp();
      const user = userEvent.setup();
      await open();
      await fill(user);
      await waitFor(async () => {
        expect(await currencyField()).toBeEnabled();
      });
      expect(await currencyField()).toHaveValue("EUR");
      if (picked) await user.selectOptions(await currencyField(), picked);

      await submit(user);

      await waitFor(() => {
        expect(bodies).toHaveLength(1);
      });
      expect((bodies[0] as { currency?: string }).currency).toBe(picked);
    },
  );

  it("a guest's new language stays after leaving the page", async () => {
    let saved = "en";
    serveGuest();
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: {
            name: "Anonymous",
            email: "temp@anonymous.placeholder.invalid",
            isAnonymous: true,
            language: saved,
          },
        }),
      ),
      http.put("/api/language", async ({ request }) => {
        saved = ((await request.json()) as { language: string }).language;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const router = await open();
    await choose(user, "pl");
    await waitFor(() => {
      expect(saved).toBe("pl");
    });

    window.history.replaceState(null, "", "/");
    await act(() => router.navigate("/"));

    await screen.findByRole("heading", { name: "Listy" });
    // Long enough for a cached old language to be taken.
    await act(() => delay(50));
    expect(screen.getByRole("heading", { name: "Listy" })).toBeVisible();
    await act(() => switchLanguage("en"));
  });

  it("a language that is not saved gives the old one back and keeps what was typed", async () => {
    serveGuest();
    server.use(
      http.put("/api/language", () => new HttpResponse(null, { status: 500 })),
    );
    const user = userEvent.setup();
    await open();
    await fill(user);

    await user.selectOptions(await languageField(), "pl");

    expect(
      await screen.findAllByText(/The language wasn't changed\./),
    ).not.toHaveLength(0);
    expect(
      await screen.findByRole("heading", { name: "Create account" }),
    ).toBeVisible();
    expect(await languageField()).toHaveValue("en");
    expect(await languageField()).toHaveFocus();
    expect(screen.getByLabelText("Your name")).toHaveValue("Ania");
    expect(screen.getByLabelText("Password")).toHaveValue(password);
    expect(screen.getByLabelText("Repeat password")).toHaveValue(password);
  });
});
