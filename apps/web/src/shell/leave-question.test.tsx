// What is tested: `useLeaveQuestion` under the real shell and a memory router:
// the page asks before a link or Back leaves it, and the shell's save guard
// still wins.
//
// Cases:
// - inactive, a link leaves without a question
// - active, a link asks; stay keeps the page; leave goes to the link
// - active, Back asks; stay keeps the address; leave goes back
// - pressing leave twice goes once
// - release, then navigating, does not ask
// - a change of only the search string does not ask
// - while a save runs nothing leaves and nothing asks, even when active
// - the question going inactive while asked drops the held move
// - once the page is gone, nothing asks any more
// - release holds through a move a running save blocked: after the save a
//   link leaves without a question
// - release, then active off and on, asks again
// - release, then a plain re-render, does not ask
// - leave while nothing is held does not kill the next question's leave
// - works under StrictMode's double effects

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { createMemoryRouter, Link, useNavigate } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it } from "vitest";
import { AppShell } from "./app-shell.tsx";
import { useLeaveQuestion } from "./leave-question.tsx";

function Asker() {
  const [active, setActive] = useState(true);
  const [ticks, setTicks] = useState(0);
  const question = useLeaveQuestion(active);
  const navigate = useNavigate();
  return (
    <div>
      <h2>Asker</h2>
      {question.asking && <p role="dialog">Leave?</p>}
      <button onClick={question.stay}>Stay</button>
      <button onClick={question.leave}>Leave</button>
      <button
        onClick={() => {
          question.leave();
          question.leave();
        }}
      >
        Leave twice
      </button>
      <button
        onClick={() => {
          question.release();
          void navigate("/b");
        }}
      >
        Release and go
      </button>
      <button onClick={question.release}>Release</button>
      <button
        onClick={() => {
          setActive(false);
        }}
      >
        Turn off
      </button>
      <button
        onClick={() => {
          setActive(true);
        }}
      >
        Turn on
      </button>
      <button
        onClick={() => {
          setTicks((n) => n + 1);
        }}
      >
        Rerender {ticks}
      </button>
      <button
        onClick={() => {
          void navigate("?x=1");
        }}
      >
        Search
      </button>
      <Link to="/b">To b</Link>
      <Link to="/a">To a</Link>
    </div>
  );
}

function Plain() {
  return (
    <div>
      <h2>Plain</h2>
      <Link to="/c">To c</Link>
      <Link to="/a">To a</Link>
    </div>
  );
}

