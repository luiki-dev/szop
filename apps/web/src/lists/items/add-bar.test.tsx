// What is tested: the field that adds items: the adds, the focus it reports,
// and a refused add.
//
// Cases:
// - AddBar:
//   - ITM-2.4: two fast adds are each sent with the ID of their own row
//   - ITM-2.3: Enter adds the typed name with nothing else
//   - ITM-2.4: the field clears and keeps the focus, and the next item has its
//     own ID
//   - APP-6.1: the Add button adds too, and keeps the focus in the field
//   - ITM-2.3: whitespace adds nothing and shows no message
//   - LIM-2.2: the add bar takes no character past 100
//   - #434: the field is named item and carries the password managers' opt-outs
//   - tells the haul when the field gains and loses the focus
//   - ORD-1.8: a blur caused by a tap tells the haul only after the click
// - AddBar, the tap that blurs the field:
//   - ORD-1.8: a blur 500 ms after a pointer down is still a tap, 501 ms is not
//   - ORD-1.8: the haul unfolds once however many clicks follow, and a
//     cancelled pointer ends the tap too
//   - ORD-1.8: a tap with no click unfolds after a second, once
//   - ORD-1.8: the bar leaving the page, after the click or before any, cancels
//     an unfold that is waiting
// - AddBar, a refused add (LIM-3.1):
//   - shows the box above the field, tied to it, with the name back and the
//     focus kept
//   - does not overwrite a name typed meanwhile
//   - goes away when the name changes
//   - goes away when an item is added
//   - with the bar unmounted before the answer, the toast speaks
//   - two adds in flight, the first refused: only its row goes and its name
//     comes back
//   - a refusal that arrives after a later add succeeded still shows, and the
//     later row stays

import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListWithItems } from "@szop/shared";
import { listId, listWith } from "../../test/items.ts";
import { server } from "../../test/server.ts";
import * as toasts from "../../shell/toasts.tsx";
import { AddBar } from "./add-bar.tsx";

function setup() {
  const posts: { id: string; name: string }[] = [];
  server.use(
    http.post(`/api/lists/${listId}/items`, async ({ request }) => {
      const body = (await request.json()) as { id: string; name: string };
      posts.push(body);
      return HttpResponse.json(
        {
          ...body,
          quantity: null,
          unitId: null,
          price: null,
          categoryId: null,
          note: null,
          checkedAt: null,
        },
        { status: 201 },
      );
    }),
  );
  const onFocusChange = vi.fn();
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <AddBar
        listId={listId}
        listName="Weekend groceries"
        onFocusChange={onFocusChange}
      />
    </QueryClientProvider>,
  );
  return {
    posts,
    onFocusChange,
    unmount,
    field: () =>
      screen.getByRole("textbox", { name: "Add an item to Weekend groceries" }),
  };
}

