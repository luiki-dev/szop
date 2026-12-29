// What is tested: the page that confirms an address with the emailed token.
//
// Cases:
// - VerifyPage:
//   - NFR-3.4: a confirmation within 300 ms never shows Confirming your address
//   - NFR-4.8: the token leaves the address before the call
//   - makes the call once under StrictMode's double effect
//   - the first render, before any effect, is not Link not valid (and shows
//     nothing yet)
//   - shows the hourglass while the call runs
//   - ACC-2.1: verified goes to Lists, with the lists kept, and forgets the
//     address
//   - SHR-2.3: with an invitation saved, a confirmed address goes to /join with
//     it, over one the tab only looked at, and a refused one leaves it saved
//   - says only Welcome! when the lists were not kept
//   - says only Welcome! when the lists cannot be read, and goes to Lists with
//     Back not returning to /verify
//   - ACC-3.9: a spent link or a refused token shows Link not valid and signs
//     in no guest
//   - Cancel after Send a new link skips /verify and lands on Lists
//   - with no token, or after a reload without it, shows Link not valid with no
//     call
//   - a failed call (OP-149):
//     - a 500 [Internal server error] or no answer shows the hourglass state,
//       focused, and signs in no guest
//     - Try again repeats the call with the same token and goes on when
//       verified
//     - Try again shows Confirming while it runs, then Link not valid if
//       refused

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createMemoryRouter, MemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRoutes } from "../routes.tsx";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { VerifyPage } from "./verify-page.tsx";
import {
  registeredAddress,
  saveRegisteredAddress,
} from "./registered-address.ts";
import { Toasts } from "../shell/toasts.tsx";
import { joinSaved, saveJoin } from "../sharing/join-token.ts";

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

// Records each call to verify and answers it; `guest` records a guest's
// sign-in, which an error must never cause.
function stubVerify(answer: () => Response | Promise<Response>) {
  const seen = {
    urls: [] as string[],
    addressAtCall: [] as string[],
    signIns: 0,
  };
  server.use(
    http.get("/api/auth/verify-email", ({ request }) => {
      seen.urls.push(request.url);
      seen.addressAtCall.push(
        window.location.pathname + window.location.search,
      );
      return answer();
    }),
    http.post("/api/auth/sign-in/anonymous", () => {
      seen.signIns += 1;
      return HttpResponse.json({});
    }),
  );
  return seen;
}

