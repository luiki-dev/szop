// What is tested: the Log in page, opened through the real routes with the
// API's answers replaced.
//
// Cases:
// - LoginPage:
//   - NFR-3.4: a login with guest lists goes straight to /import, not through
//     Lists
//   - ACC-3.1: the form logs in, resets the cache and goes to Lists with no
//     toast
//   - ACC-3.2: a refused login shows one message, keeps the email and clears
//     the password
//   - ACC-3.11: an unverified account shows "Confirm your address first" and
//     sends the link again
//   - LIM-4.8: a resend answered 429 [Too many requests] or 503 [Service
//     unavailable] shows its text, and Send again stays active
//   - ACC-3.11: a failed resend shows the error on this state
//   - a 500 [Internal server error], a 429 [Too many requests] or a 503
//     [Service unavailable] keeps the form filled and says so
//   - a network failure keeps today's text, and Send the link again too
//   - a network failure on Send the link again keeps today's text
//   - a timeout says it could not reach the server
//   - ACC-2.11: /login?confirmed keeps the notice and fills the email from the
//     saved address
//   - ACC-2.11: /login?confirmed ends the converted guest's session, a login
//     waits for that, and a new guest's session stays
//   - no notice without ?confirmed
//   - ACC-3.8: /login?ended says the user was logged out, and only there
//   - an account's session goes to Lists, replaced
//   - a guest's session shows the form
//   - a converted guest (guest_converted everywhere) still sees the form
//   - NFR-3.4: a session that is slow to load shows the card skeleton, then the
//     form
//   - sends the address trimmed
//   - ACC-3.11: shows, sends again and saves the address trimmed
//   - shows an email error on leaving the field, and takes it away once the
//     value is valid
//   - OP-166: leaving the empty password shows no error
//   - an invalid email, or an email with no password, makes no call and says
//     why
//   - makes Log in busy while the request is pending, ignores a second click,
//     and takes the old failure away
//   - ACC-3.11: makes Send the link again busy while pending, clears the old
//     failure, and enables it after a failure
//   - stops the browser's own form submission
//   - offers an account's creation after a space
//   - checks the fields and makes no call
//   - Cancel goes to the page the journey began from
//   - Cancel goes to the last page visited inside the app, not the first
//   - Cancel from a list page comes back to it with its search
//   - Cancel on /login?confirmed, opened directly, goes to Lists
//   - OP-166: a cleared field loses its error, leaving it empty shows none,
//     and Log in shows it
//   - ACC-3.3: /login?reset says the password was changed, and only there
//   - SHR-2.3: with an invitation saved, a login goes to /join with it, even
//     with guest lists or a tab that looked at another one, and so does an
//     account's session opening the page

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse, type JsonBodyType } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { timeLimit } from "../api/client.ts";
import { createRoutes } from "../routes.tsx";
import { saveJoin } from "../sharing/join-token.ts";
import * as toasts from "../shell/toasts.tsx";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import {
  registeredAddress,
  saveRegisteredAddress,
} from "./registered-address.ts";

const notice =
  "Your address was confirmed in another browser. Log in here to see your lists.";
const password = "a long enough phrase";

beforeEach(() => {
  localStorage.clear();
});

function captureSignIn(status = 200, body: JsonBodyType = { token: "t" }) {
  const bodies: unknown[] = [];
  server.use(
    http.post("/api/auth/sign-in/email", async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(body, { status });
    }),
  );
  return bodies;
}