describe("AddBar", () => {
  it("ITM-2.4: two fast adds are each sent with the ID of their own row", async () => {
    const posts: { id: string; name: string }[] = [];
    server.use(
      http.post(`/api/lists/${listId}/items`, async ({ request }) => {
        posts.push((await request.json()) as { id: string; name: string });
        await delay(200);
        return HttpResponse.json(posts.at(-1), { status: 201 });
      }),
    );
    // Hold every add before it starts, so the second submit and the render
    // that renews the next ID both land while the first add is pending.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const client = new QueryClient({
      mutationCache: new MutationCache({ onMutate: () => gate }),
    });
    client.setQueryData(["lists", listId], listWith());
    render(
      <QueryClientProvider client={client}>
        <AddBar listId={listId} listName="L" onFocusChange={() => undefined} />
      </QueryClientProvider>,
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Add an item to L" }),
      "Milk{Enter}Eggs{Enter}",
    );
    const rows = () =>
      client
        .getQueryData<ListWithItems>(["lists", listId])
        ?.items.map(({ id, name }) => ({ id, name }));
    release();
    await waitFor(() => {
      expect(posts).toHaveLength(2);
    });
    expect(posts.map((p) => p.id)).toEqual(rows()?.map((r) => r.id));
    expect(new Set(posts.map((p) => p.id)).size).toBe(2);
  });

  it("ITM-2.3: Enter adds the typed name with nothing else", async () => {
    const { posts, field } = setup();

    await userEvent.type(field(), "  Bananas {Enter}");

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]?.name).toBe("Bananas");
    expect(Object.keys(posts[0] ?? {}).sort()).toEqual(["id", "name"]);
  });

  it("ITM-2.4: the field clears and keeps the focus, and the next item has its own ID", async () => {
    const { posts, field } = setup();

    await userEvent.type(field(), "Milk{Enter}Eggs{Enter}");

    expect(field()).toHaveValue("");
    expect(field()).toHaveFocus();
    await waitFor(() => {
      expect(posts.map((post) => post.name)).toEqual(["Milk", "Eggs"]);
    });
    expect(posts[0]?.id).not.toBe(posts[1]?.id);
  });

  it("APP-6.1: the Add button adds too, and keeps the focus in the field", async () => {
    const { posts, field } = setup();

    await userEvent.type(field(), "Bread");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute("placeholder", "+ Add item");
  });

  it("ITM-2.3: whitespace adds nothing and shows no message", async () => {
    const { posts, field } = setup();

    await userEvent.type(field(), "   {Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(posts).toHaveLength(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("LIM-2.2: the add bar takes no character past 100", async () => {
    const { field } = setup();

    await userEvent.type(field(), "a".repeat(101));

    expect(field()).toHaveAttribute("maxlength", "100");
    expect(field()).toHaveValue("a".repeat(100));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("#434: the field is named item and carries the password managers' opt-outs", () => {
    const { field } = setup();

    expect(field()).toHaveAttribute("name", "item");
    expect(field()).toHaveAttribute("data-1p-ignore");
    expect(field()).toHaveAttribute("data-lpignore", "true");
    expect(field()).toHaveAttribute("data-bwignore");
    expect(field()).toHaveAttribute("data-form-type", "other");
    expect(field()).toHaveAttribute("autocomplete", "off");
  });

  it("tells the haul when the field gains and loses the focus", async () => {
    const { field, onFocusChange } = setup();

    await userEvent.click(field());
    await userEvent.tab();

    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
  });

  it("ORD-1.8: a blur caused by a tap tells the haul only after the click", async () => {
    const { field, onFocusChange } = setup();
    await userEvent.click(field());
    await userEvent.pointer({ keys: "[MouseLeft>]", target: document.body });
    expect(onFocusChange.mock.calls).toEqual([[true]]);
    fireEvent.click(document.body);
    await waitFor(() => {
      expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
    });
  });
});

describe("AddBar, the tap that blurs the field", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // Fake timers and a clock the test moves, so a tap's age is exact.
  function tapSetup() {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const view = setup();
    act(() => {
      view.field().focus();
    });
    return {
      ...view,
      at: (ms: number) => {
        now = ms;
      },
      blur: () => {
        act(() => {
          view.field().blur();
        });
      },
      advance: (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms)),
    };
  }
  const closed = (calls: unknown[][]) =>
    calls.filter(([focused]) => focused === false).length;

  it("ORD-1.8: a blur 500 ms after a pointer down is still a tap, 501 ms is not", async () => {
    const tap = tapSetup();
    tap.at(1000);
    fireEvent.pointerDown(document.body);
    tap.at(1500);
    tap.blur();
    expect(closed(tap.onFocusChange.mock.calls)).toBe(0);
    fireEvent.click(document.body);
    await tap.advance(0);
    expect(closed(tap.onFocusChange.mock.calls)).toBe(1);

    act(() => {
      tap.field().focus();
    });
    tap.at(2000);
    fireEvent.pointerDown(document.body);
    tap.at(2501);
    tap.blur();
    expect(closed(tap.onFocusChange.mock.calls)).toBe(2);
  });

  it("ORD-1.8: the haul unfolds once however many clicks follow, and a cancelled pointer ends the tap too", async () => {
    const tap = tapSetup();
    fireEvent.pointerDown(document.body);
    tap.blur();
    fireEvent.click(document.body);
    fireEvent.click(document.body);
    await tap.advance(2000);
    fireEvent.click(document.body);
    await tap.advance(2000);
    expect(closed(tap.onFocusChange.mock.calls)).toBe(1);

    act(() => {
      tap.field().focus();
    });
    fireEvent.pointerDown(document.body);
    tap.blur();
    fireEvent(document.body, new Event("pointercancel", { bubbles: true }));
    await tap.advance(0);
    expect(closed(tap.onFocusChange.mock.calls)).toBe(2);
    fireEvent(document.body, new Event("pointercancel", { bubbles: true }));
    fireEvent.click(document.body);
    await tap.advance(2000);
    expect(closed(tap.onFocusChange.mock.calls)).toBe(2);
  });

  it("ORD-1.8: a tap with no click unfolds after a second, once", async () => {
    const tap = tapSetup();
    fireEvent.pointerDown(document.body);
    tap.blur();
    await tap.advance(999);
    expect(closed(tap.onFocusChange.mock.calls)).toBe(0);
    await tap.advance(1);
    await tap.advance(2000);
    expect(closed(tap.onFocusChange.mock.calls)).toBe(1);
  });

  it.each([
    ["after the click", true],
    ["before any click", false],
  ])(
    "ORD-1.8: the bar leaving the page %s cancels an unfold that is waiting",
    async (_when, clicked) => {
      const tap = tapSetup();
      fireEvent.pointerDown(document.body);
      tap.blur();
      if (clicked) fireEvent.click(document.body);

      tap.unmount();
      await tap.advance(2000);

      expect(closed(tap.onFocusChange.mock.calls)).toBe(0);
    },
  );
});