describe("VerifyPage", () => {
  it("NFR-3.4: a confirmation within 300 ms never shows Confirming your address", async () => {
    stubVerify(() => HttpResponse.json({ verified: true }));
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    window.history.replaceState(null, "", "/verify?token=abc");
    const router = await renderApp("/verify?token=abc");
    const seen = vi.fn();
    const watcher = new MutationObserver(() => {
      if (screen.queryByText("Confirming your address…")) seen();
    });
    watcher.observe(document.body, { childList: true, subtree: true });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    watcher.disconnect();
    expect(seen).not.toHaveBeenCalled();
    expect(
      screen.queryByText("Confirming your address…"),
    ).not.toBeInTheDocument();
  });

  it("NFR-4.8: the token leaves the address before the call", async () => {
    const seen = stubVerify(() => HttpResponse.json({ verified: true }));
    window.history.replaceState(null, "", "/verify?token=abc");
    await renderApp("/verify?token=abc");

    await waitFor(() => {
      expect(seen.urls).toHaveLength(1);
    });
    expect(seen.urls[0]).toContain("token=abc");
    expect(seen.addressAtCall).toEqual(["/verify"]);
  });

  it("makes the call once under StrictMode's double effect", async () => {
    const seen = stubVerify(() => HttpResponse.json({ verified: true }));
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    const strictClient = new QueryClient();
    render(
      <StrictMode>
        <QueryClientProvider client={strictClient}>
          <RouterProvider
            router={createMemoryRouter(createRoutes(strictClient), {
              initialEntries: ["/verify?token=abc"],
            })}
          />
          <Toasts />
        </QueryClientProvider>
      </StrictMode>,
    );

    expect(await screen.findByText("Welcome!")).toBeVisible();
    expect(seen.urls).toHaveLength(1);
  });

  it("the first render, before any effect, is not Link not valid (and shows nothing yet)", () => {
    const html = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/verify?token=abc"]}>
          <VerifyPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(html).not.toContain("Confirming your address…");
    expect(html).not.toContain("Link not valid");
  });

  it("shows the hourglass while the call runs", async () => {
    stubVerify(() => new Promise<Response>(() => undefined));
    await renderApp("/verify?token=abc");

    expect(await screen.findByText("Confirming your address…")).toBeVisible();
    expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
  });

  it("SHR-2.3: with an invitation saved, a confirmed address goes to /join", async () => {
    const asked: (string | null)[] = [];
    const see = ({ request }: { request: Request }) => {
      asked.push(new URL(request.url).searchParams.get("token"));
    };
    // The tab only looked at another link.
    sessionStorage.setItem("szop.join", "other");
    const confirmed = Promise.withResolvers<Response>();
    stubVerify(() => confirmed.promise);
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    server.use(
      http.get("/api/join", (info) => {
        see(info);
        return new HttpResponse(null, { status: 500 });
      }),
    );
    saveJoin("abc");
    window.history.replaceState(null, "", "/verify?token=abc");
    const router = await renderApp("/verify?token=abc");
    const visited: string[] = [];
    router.subscribe((state) => visited.push(state.location.pathname));
    confirmed.resolve(HttpResponse.json({ verified: true }));

    await waitFor(() => {
      expect(visited).toContain("/join");
    });
    await screen.findByRole("heading", {
      name: "The invitation didn't open.",
    });
    expect(asked).toEqual(["abc"]);
    expect(visited).not.toContain("/");
  });

  it("SHR-2.3: a refused confirmation leaves the invitation saved", async () => {
    stubVerify(() => new HttpResponse(null, { status: 401 }));
    saveJoin("abc");
    window.history.replaceState(null, "", "/verify?token=abc");
    await renderApp("/verify?token=abc");

    await screen.findByRole("heading", { name: "Link not valid" });
    expect(joinSaved()).toBe(true);
  });

  it("ACC-2.1: verified goes to Lists, with the lists kept, and forgets the address", async () => {
    saveRegisteredAddress("ania@example.com");
    stubVerify(() => HttpResponse.json({ verified: true }));
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: true }),
      ),
    );
    const router = await renderApp("/verify?token=abc");

    expect(
      await screen.findByText("Welcome! Your lists are in your account now."),
    ).toBeVisible();
    // The move to Lists waits for its data.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(registeredAddress()).toBeNull();
  });

  it("says only Welcome! when the lists were not kept", async () => {
    stubVerify(() => HttpResponse.json({ verified: true }));
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({ lists: [], hasWorkspace: false }),
      ),
    );
    await renderApp("/verify?token=abc");

    expect(await screen.findByText("Welcome!")).toBeVisible();
  });

  it("says only Welcome! when the lists cannot be read, and goes to Lists with Back not returning to /verify", async () => {
    stubVerify(() => HttpResponse.json({ verified: true }));
    server.use(
      http.get("/api/lists", () => new HttpResponse(null, { status: 500 })),
    );
    const router = await renderApp("/verify?token=abc");

    expect(await screen.findByText("Welcome!")).toBeVisible();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it.each([
    ["a spent link", () => HttpResponse.json({ verified: false })],
    [
      "a refused token",
      () =>
        HttpResponse.json(
          { code: "TOKEN_EXPIRED", message: "x" },
          { status: 401 },
        ),
    ],
  ])(
    "ACC-3.9: %s shows Link not valid and signs in no guest",
    async (_, answer) => {
      const seen = stubVerify(answer);
      await renderApp("/verify?token=abc");

      expect(await screen.findByText("Link not valid")).toBeVisible();
      expect(
        screen.getByRole("link", { name: "Send a new link" }),
      ).toHaveAttribute("href", "/register/resend");
      expect(screen.getByText("Already confirmed your address?")).toBeVisible();
      expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
        "href",
        "/login",
      );
      expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
      expect(seen.signIns).toBe(0);
    },
  );

  it("Cancel after Send a new link skips /verify and lands on Lists", async () => {
    stubVerify(() => HttpResponse.json({ verified: true }));
    const user = userEvent.setup();
    const router = await renderApp("/");
    await router.navigate("/verify");

    await user.click(
      await screen.findByRole("link", { name: "Send a new link" }),
    );
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(router.state.location.pathname).toBe("/");
  });

  it("with no token, or after a reload without it, shows Link not valid with no call", async () => {
    const seen = stubVerify(() => HttpResponse.json({ verified: true }));
    await renderApp("/verify");

    expect(await screen.findByText("Link not valid")).toBeVisible();
    expect(seen.urls).toEqual([]);
  });

  describe("a failed call (OP-149)", () => {
    const failing = [
      ["a 500", () => new HttpResponse(null, { status: 500 })],
      ["no answer", () => HttpResponse.error()],
    ] as const;

    it.each(failing)(
      "%s shows the hourglass state, focused, and signs in no guest",
      async (_, answer) => {
        const seen = stubVerify(answer);
        await renderApp("/verify?token=abc");

        const heading = await screen.findByRole("heading", {
          name: "Your address isn't confirmed yet.",
        });
        await waitFor(() => {
          expect(heading).toHaveFocus();
        });
        expect(heading).toHaveAttribute("tabindex", "-1");
        expect(screen.getByRole("alert")).toHaveTextContent(
          "We couldn't reach Szop. Check your connection and try again.",
        );
        expect(screen.getByRole("alert")).toContainElement(heading);
        expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
        expect(
          screen.getByText(
            "Your link still works: you can also open it from the email again.",
          ),
        ).toBeVisible();
        expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
        expect(screen.queryByText("Link not valid")).toBeNull();
        expect(seen.signIns).toBe(0);
        expect(window.location.search).toBe("");
      },
    );

    it("Try again repeats the call with the same token and goes on when verified", async () => {
      let calls = 0;
      const seen = stubVerify(() =>
        ++calls === 1
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({ verified: true }),
      );
      server.use(
        http.get("/api/lists", () =>
          HttpResponse.json({ lists: [], hasWorkspace: false }),
        ),
      );
      const router = await renderApp("/verify?token=abc");

      await userEvent.click(
        await screen.findByRole("button", { name: "Try again" }),
      );

      expect(await screen.findByText("Welcome!")).toBeVisible();
      expect(router.state.location.pathname).toBe("/");
      expect(seen.urls).toHaveLength(2);
      expect(seen.urls[1]).toBe(seen.urls[0]);
      expect(seen.addressAtCall).toEqual(["/verify", "/verify"]);
    });

    it("Try again shows Confirming while it runs, then Link not valid if refused", async () => {
      let calls = 0;
      let release = () => undefined;
      stubVerify(() => {
        if (++calls === 1) return new HttpResponse(null, { status: 500 });
        return new Promise<Response>((resolve) => {
          release = () => {
            resolve(
              HttpResponse.json({ code: "TOKEN_EXPIRED" }, { status: 401 }),
            );
          };
        });
      });
      await renderApp("/verify?token=abc");
      const retry = await screen.findByRole("button", { name: "Try again" });
      // Long enough that a wait counted from the first load would be shown.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
      });

      await userEvent.click(retry);

      // NFR-3.4: a second wait counts its own 300 ms.
      expect(screen.queryByText("Confirming your address…")).toBeNull();
      expect(await screen.findByText("Confirming your address…")).toBeVisible();
      release();
      expect(await screen.findByText("Link not valid")).toBeVisible();
    });
  });
});
