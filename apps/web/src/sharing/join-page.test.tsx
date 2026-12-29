// What is tested: the page at /join, where somebody with a link or an
// invitation lands.
//
// Cases:
// - /join:
//   - SHR-2.2: a visitor sees who shares which list and what the level allows,
//     and nothing is joined
//   - SHR-2.2: an editor's link says more, and an owner without a name is not
//     named
//   - SHR-2.2: Join as a guest makes the session, joins with the name and
//     opens the list with a toast
//   - SHR-2.2: a name too long stays at the field
//   - SHR-2.2: an account joins at once, and Back does not return to /join
//   - SHR-2.2: a guest already on the list gets it with no page and no toast
//   - SHR-2.3: with a guest's own lists the import question comes right after
//     joining
//   - SHR-2.3: Log in and Create account keep the token in the browser, by the
//     page, by the menu and by the keys
//   - SHR-2.2: after a login and the joining, Back shows Lists
//   - a tab that has joined opens Lists for /join with no token
//   - NFR-4.8: the token is out of the address before the first request
//   - a dead link, at the preview or at the joining, forgets the token
//   - with no token the link is dead, with no request
//   - a full list keeps the token
//   - a dead link or a full list met at the joining takes the focus
//   - a joining leaves the token in neither storage
//   - without an answer it offers to try again, and repeats what failed
//   - a guest's failed joining stays on the form with the reason
//   - a session that ended at the joining asks who is here, and offers Log in
//   - a second joining does not start while one runs, nor after a login in
//     another tab
//   - a second ended session offers Log in and keeps the token
//   - an account's refused joining says the server's reason
//   - ACC-3.8: an ended account's session sees the visitor's page
//   - a converted guest keeps the token for after the login

import { act, screen, waitFor, within } from "@testing-library/react";
import { focusManager } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { desktopQuery } from "../shell/use-media-query.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import {
  clearJoin,
  joinSaved,
  readJoinAddress,
  saveJoin,
} from "./join-token.ts";

const listId = "0198a000-0000-7000-8000-000000000001";
const account = {
  user: { name: "Ola", email: "ola@example.com", isAnonymous: false },
};
const guest = {
  user: { name: "Guest", email: "g@example.com", isAnonymous: true },
};
const preview = {
  listName: "Presents",
  sharedBy: "Ada",
  role: "shopper",
  member: false,
};

afterEach(() => {
  clearJoin();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

const refuse = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: "Refused." } }, { status });

// The fake API: who is here, what the preview says and what joining answers.
function stub({
  session = null as typeof account | null,
  get = () => HttpResponse.json(preview) as Response,
  post = () => HttpResponse.json({ listId }) as Response | Promise<Response>,
} = {}) {
  const seen = {
    previews: 0,
    joins: [] as unknown[],
    signIns: 0,
    addresses: [] as string[],
    session,
  };
  const address = () => {
    seen.addresses.push(window.location.pathname + window.location.search);
  };
  server.use(
    http.get("/api/auth/get-session", () => {
      address();
      return HttpResponse.json(seen.session);
    }),
    http.post("/api/auth/sign-in/anonymous", () => {
      seen.signIns += 1;
      seen.session = guest;
      return HttpResponse.json({});
    }),
    http.get("/api/join", () => {
      address();
      seen.previews += 1;
      return get();
    }),
    http.post("/api/join", async ({ request }) => {
      seen.joins.push(await request.json());
      return post();
    }),
    http.get("/api/lists", () =>
      HttpResponse.json({ lists: [], hasWorkspace: false }),
    ),
    http.get(`/api/lists/${listId}`, () => refuse(404, "not_found")),
    http.get("/api/catalog", () => refuse(404, "not_found")),
    http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
  );
  return seen;
}

async function open(token = "abc") {
  window.history.replaceState(null, "", `/join?token=${token}`);
  readJoinAddress();
  return renderApp("/join");
}

const button = (name: string) => screen.findByRole("button", { name });
const heading = (name: string) => screen.findByRole("heading", { name });
// The one in the page, not the shell's account box.
const inPage = (role: string, name: string) =>
  within(screen.getByRole("main")).getByRole(role, { name });

// The router is at the list a moment before its page is drawn, and nobody goes
// on from a page they don't see yet. The fake API has no such list.
async function listDrawn(router: Awaited<ReturnType<typeof open>>) {
  expect(await heading("You no longer have access to this list")).toBeVisible();
  expect(router.state.location.pathname).toBe(`/lists/${listId}`);
}