function setup(path: string, strict = false) {
  const client = new QueryClient();
  const router = createMemoryRouter(
    [
      {
        element: <AppShell />,
        children: [
          { path: "/", element: <Plain /> },
          { path: "/a", element: <Asker /> },
          { path: "/b", element: <Plain /> },
          { path: "/c", element: <Plain /> },
        ],
      },
    ],
    { initialEntries: ["/", path], initialIndex: 1 },
  );
  const tree = (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { client, router };
}

const user = () => userEvent.setup();

describe("useLeaveQuestion", () => {
  afterEach(cleanup);

  it("inactive, a link leaves without a question", async () => {
    const { router } = setup("/b");
    await user().click(await screen.findByRole("link", { name: "To c" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/c");
    });
  });

  it("active, a link asks; stay keeps the page; leave goes to the link", async () => {
    const u = user();
    const { router } = setup("/a");
    await u.click(await screen.findByRole("link", { name: "To b" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/a");

    await u.click(screen.getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/a");

    await u.click(screen.getByRole("link", { name: "To b" }));
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });

  it("active, Back asks; stay keeps the address; leave goes back", async () => {
    const u = user();
    const { router } = setup("/a");
    await screen.findByRole("heading", { name: "Asker" });
    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByRole("dialog");
    expect(router.state.location.pathname).toBe("/a");

    await u.click(screen.getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/a");
    expect(screen.getByRole("heading", { name: "Asker" })).toBeInTheDocument();

    await act(async () => {
      await router.navigate(-1);
    });
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("pressing leave twice goes once", async () => {
    const u = user();
    const { router } = setup("/a");
    await u.click(await screen.findByRole("link", { name: "To b" }));
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Leave twice" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
    // One entry was added: Back lands on /a, not on a second /b.
    await act(async () => {
      await router.navigate(-1);
    });
    expect(router.state.location.pathname).toBe("/a");
  });

  it("release, then navigating, does not ask", async () => {
    const { router } = setup("/a");
    await user().click(
      await screen.findByRole("button", { name: "Release and go" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });

  it("a change of only the search string does not ask", async () => {
    const { router } = setup("/a");
    await user().click(await screen.findByRole("button", { name: "Search" }));
    await waitFor(() => {
      expect(router.state.location.search).toBe("?x=1");
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("while a save runs nothing leaves and nothing asks, even when active", async () => {
    const u = user();
    const { client, router } = setup("/a");
    await screen.findByRole("heading", { name: "Asker" });
    const observer = client.getMutationCache().build(client, {
      mutationFn: () => new Promise(() => undefined),
    });
    void observer.execute(undefined);
    await waitFor(() => {
      expect(client.isMutating()).toBe(1);
    });

    await u.click(screen.getByRole("link", { name: "To b" }));
    await act(async () => {
      await router.navigate(-1);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/a");
    await waitFor(() => {
      expect([...router.state.blockers.values()].map((b) => b.state)).toEqual([
        "unblocked",
      ]);
    });
  });

  it("the question going inactive while asked drops the held move", async () => {
    const u = user();
    const { router } = setup("/a");
    await u.click(await screen.findByRole("link", { name: "To b" }));
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Turn off" }));
    await waitFor(() => {
      expect([...router.state.blockers.values()].map((b) => b.state)).toEqual([
        "unblocked",
      ]);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/a");
    await u.click(screen.getByRole("link", { name: "To b" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });

  it("once the page is gone, nothing asks any more", async () => {
    const u = user();
    const { router } = setup("/a");
    await u.click(await screen.findByRole("link", { name: "To b" }));
    await u.click(await screen.findByRole("button", { name: "Leave" }));
    await screen.findByRole("heading", { name: "Plain" });
    await u.click(screen.getByRole("link", { name: "To c" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/c");
    });
  });

  it("release holds through a move a running save blocked", async () => {
    const u = user();
    const { client, router } = setup("/a");
    await screen.findByRole("heading", { name: "Asker" });
    await u.click(screen.getByRole("button", { name: "Release" }));
    const save = client.getMutationCache().build(client, {
      mutationFn: () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    });
    let finish: () => void = () => undefined;
    void save.execute(undefined);
    await waitFor(() => {
      expect(client.isMutating()).toBe(1);
    });
    await u.click(screen.getByRole("link", { name: "To b" }));
    await waitFor(() => {
      expect([...router.state.blockers.values()].map((b) => b.state)).toEqual([
        "unblocked",
      ]);
    });
    expect(router.state.location.pathname).toBe("/a");
    await act(async () => {
      finish();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await u.click(screen.getByRole("link", { name: "To b" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });

  it("release, then active off and on, asks again", async () => {
    const u = user();
    setup("/a");
    await u.click(await screen.findByRole("button", { name: "Release" }));
    await u.click(screen.getByRole("button", { name: "Turn off" }));
    await u.click(screen.getByRole("button", { name: "Turn on" }));
    await u.click(screen.getByRole("link", { name: "To b" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("release, then a plain re-render, does not ask", async () => {
    const u = user();
    const { router } = setup("/a");
    await u.click(await screen.findByRole("button", { name: "Release" }));
    await u.click(screen.getByRole("button", { name: /Rerender/ }));
    await u.click(screen.getByRole("link", { name: "To b" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });

  it("leave while nothing is held does not kill the next question's leave", async () => {
    const u = user();
    const { router } = setup("/a");
    await u.click(await screen.findByRole("button", { name: "Leave" }));
    await u.click(screen.getByRole("link", { name: "To b" }));
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });

  it("works under StrictMode's double effects", async () => {
    const u = user();
    const { router } = setup("/a", true);
    await u.click(await screen.findByRole("link", { name: "To b" }));
    await screen.findByRole("dialog");
    await u.click(screen.getByRole("button", { name: "Leave" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/b");
    });
  });
});