// Answers each add only when the test releases it: `arrived(n)` resolves when
// the n-th request reached the server, `release(n)` lets its answer go.
function holdAdds(
  answer: (body: { id: string; name: string }, n: number) => Response,
) {
  const slot = () => {
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    let seen: () => void = () => undefined;
    const arrival = new Promise<void>((resolve) => {
      seen = resolve;
    });
    return { gate, open, arrival, seen };
  };
  const slots = [slot(), slot(), slot()];
  let count = 0;
  server.use(
    http.post(`/api/lists/${listId}/items`, async ({ request }) => {
      const body = (await request.json()) as { id: string; name: string };
      count += 1;
      const mine = count;
      slots[mine - 1]?.seen();
      await slots[mine - 1]?.gate;
      return answer(body, mine);
    }),
  );
  return {
    arrived: (n: number) => slots[n - 1]?.arrival,
    release: (n: number) => {
      slots[n - 1]?.open();
    },
  };
}

const refusal = () =>
  HttpResponse.json(
    {
      error: {
        code: "quota_exceeded",
        message:
          "You've reached the limit of 500 items on this list. Delete some to make room.",
      },
    },
    { status: 409 },
  );
const created = (body: { id: string; name: string }) =>
  HttpResponse.json(
    {
      ...body,
      quantity: null,
      unitId: null,
      price: null,
      categoryId: null,
      note: null,
      checkedAt: null,
    },
    { status: 201 },
  );

