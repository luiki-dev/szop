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