async function fill(
  user: ReturnType<typeof userEvent.setup>,
  email = "ania@example.com",
) {
  await user.type(await screen.findByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
}

const submit = () => screen.getByRole("button", { name: "Log in" });

describe("LoginPage", () => {
  it("NFR-3.4: a login with guest lists goes straight to /import, not through Lists", async () => {
    const user = userEvent.setup();
    const signIns = captureSignIn();
    let asked = 0;
    server.use(
      // The account's session answers before the question about guest lists.
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: {
            name: "Ania",
            email: "ania@example.com",
            isAnonymous: signIns.length === 0,
          },
        }),
      ),
      http.get("/api/import", async () => {
        asked += 1;
        await delay(100);
        return HttpResponse.json({
          lists: [
            {
              id: "0198a000-0000-7000-8000-000000000001",
              name: "Guest list",
              itemCount: 1,
            },
          ],
          ownProductCount: 0,
          ownCategoryCount: 0,
          ownUnitCount: 0,
          templates: [],
          ownOrderCount: 0,
        });
      }),
    );
    saveRegisteredAddress("ania@example.com");
    const router = await renderApp("/login?confirmed");
    const visited: string[] = [];
    router.subscribe((state) => visited.push(state.location.pathname));

    await user.type(await screen.findByLabelText("Password"), password);
    await user.click(submit());

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    expect(visited).not.toContain("/");
    // The login's own question is the answer /import draws from: asked once.
    expect(await screen.findByText("Guest list")).toBeVisible();
    expect(asked).toBe(1);
  });

  it("ACC-3.1: the form logs in, resets the cache and goes to Lists with no toast", async () => {
    const user = userEvent.setup();
    const bodies = captureSignIn();
    saveRegisteredAddress("ania@example.com");
    const client = new QueryClient();
    const reset = vi.spyOn(client, "resetQueries");
    const added = vi.spyOn(toasts.toastManager, "add");
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: ["/catalog", "/login"],
      initialIndex: 1,
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { name: "Log in" }),
    ).toBeVisible();
    expect(
      await screen.findByRole("button", { name: "Show password" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Create account" }),
    ).toHaveAttribute("href", "/register");
    expect(screen.queryByText("Forgot your password?")).toBeNull();
    expect(
      screen.queryByText("Logging in comes with the next update."),
    ).toBeNull();

    await fill(user);
    await user.click(submit());

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(bodies).toEqual([{ email: "ania@example.com", password }]);
    expect(reset).toHaveBeenCalled();
    expect(registeredAddress()).toBeNull();
    expect(added).not.toHaveBeenCalled();
    // replaced: Back does not return to /login
    await router.navigate(-1);
    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("ACC-3.2: a refused login shows one message, keeps the email and clears the password", async () => {
    const user = userEvent.setup();
    captureSignIn(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "x" });
    await renderApp("/login");

    await fill(user);
    await user.click(submit());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Wrong email or password.");
    expect(alert).toHaveAttribute("tabindex", "-1");
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText("Email")).toHaveValue("ania@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it('ACC-3.11: an unverified account shows "Confirm your address first" and sends the link again', async () => {
    const user = userEvent.setup();
    captureSignIn(403, { code: "EMAIL_NOT_VERIFIED", message: "x" });
    const resent: unknown[] = [];
    server.use(
      http.post("/api/registration/resend", async ({ request }) => {
        resent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const router = await renderApp("/login");

    await fill(user);
    await user.click(submit());

    const banner = await screen.findByText(/Confirm your address first/);
    expect(banner).toBeVisible();
    // The focus moves in an effect, which under load runs after findByText.
    await waitFor(() => {
      expect(banner).toHaveFocus();
    });
    expect(banner).toHaveAttribute("tabindex", "-1");
    expect(banner.textContent).toBe(
      "Confirm your address first. Open the link we sent to ania@example.com.",
    );
    expect(banner).toHaveClass("bg-warning", "text-warning-foreground");
    expect(screen.getByText("ania@example.com")).toBeVisible();
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: "Send the link again" }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
    expect(resent).toEqual([{ email: "ania@example.com" }]);
    expect(registeredAddress()).toBe("ania@example.com");
  });

  it.each([
    [
      429,
      "too_many_requests",
      "Too many tries. Try again in 3 minutes.",
      "Too many tries. Try again in 3 minutes.",
    ],
    [
      503,
      "service_unavailable",
      "x",
      "The link wasn't sent. Try again in a few minutes.",
    ],
  ])(
    "LIM-4.8: a resend answered %i shows its text, and Send again stays active",
    async (status, code, message, shown) => {
      const user = userEvent.setup();
      captureSignIn(403, { code: "EMAIL_NOT_VERIFIED", message: "x" });
      server.use(
        http.post("/api/registration/resend", () =>
          HttpResponse.json({ error: { code, message } }, { status }),
        ),
      );
      await renderApp("/login");
      await fill(user);
      await user.click(submit());
      await user.click(
        await screen.findByRole("button", { name: "Send the link again" }),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(shown);
      expect(
        screen.getByRole("button", { name: "Send the link again" }),
      ).toBeEnabled();
    },
  );

  it("ACC-3.11: a failed resend shows the error on this state", async () => {
    const user = userEvent.setup();
    captureSignIn(403, { code: "EMAIL_NOT_VERIFIED", message: "x" });
    server.use(
      http.post("/api/registration/resend", () =>
        HttpResponse.json({ message: "no" }, { status: 429 }),
      ),
    );
    const router = await renderApp("/login");

    await fill(user);
    await user.click(submit());
    await user.click(
      await screen.findByRole("button", { name: "Send the link again" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The link wasn't sent. Wait a minute and try again.",
    );
    expect(router.state.location.pathname).toBe("/login");
  });

  it.each([
    ["a 500", 500, "Couldn't log in. Check your connection and try again."],
    ["a 429", 429, "Too many tries. Try again in 12 minutes."],
    [
      "a 503",
      503,
      "Logging in isn't working right now. Try again in a few minutes.",
    ],
  ])("%s keeps the form filled and says so", async (_, status, message) => {
    const user = userEvent.setup();
    captureSignIn(
      status,
      status === 429
        ? { error: { code: "too_many_requests", message } }
        : status === 503
          ? { error: { code: "service_unavailable", message: "x" } }
          : { message: "x" },
    );
    await renderApp("/login");

    await fill(user);
    await user.click(submit());

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(message);
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText("Email")).toHaveValue("ania@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue(password);
  });

  it("a network failure keeps today's text, and Send the link again too", async () => {
    const user = userEvent.setup();
    server.use(
      http.post("/api/auth/sign-in/email", () => HttpResponse.error()),
    );
    await renderApp("/login");
    await fill(user);
    await user.click(submit());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't log in. Check your connection and try again.",
    );
  });

  it("a network failure on Send the link again keeps today's text", async () => {
    const user = userEvent.setup();
    captureSignIn(403, { code: "EMAIL_NOT_VERIFIED", message: "x" });
    server.use(
      http.post("/api/registration/resend", () => HttpResponse.error()),
    );
    await renderApp("/login");
    await fill(user);
    await user.click(submit());
    await user.click(
      await screen.findByRole("button", { name: "Send the link again" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The link wasn't sent. Wait a minute and try again.",
    );
  });

  it("a timeout says it could not reach the server", async () => {
    let reached = () => {};
    const posting = new Promise<void>((resolve) => {
      reached = resolve;
    });
    server.use(
      http.post("/api/auth/sign-in/email", () => {
        reached();
        return delay("infinite");
      }),
    );
    const user = userEvent.setup({ delay: null });
    await renderApp("/login");
    await fill(user);

    // Only now, so the deadline of the click's request is the faked one.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      // Not awaited: Testing Library's own wait uses the faked setTimeout.
      void user.click(submit());
      // get-session has answered and the POST hangs: the deadline that fires
      // is the POST's.
      await posting;
      await vi.advanceTimersByTimeAsync(timeLimit);
    } finally {
      vi.useRealTimers();
    }

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Couldn't log in. Check your connection and try again.",
    );
    expect(alert).toHaveFocus();
  });

  it("ACC-2.11: /login?confirmed keeps the notice and fills the email from the saved address", async () => {
    saveRegisteredAddress("ania@example.com");
    await renderApp("/login?confirmed");

    expect(await screen.findByText(notice)).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveValue("ania@example.com");
  });

  it("no notice without ?confirmed", async () => {
    await renderApp("/login");

    await screen.findByLabelText("Email");
    expect(screen.queryByText(notice)).toBeNull();
  });

  it("an account's session goes to Lists, replaced", async () => {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Ania", email: "a@b.co", isAnonymous: false },
        }),
      ),
    );
    const router = await renderApp("/login", ["/catalog"]);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    await router.navigate(-1);
    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("a guest's session shows the form", async () => {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Guest", email: "g@x.co", isAnonymous: true },
        }),
      ),
    );
    await renderApp("/login");

    expect(await screen.findByLabelText("Email")).toBeVisible();
  });

  it("ACC-3.8: /login?ended says the user was logged out", async () => {
    await renderApp("/login?ended");

    expect(await screen.findByRole("status")).toHaveTextContent(
      "You were logged out. Log in again.",
    );
  });

  it("no message about a log out without ?ended", async () => {
    await renderApp("/login");

    await screen.findByLabelText("Email");
    expect(
      screen.queryByText("You were logged out. Log in again."),
    ).not.toBeInTheDocument();
  });

  it("a converted guest (guest_converted everywhere) still sees the form", async () => {
    const converted = {
      error: { code: "guest_converted", message: "Log in again." },
    };
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json(converted, { status: 401 }),
      ),
      http.get("/api/lists", () =>
        HttpResponse.json(converted, { status: 401 }),
      ),
    );
    const router = await renderApp("/login");

    expect(await screen.findByLabelText("Email")).toBeVisible();
    expect(router.state.location.pathname).toBe("/login");
  });

  // The session's end, held until `release`.
  const captureSignOut = () => {
    const calls: string[] = [];
    let release: () => void = () => undefined;
    server.use(
      http.post("/api/auth/sign-out", async () => {
        calls.push("sign-out");
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        calls.push("signed out");
        return HttpResponse.json({ success: true });
      }),
      http.post("/api/auth/sign-in/email", () => {
        calls.push("sign-in");
        return HttpResponse.json({ token: "t" });
      }),
    );
    return {
      calls,
      release: () => {
        release();
      },
    };
  };
  const answerLists = (status: number, body: JsonBodyType) => {
    server.use(
      http.get("/api/lists", () => HttpResponse.json(body, { status })),
    );
  };

  it("ACC-2.11: /login?confirmed ends the converted guest's session, and a login waits for that", async () => {
    const user = userEvent.setup();
    answerLists(401, { error: { code: "guest_converted", message: "x" } });
    const { calls, release } = captureSignOut();
    await renderApp("/login?confirmed");
    await waitFor(() => {
      expect(calls).toEqual(["sign-out"]);
    });
    expect(screen.getByText(notice)).toBeVisible();

    await fill(user);
    await user.click(submit());
    // Time enough for a login that does not wait.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual(["sign-out"]);
    release();
    await waitFor(() => {
      expect(calls).toEqual(["sign-out", "signed out", "sign-in"]);
    });
  });

  it.each([
    ["a new guest's lists", 200, { lists: [] }],
    [
      "another refusal",
      401,
      { error: { code: "unauthenticated", message: "x" } },
    ],
  ])(
    "ACC-2.11: /login?confirmed keeps the session on %s",
    async (_what, status, body) => {
      const user = userEvent.setup();
      answerLists(status, body);
      const { calls } = captureSignOut();
      await renderApp("/login?confirmed");
      await fill(user);
      await user.click(submit());
      await waitFor(() => {
        expect(calls).toEqual(["sign-in"]);
      });
    },
  );

  it("NFR-3.4: a session that is slow to load shows the card skeleton, then the form", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/auth/get-session", async () => {
        await gate;
        return HttpResponse.json(null);
      }),
    );
    await renderApp("/login", [], true);

    expect(await screen.findByTestId("skeleton-card")).toBeVisible();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();

    release();
    expect(await screen.findByLabelText("Email")).toBeVisible();
  });

  // The email input drops surrounding spaces as the user types, so only an
  // address kept with them (the saved one) reaches the form untrimmed.
  it("sends the address trimmed", async () => {
    const user = userEvent.setup();
    const bodies = captureSignIn();
    saveRegisteredAddress("  Ada@Example.com  ");
    await renderApp("/login?confirmed");
    await user.type(await screen.findByLabelText("Password"), password);

    await user.click(submit());

    await waitFor(() => {
      expect(bodies).toEqual([{ email: "Ada@Example.com", password }]);
    });
  });

  it("ACC-3.11: shows, sends again and saves the address trimmed", async () => {
    const user = userEvent.setup();
    captureSignIn(403, { code: "EMAIL_NOT_VERIFIED", message: "x" });
    const resent: unknown[] = [];
    server.use(
      http.post("/api/registration/resend", async ({ request }) => {
        resent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    saveRegisteredAddress("  ada@example.com  ");
    const router = await renderApp("/login?confirmed");
    await user.type(await screen.findByLabelText("Password"), password);
    await user.click(submit());

    const banner = await screen.findByText(/Confirm your address first/);
    expect(banner.querySelector("b")?.textContent).toBe("ada@example.com");
    await user.click(
      screen.getByRole("button", { name: "Send the link again" }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
    expect(resent).toEqual([{ email: "ada@example.com" }]);
    expect(registeredAddress()).toBe("ada@example.com");
  });

  it("shows an email error on leaving the field, and takes it away once the value is valid", async () => {
    const user = userEvent.setup();
    await renderApp("/login");
    const email = await screen.findByLabelText("Email");

    await user.type(email, "an");
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    await user.tab();
    expect(screen.getByText("Enter a valid email address.")).toBeVisible();
    await user.type(email, "ia@example.com");

    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    expect(email).toBeVisible();
    expect(email).not.toBeInvalid();
  });

  it("OP-166: leaving the empty password shows no error", async () => {
    const user = userEvent.setup();
    await renderApp("/login");
    const field = await screen.findByLabelText("Password");

    await user.type(field, "x");
    await user.clear(field);
    await user.tab();

    expect(screen.queryByText("Enter your password.")).toBeNull();
    // Still rendered: a throw while checking would unmount the page.
    expect(field).toBeVisible();
    expect(field).not.toBeInvalid();
  });

  it.each([
    [
      "an invalid email and a password",
      "ania",
      password,
      "Enter a valid email address.",
    ],
    [
      "an email and no password",
      "ania@example.com",
      "",
      "Enter your password.",
    ],
  ])("%s makes no call and says why", async (_, email, secret, message) => {
    const user = userEvent.setup();
    const bodies = captureSignIn();
    await renderApp("/login");
    await user.type(await screen.findByLabelText("Email"), email);
    if (secret) await user.type(screen.getByLabelText("Password"), secret);

    await user.click(submit());

    expect(screen.getByText(message)).toBeVisible();
    expect(bodies).toEqual([]);
  });

  it("makes Log in busy while the request is pending, ignores a second click, and takes the old failure away", async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.post("/api/auth/sign-in/email", () =>
        ++calls === 1
          ? HttpResponse.json({ message: "x" }, { status: 500 })
          : delay("infinite"),
      ),
    );
    await renderApp("/login");
    await fill(user);
    await user.click(submit());
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(submit()).toBeEnabled();

    await user.click(submit());

    await waitFor(() => {
      expect(submit()).toHaveAttribute("aria-busy", "true");
    });
    await user.click(submit());
    expect(calls).toBe(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("ACC-3.11: makes Send the link again busy while pending, clears the old failure, and enables it after a failure", async () => {
    const user = userEvent.setup();
    captureSignIn(403, { code: "EMAIL_NOT_VERIFIED", message: "x" });
    let calls = 0;
    let release = () => {};
    server.use(
      http.post("/api/registration/resend", () => {
        if (++calls === 1) return HttpResponse.json({}, { status: 429 });
        return new Promise<Response>((resolve) => {
          release = () => {
            resolve(HttpResponse.json({}, { status: 429 }));
          };
        });
      }),
    );
    await renderApp("/login");
    await fill(user);
    await user.click(submit());
    const again = await screen.findByRole("button", {
      name: "Send the link again",
    });
    await user.click(again);
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(again).toBeEnabled();

    await user.click(again);

    await waitFor(() => {
      expect(again).toHaveAttribute("aria-busy", "true");
    });
    await user.click(again);
    expect(calls).toBe(2);
    expect(screen.queryByRole("alert")).toBeNull();
    release();
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(again).toBeEnabled();
  });

  it("stops the browser's own form submission", async () => {
    await renderApp("/login");
    const form = (await screen.findByLabelText("Email")).closest("form");

    // dispatchEvent answers false when a listener called preventDefault.
    expect(fireEvent.submit(form as HTMLFormElement)).toBe(false);
  });

  it("offers an account's creation after a space", async () => {
    await renderApp("/login");

    const link = await screen.findByRole("link", { name: "Create account" });

    expect(link.parentElement?.textContent).toBe("No account? Create account");
  });

  it("checks the fields and makes no call", async () => {
    const user = userEvent.setup();
    const bodies = captureSignIn();
    await renderApp("/login");

    await user.click(await screen.findByRole("button", { name: "Log in" }));
    expect(screen.getByText("Enter an email address.")).toBeVisible();
    expect(screen.getByText("Enter your password.")).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveFocus();

    await user.type(screen.getByLabelText("Email"), "ania");
    await user.click(submit());
    expect(screen.getByText("Enter a valid email address.")).toBeVisible();
    expect(bodies).toEqual([]);
  });

  it("Cancel goes to the page the journey began from", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/catalog");
    await screen.findByRole("heading", { name: "Catalog" });
    await router.navigate("/login");

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("Cancel goes to the last page visited inside the app, not the first", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/");
    await router.navigate("/catalog");
    await screen.findByRole("heading", { name: "Catalog" });
    await router.navigate("/login");

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("Cancel from a list page comes back to it with its search", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/lists/x?foo=1");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/lists/x");
    });
    await router.navigate("/login");

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(router.state.location.pathname).toBe("/lists/x");
    expect(router.state.location.search).toBe("?foo=1");
  });

  it("Cancel on /login?confirmed, opened directly, goes to Lists", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/login?confirmed");

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(router.state.location.pathname).toBe("/");
  });

  it("OP-166: a cleared field loses its error, leaving it empty shows none, and Log in shows it", async () => {
    const user = userEvent.setup();
    await renderApp("/login");
    const field = await screen.findByLabelText("Email");
    await user.type(field, "ania");
    await user.tab();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await user.clear(field);
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.tab();
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(field).toHaveAttribute("aria-invalid", "true");
  });

  it("ACC-3.3: /login?reset says the password was changed, and only there", async () => {
    const changed = "Your password was changed. Log in with the new one.";
    const router = await renderApp("/login?reset");
    expect(await screen.findByText(changed)).toBeVisible();
    await act(() => router.navigate("/login"));
    expect(screen.queryByText(changed)).toBeNull();
  });

  it("SHR-2.3: with an invitation saved, a login goes to /join, even with guest lists", async () => {
    const asked: (string | null)[] = [];
    const see = ({ request }: { request: Request }) => {
      asked.push(new URL(request.url).searchParams.get("token"));
    };
    // The tab only looked at another link.
    sessionStorage.setItem("szop.join", "other");
    const user = userEvent.setup();
    captureSignIn();
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json(null)),
      http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
    );
    server.use(
      http.get("/api/join", (info) => {
        see(info);
        return new HttpResponse(null, { status: 500 });
      }),
    );
    saveJoin("abc");
    const router = await renderApp("/login");
    const visited: string[] = [];
    router.subscribe((state) => visited.push(state.location.pathname));

    await fill(user);
    await user.click(submit());

    await waitFor(() => {
      expect(visited).toContain("/join");
    });
    // The page asks what the invitation gives, and gets no answer.
    await screen.findByRole("heading", {
      name: "The invitation didn't open.",
    });
    expect(asked).toEqual(["abc"]);
    expect(visited).not.toContain("/");
  });

  it("SHR-2.3: with an invitation saved, an account's session opening /login goes to /join", async () => {
    const asked: (string | null)[] = [];
    const see = ({ request }: { request: Request }) => {
      asked.push(new URL(request.url).searchParams.get("token"));
    };
    // The tab only looked at another link.
    sessionStorage.setItem("szop.join", "other");
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Ania", email: "a@example.com", isAnonymous: false },
        }),
      ),
      http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
      http.get("/api/join", (info) => {
        see(info);
        return HttpResponse.json(
          { error: { code: "list_full", message: "Full." } },
          { status: 409 },
        );
      }),
    );
    saveJoin("abc");
    const router = await renderApp("/login");

    expect(
      await screen.findByRole("heading", {
        name: "There's no room left on this list",
      }),
    ).toBeVisible();
    expect(asked).toEqual(["abc"]);
    expect(router.state.location.pathname).toBe("/join");
  });
});