describe("AddBar, a refused add (LIM-3.1)", () => {
  const quota =
    "You've reached the limit of 500 items on this list. Delete some to make room.";
  const refuse = () =>
    http.post(`/api/lists/${listId}/items`, () =>
      HttpResponse.json(
        { error: { code: "quota_exceeded", message: quota } },
        { status: 409 },
      ),
    );

  function refusedSetup() {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      refuse(),
      http.get(`/api/lists/${listId}`, () => delay("infinite")),
    );
    const client = new QueryClient();
    client.setQueryData(["lists", listId], listWith());
    const view = render(
      <QueryClientProvider client={client}>
        <AddBar listId={listId} listName="L" onFocusChange={() => undefined} />
      </QueryClientProvider>,
    );
    return {
      ...view,
      client,
      field: () => screen.getByRole("textbox", { name: "Add an item to L" }),
      rows: () => client.getQueryData<ListWithItems>(["lists", listId])?.items,
    };
  }

  it("shows the box above the field, tied to it, with the name back and the focus kept", async () => {
    const { field, rows } = refusedSetup();

    await userEvent.type(field(), "Bananas{Enter}");

    const box = await screen.findByRole("alert");
    expect(box).toHaveTextContent(quota);
    expect(box).not.toHaveFocus();
    expect(field()).toHaveAttribute("aria-describedby", box.id);
    expect(field()).toHaveValue("Bananas");
    expect(field()).toHaveFocus();
    expect(rows()).toEqual([]);
  });

  it("does not overwrite a name typed meanwhile", async () => {
    const { field } = refusedSetup();
    const adds = holdAdds((body, n) => (n === 1 ? refusal() : created(body)));

    await userEvent.type(field(), "Bananas{Enter}Eggs");
    await adds.arrived(1);
    adds.release(1);

    expect(await screen.findByRole("alert")).toHaveTextContent(quota);
    expect(field()).toHaveValue("Eggs");
  });

  it("goes away when the name changes", async () => {
    const { field } = refusedSetup();
    await userEvent.type(field(), "Bananas{Enter}");
    await screen.findByRole("alert");

    await userEvent.type(field(), "s");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(field()).not.toHaveAttribute("aria-describedby");
  });

  it("goes away when an item is added", async () => {
    const { field } = refusedSetup();
    await userEvent.type(field(), "Bananas{Enter}");
    await screen.findByRole("alert");
    server.use(
      http.post(`/api/lists/${listId}/items`, async ({ request }) =>
        HttpResponse.json(
          {
            ...((await request.json()) as object),
            quantity: null,
            unitId: null,
            price: null,
            categoryId: null,
            note: null,
            checkedAt: null,
          },
          { status: 201 },
        ),
      ),
    );

    await userEvent.type(field(), "{Enter}");

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("with the bar unmounted before the answer, the toast speaks", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    const { field, unmount } = refusedSetup();
    const adds = holdAdds(() => refusal());
    await userEvent.type(field(), "Bananas{Enter}");
    await adds.arrived(1);
    unmount();
    adds.release(1);

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description: `Bananas wasn't saved. ${quota}`,
        }),
      );
    });
    shown.mockRestore();
  });

  it("two adds in flight, the first refused: only its row goes and its name comes back", async () => {
    const { field, rows } = refusedSetup();
    const adds = holdAdds((body, n) => (n === 1 ? refusal() : created(body)));

    await userEvent.type(field(), "Milk{Enter}Eggs{Enter}");
    await adds.arrived(2);
    adds.release(2);
    await waitFor(() => {
      expect(rows()?.map((row) => row.name)).toEqual(["Milk", "Eggs"]);
    });
    adds.release(1);

    expect(await screen.findByRole("alert")).toHaveTextContent(quota);
    await waitFor(() => {
      expect(rows()?.map((row) => row.name)).toEqual(["Eggs"]);
    });
    expect(field()).toHaveValue("Milk");
  });

  it("a refusal that arrives after a later add succeeded still shows, and the later row stays", async () => {
    const { field, rows } = refusedSetup();
    const adds = holdAdds((body, n) => (n === 1 ? refusal() : created(body)));

    await userEvent.type(field(), "Milk{Enter}");
    await adds.arrived(1);
    await userEvent.type(field(), "Eggs{Enter}");
    await adds.arrived(2);
    adds.release(2);
    await waitFor(() => {
      expect(rows()?.map((row) => row.name)).toContain("Eggs");
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    adds.release(1);

    expect(await screen.findByRole("alert")).toHaveTextContent(quota);
    expect(rows()?.map((row) => row.name)).toEqual(["Eggs"]);
    expect(field()).toHaveValue("Milk");
  });
});