describe("/join", () => {
  it("SHR-2.2: a visitor sees who shares which list and what the level allows, and nothing is joined", async () => {
    const seen = stub();
    await open();

    expect(
      await heading("Ada shares the list “Presents” with you"),
    ).toBeVisible();
    expect(
      screen.getByText("You can tick off items and write notes."),
    ).toBeVisible();
    expect(await button("Join as a guest")).toBeEnabled();
    expect(seen.joins).toEqual([]);
    expect(seen.signIns).toBe(0);
  });

  it("SHR-2.2: an editor's link says more, and an owner without a name is not named", async () => {
    stub({
      get: () =>
        HttpResponse.json({ ...preview, sharedBy: "", role: "editor" }),
    });
    await open();

    expect(
      await heading("The list “Presents” was shared with you"),
    ).toBeVisible();
    expect(
      screen.getByText(
        "You can add, change, delete and tick off items, and write notes.",
      ),
    ).toBeVisible();
  });

  it("SHR-2.2: Join as a guest makes the session, joins with the name and opens the list with a toast", async () => {
    const user = userEvent.setup();
    let asked = 0;
    const seen = stub({
      post: () =>
        asked++ === 0
          ? refuse(401, "unauthorized")
          : HttpResponse.json({ listId }),
    });
    const router = await open();

    await user.type(
      await screen.findByLabelText("Your name (optional)"),
      "  Jo {Enter}",
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(seen.signIns).toBe(1);
    expect(seen.joins).toHaveLength(2);
    expect(seen.joins[1]).toEqual({ token: "abc", name: "Jo" });
    expect(
      await screen.findByText("The list is now among your lists."),
    ).toBeVisible();
  });

  it("SHR-2.2: a name too long stays at the field", async () => {
    const user = userEvent.setup();
    const seen = stub();
    await open();

    const name = await screen.findByLabelText("Your name (optional)");
    await user.type(name, `${"a".repeat(51)}{Enter}`);

    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveFocus();
    expect(seen.joins).toEqual([]);
  });

  it("SHR-2.2: an account joins at once, and Back does not return to /join", async () => {
    const seen = stub({ session: account });
    window.history.replaceState(null, "", "/join?token=abc");
    readJoinAddress();
    const router = await renderApp("/join", ["/catalog"]);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(router.state.historyAction).toBe("REPLACE");
    expect(seen.joins).toEqual([{ token: "abc" }]);
    expect(
      screen.queryByRole("button", { name: "Join as a guest" }),
    ).not.toBeInTheDocument();
  });

  it("SHR-2.2: a guest already on the list gets it with no page and no toast", async () => {
    const seen = stub({
      session: guest,
      get: () => HttpResponse.json({ ...preview, member: true }),
    });
    const router = await open();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(seen.joins).toEqual([{ token: "abc" }]);
    expect(
      screen.queryByText("The list is now among your lists."),
    ).not.toBeInTheDocument();
  });

  it("SHR-2.3: with a guest's own lists the import question comes right after joining", async () => {
    stub({ session: account });
    server.use(
      http.get("/api/import", () =>
        HttpResponse.json({
          lists: [{ id: listId, name: "Weekly shop", itemCount: 3 }],
          ownProductCount: 0,
          ownCategoryCount: 0,
          ownUnitCount: 0,
          templates: [],
          ownOrderCount: 0,
        }),
      ),
    );
    const router = await open();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    expect(
      await screen.findByRole("heading", { name: "Lists in this browser" }),
    ).toBeVisible();
  });

  it.each([
    ["button", "Log in", "/login"],
    ["link", "Create account", "/register"],
  ])(
    "SHR-2.3: Log in and Create account keep the token in the browser (%s %s)",
    async (role, name, path) => {
      const user = userEvent.setup();
      stub();
      const router = await open();
      await button("Join as a guest");
      expect(joinSaved()).toBe(false);

      await user.click(inPage(role, name));

      await waitFor(() => {
        expect(router.state.location.pathname).toBe(path);
      });
      await waitFor(() => {
        expect(localStorage.getItem("szop.join")).toBe("abc");
      });
    },
  );

  it("NFR-4.8: the token is out of the address before the first request", async () => {
    const seen = stub();
    await open();
    await button("Join as a guest");

    expect(seen.addresses.length).toBeGreaterThan(1);
    expect(seen.addresses.filter((path) => path.includes("token"))).toEqual([]);
  });

  it.each(["preview", "joining"])(
    "a dead link, at the preview or at the joining, forgets the token (%s)",
    async (at) => {
      const user = userEvent.setup();
      const dead = () => refuse(404, "link_dead");
      stub(at === "preview" ? { get: dead } : { post: dead });
      await open();
      if (at === "joining") await user.click(await button("Join as a guest"));

      expect(await heading("This link no longer works")).toBeVisible();
      expect(screen.getByRole("link", { name: "Go to Szop" })).toHaveAttribute(
        "href",
        "/",
      );
      expect(sessionStorage.getItem("szop.join")).toBeNull();
    },
  );

  it("with no token the link is dead, with no request", async () => {
    const seen = stub();
    await renderApp("/join");

    expect(await heading("This link no longer works")).toBeVisible();
    expect(seen.previews).toBe(0);
  });

  it("a full list keeps the token", async () => {
    stub({ get: () => refuse(409, "list_full") });
    await open();

    expect(await heading("There's no room left on this list")).toBeVisible();
    expect(sessionStorage.getItem("szop.join")).toBe("abc");
  });

  it("without an answer it offers to try again, and repeats what failed", async () => {
    const user = userEvent.setup();
    let asked = 0;
    let joined = 0;
    const seen = stub({
      session: account,
      get: () =>
        asked++ === 0 ? refuse(500, "internal") : HttpResponse.json(preview),
      post: () =>
        joined++ === 0
          ? refuse(500, "internal")
          : HttpResponse.json({ listId }),
    });
    const router = await open();

    expect(await heading("The invitation didn't open.")).toHaveFocus();
    await user.click(await button("Try again"));
    // The preview came; now the joining failed.
    await waitFor(() => {
      expect(seen.joins).toHaveLength(1);
    });
    expect(await heading("The invitation didn't open.")).toBeVisible();
    await user.click(await button("Try again"));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
  });

  it("a guest's failed joining stays on the form with the reason", async () => {
    const user = userEvent.setup();
    stub({ post: () => refuse(500, "internal") });
    await open();

    const name = await screen.findByLabelText("Your name (optional)");
    await user.type(name, "Jo{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't reach Szop. Check your connection and try again.",
    );
    expect(name).toHaveValue("Jo");
    expect(await button("Join as a guest")).toBeEnabled();
  });

  it.each([
    ["nobody", null],
    ["an account", account],
  ])(
    "a session that ended at the joining asks who is here, and offers Log in (%s)",
    async (_who, after) => {
      const user = userEvent.setup();
      let joined = 0;
      const seen = stub({
        post: () => {
          if (joined++ > 0) return HttpResponse.json({ listId });
          seen.session = after;
          return refuse(401, "session_ended");
        },
      });
      const router = await open();
      await user.click(await button("Join as a guest"));

      if (after) {
        await waitFor(() => {
          expect(router.state.location.pathname).toBe(`/lists/${listId}`);
        });
        expect(seen.joins).toHaveLength(2);
        return;
      }
      expect(
        await screen.findByText("You were logged out. Log in again."),
      ).toBeVisible();
      expect(seen.joins).toHaveLength(1);
      await user.click(inPage("button", "Log in"));
      await waitFor(() => {
        expect(localStorage.getItem("szop.join")).toBe("abc");
      });
    },
  );

  it("a second joining does not start while one runs", async () => {
    const user = userEvent.setup();
    const seen = stub({
      post: async () => {
        await delay(100);
        return HttpResponse.json({ listId });
      },
    });
    const router = await open();

    const name = await screen.findByLabelText("Your name (optional)");
    await user.type(name, "{Enter}{Enter}");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(seen.joins).toHaveLength(1);
  });

  it("ACC-3.8: an ended account's session sees the visitor's page", async () => {
    localStorage.setItem("szop-account", "1");
    stub();
    await open();

    expect(await button("Join as a guest")).toBeVisible();
    expect(localStorage.getItem("szop-account")).toBeNull();
  });

  it("a converted guest keeps the token for after the login", async () => {
    const assign = vi.fn();
    stub({ post: () => refuse(401, "guest_converted") });
    const user = userEvent.setup();
    await open();
    await button("Join as a guest");
    vi.stubGlobal("location", {
      href: window.location.href,
      pathname: "/join",
      assign,
    });
    await user.click(await button("Join as a guest"));

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/login?confirmed");
    });
    vi.unstubAllGlobals();
    expect(localStorage.getItem("szop.join")).toBe("abc");
  });

  it.each([
    ["Log in", "/login"],
    ["Create account", "/register"],
  ])(
    "SHR-2.3: the menu's %s keeps the token in the browser",
    async (name, path) => {
      const user = userEvent.setup();
      stub();
      const router = await open();
      await button("Join as a guest");

      await user.click(screen.getByRole("button", { name: "Open menu" }));
      const menu = await screen.findByRole("dialog");
      await user.click(within(menu).getByRole("link", { name }));

      await waitFor(() => {
        expect(router.state.location.pathname).toBe(path);
      });
      await waitFor(() => {
        expect(localStorage.getItem("szop.join")).toBe("abc");
      });
    },
  );

  it("SHR-2.3: the keys to Log in keep the token in the browser", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    const user = userEvent.setup();
    stub();
    const router = await open();
    await button("Join as a guest");

    await user.keyboard("gi");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/login");
    });
    await waitFor(() => {
      expect(localStorage.getItem("szop.join")).toBe("abc");
    });
  });

  it("SHR-2.2: after a login and the joining, Back shows Lists", async () => {
    const user = userEvent.setup();
    const seen = stub();
    server.use(
      http.post("/api/auth/sign-in/email", () => {
        seen.session = account;
        return HttpResponse.json({ token: "t" });
      }),
    );
    window.history.replaceState(null, "", "/join?token=abc");
    readJoinAddress();
    const router = await renderApp("/join", ["/catalog"]);
    await button("Join as a guest");
    await user.click(inPage("button", "Log in"));
    await user.type(await screen.findByLabelText("Email"), "ola@example.com");
    await user.type(screen.getByLabelText("Password"), "a long enough one");
    await user.click(inPage("button", "Log in"));
    await listDrawn(router);

    await act(() => router.navigate(-1));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.queryByText("This link no longer works")).toBeNull();
  });

  it("a tab that has joined opens Lists for /join with no token", async () => {
    const seen = stub({ session: account });
    const router = await open();
    await listDrawn(router);

    await act(() => router.navigate("/join"));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(seen.previews).toBe(1);
  });

  it("a joining leaves the token in neither storage", async () => {
    stub({ session: account });
    saveJoin("abc");
    const router = await open();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    expect(sessionStorage.getItem("szop.join")).toBe("");
    expect(localStorage.getItem("szop.join")).toBeNull();
  });

  it.each([
    ["link_dead", 404, "This link no longer works"],
    ["list_full", 409, "There's no room left on this list"],
  ])(
    "a %s met at the joining takes the focus, at the opening it doesn't",
    async (code, status, title) => {
      const user = userEvent.setup();
      stub({ post: () => refuse(status, code) });
      await open();
      await user.click(await button("Join as a guest"));
      await waitFor(async () => {
        expect(await heading(title)).toHaveFocus();
      });
    },
  );

  it("a dead link at the opening takes no focus", async () => {
    stub({ get: () => refuse(404, "link_dead") });
    await open();

    expect(await heading("This link no longer works")).not.toHaveFocus();
  });

  it("a login in another tab while a guest's joining runs makes no second one", async () => {
    const user = userEvent.setup();
    const seen = stub({
      post: async () => {
        await delay(300);
        return HttpResponse.json({ listId });
      },
    });
    const router = await open();
    const opened: string[] = [];
    router.subscribe((state) => {
      if (state.navigation.state === "idle")
        opened.push(state.location.pathname);
    });
    await user.click(await button("Join as a guest"));

    seen.session = account;
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/lists/${listId}`);
    });
    focusManager.setFocused(undefined);
    expect(seen.joins).toHaveLength(1);
    expect(opened.filter((path) => path === `/lists/${listId}`)).toHaveLength(
      1,
    );
  });

  it("a second ended session offers Log in and keeps the token", async () => {
    const user = userEvent.setup();
    const seen = stub({
      post: () => {
        seen.session = account;
        return refuse(401, "session_ended");
      },
    });
    await open();
    await button("Join as a guest");
    const assign = vi.fn();
    vi.stubGlobal("location", {
      href: window.location.href,
      pathname: "/join",
      assign,
    });
    await user.click(await button("Join as a guest"));

    expect(
      await screen.findByText("You were logged out. Log in again."),
    ).toBeVisible();
    vi.unstubAllGlobals();
    expect(seen.joins).toHaveLength(2);
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("szop.join")).toBe("abc");
    expect(inPage("button", "Log in")).toBeEnabled();
  });

  it("an account's refused joining says the server's reason", async () => {
    stub({
      session: account,
      post: () =>
        HttpResponse.json(
          { error: { code: "too_many_requests", message: "Too many tries." } },
          { status: 429 },
        ),
    });
    await open();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many tries.",
    );
    expect(screen.queryByText(/Check your connection/)).toBeNull();
  });
});
