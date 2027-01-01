// What is tested: the hooks that add, change, remove and restore items and
// switch the sorting (use-items.ts): what the cache holds before and after the
// server's answer.
//
// Cases:
// - the item hooks:
//   - APP-7.1: an added item is in the list before the server answers
//   - an answered add puts the server's item in the list
//   - an added item shows its unit's label before the server answers
//   - UNT-1.3: a change with no unit clears the label at once, one without
//     the key keeps it
//   - APP-7.2: a refused change goes back and says it wasn't saved
//   - SYN-1.3: a change of an item another person removed says that it is no
//     longer on the list
//   - ITM-7.1: two changes of one item are sent in order and the screen ends in
//     the last one
//   - LIM-3.1: on a full list, an add is sent only after a remove's answer
//   - a failed change of one item leaves another item's change as it is
//   - a failed update with a remove of the same item queued ends with the item
//     gone
//   - a removed item leaves the list and comes back when the remove fails
//   - APP-7.2: an add and a tick of the same item, both failing, leave the
//     list without it
//   - APP-7.2: a failed tick of an item that left the list meanwhile does not
//     bring it back
//   - a restored item is sent with every field
//   - ORD-1.1: the sort setting shows at once and goes back, with its own
//     words, when refused
// - the item hooks, edge by edge:
//   - APP-7.2: a refused add leaves the list as it was and names the item
//   - APP-7.2: an add lost to the connection or to a 500 takes its waiting
//     update with it, with one message
//   - ITM-4.2: an increase sends the step and shows the new quantity at once,
//     two steps from none, never past the largest
//   - ITM-4.2: two increases at once are both sent and both count
//   - an increase in a template sends the new quantity of that item
//   - an increase waits for the item's add, starts from what the list holds
//     then, and goes when the add fails
//   - APP-7.2: a failed increase restores the quantity, with the toast, and is
//     not sent again
//   - APP-7.2: after a lost add, a waiting remove is still sent, and so is what
//     follows it
//   - APP-7.2: a refused remove of the last item puts it back in its place, and
//     names it
//   - APP-7.2: a refused update of one item restores that item, whether or not
//     the cached items are in the order of their IDs
//   - APP-7.2: a refused restore names the item, and takes its waiting update
//     with it
//   - APP-7.2: after a failed update, a waiting update of the same item is
//     still sent
//   - APP-7.2: two changes of one item that both fail leave it as it was before
//     the first (an update, an increase, a removal behind an update, a restore
//     behind a removal)
//   - APP-7.2: changes of two items that both fail leave each as it was
//   - APP-7.2: a change that fails behind an answered one goes back to the
//     answer
//   - NET-1.2: a change still waiting when the connection is lost is not sent,
//     and goes back with its message
//   - ITM-7.4: a rename shows at once and keeps the item checked
//   - SHR-4.6: a tick and an untick name nobody until the answer
//   - ORD-1.1: two sort changes are sent in order, and the first answer does
//     not undo the second
//   - ORD-1.1: two sort changes that both fail end at the setting before them
//   - ORD-1.1: the server's word on the sort setting wins, whatever else is in
//     flight elsewhere
//   - ORD-1.1: an item's change waiting behind the sort change does not hold
//     back the server's word on the sort
//   - ORD-1.1: a sort change in flight in one list does not hold back another
//     list's
//   - a change touches only its own list: other queries run on and the list is
//     asked once
// - the item hooks, quota and rate refusals:
//   - LIM-3.1: a 409 on an add removes only its row and hands the name and text
//     to onRefused
//   - LIM-3.1: after the quota's refusal of an add, a waiting remove is not sent
//   - LIM-3.1: one item below the limit, an add shows its row before the
//     answer; at the limit it does not
//   - LIM-3.1: when onRefused says it was not shown, the toast speaks
//   - LIM-3.1: a 409 without a text is a toast, never an empty box
//   - LIM-3.1: a 429 on an add is a toast with the reason, never the box
//   - LIM-3.1: a refused undo says the quota's text in a toast
// - the batch add:
//   - a refetch still open when the batch answers is cancelled, so its older
//     answer does not take the added items out; another screen's query runs on
//   - APP-7.2: a failed item change beside a successful batch is loaded again
//   - an answered item the cache already holds is not put in twice

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { itemLimits, type ListItem, type ListWithItems } from "@szop/shared";
import { getList, templateOwner } from "../api/client.ts";
import { bananas, listId, listWith, milk } from "../test/items.ts";
import { server } from "../test/server.ts";
import * as toasts from "../shell/toasts.tsx";
import {
  useAddItem,
  useAddItems,
  useIncreaseItem,
  useRemoveItem,
  useRestoreItem,
  useSortByCategory,
  useUpdateItem,
} from "./use-items.ts";

const listPath = `/api/lists/${listId}`;
const itemPath = (id: string) => `${listPath}/items/${id}`;
const key = ["lists", listId];

function setup(initial: ListWithItems) {
  const client = new QueryClient();
  client.setQueryData(key, initial);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const items = () => client.getQueryData<ListWithItems>(key)?.items;
  return { client, wrapper, items };
}

// A promise the test settles by hand, to hold an answer back.
function gate() {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, opened };
}

const withSession = http.get("/api/auth/get-session", () =>
  HttpResponse.json({ ok: true }),
);

describe("the item hooks", () => {
  it("APP-7.1: an added item is in the list before the server answers", async () => {
    server.use(
      withSession,
      http.post(`${listPath}/items`, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith());
    const { result } = renderHook(() => useAddItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(items()).toEqual([
        expect.objectContaining({ id: bananas.id, name: "Bananas" }),
      ]);
    });
  });

  it("an answered add puts the server's item in the list", async () => {
    server.use(
      withSession,
      http.post(`${listPath}/items`, () =>
        HttpResponse.json({ ...bananas, name: "Bananas!" }, { status: 201 }),
      ),
    );
    const { wrapper, items } = setup(listWith());
    const { result } = renderHook(() => useAddItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(items()?.[0]?.name).toBe("Bananas!");
    });
  });

  it("an added item shows its unit's label before the server answers", async () => {
    server.use(
      withSession,
      http.post(`${listPath}/items`, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith());
    const { result } = renderHook(() => useAddItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ name: "Bananas", unitLabel: "bunch" });
    });

    await waitFor(() => {
      expect(items()?.[0]?.unitLabel).toBe("bunch");
    });
  });

  it("UNT-1.3: a change with no unit clears the label at once, one without the key keeps it", async () => {
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), () => delay("infinite")),
      http.patch(itemPath(milk.id), () => delay("infinite")),
    );
    const { wrapper, items } = setup(
      listWith(
        { ...bananas, unitLabel: "pack" },
        { ...milk, unitLabel: "box" },
      ),
    );
    const { result } = renderHook(
      () => ({
        cleared: useUpdateItem(listId, bananas.id),
        kept: useUpdateItem(listId, milk.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.cleared.mutate({ unitId: null });
      result.current.kept.mutate({ note: "two" });
    });

    await waitFor(() => {
      expect(items()?.map((item) => item.note)).toEqual([bananas.note, "two"]);
    });
    expect(items()?.map((item) => item.unitLabel)).toEqual([null, "box"]);
  });

  it("APP-7.2: a refused change goes back and says it wasn't saved", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    const refusal = gate();
    let refetched = 0;
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), async () => {
        await refusal.opened;
        return HttpResponse.json({ error: { message: "x" } }, { status: 500 });
      }),
      http.get(listPath, () => {
        refetched += 1;
        return HttpResponse.json(listWith(bananas));
      }),
    );
    const { wrapper, items } = setup(listWith(bananas));
    const { result } = renderHook(
      () => ({
        update: useUpdateItem(listId, bananas.id),
        // The refetch needs an observer.
        observed: useObservedList(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.update.mutate({ checked: true });
    });
    await waitFor(() => {
      expect(items()?.[0]?.checkedAt).not.toBeNull();
    });
    refusal.open();

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "Bananas wasn't saved. Check your connection and try again.",
        }),
      );
    });
    expect(items()).toEqual([bananas]);
    await waitFor(() => {
      expect(refetched).toBe(1);
    });
    shown.mockRestore();
  });

  it("SYN-1.3: a change of an item another person removed says that it is no longer on the list", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
      http.get(listPath, () => HttpResponse.json(listWith())),
    );
    const { wrapper } = setup(listWith(bananas));
    const { result } = renderHook(() => useUpdateItem(listId, bananas.id), {
      wrapper,
    });
    act(() => {
      result.current.mutate({ checked: true });
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "Bananas wasn't saved. This item is no longer on the list.",
        }),
      );
    });
    shown.mockRestore();
  });

  it("ITM-7.1: two changes of one item are sent in order and the screen ends in the last one", async () => {
    const received: unknown[] = [];
    let releaseFirst: () => void = () => undefined;
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), async ({ request }) => {
        const body = (await request.json()) as { name?: string };
        received.push(body);
        if (received.length === 1) await firstHeld;
        return HttpResponse.json({ ...bananas, name: body.name ?? "?" });
      }),
    );
    const { wrapper, items } = setup(listWith(bananas));
    const { result } = renderHook(() => useUpdateItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ name: "First" });
    });
    await waitFor(() => {
      expect(received).toHaveLength(1);
    });
    act(() => {
      result.current.mutate({ name: "Second" });
    });
    await waitFor(() => {
      expect(items()?.[0]?.name).toBe("Second");
    });
    // The second waits for the first's answer.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(received).toHaveLength(1);

    releaseFirst();

    await waitFor(() => {
      expect(received).toEqual([{ name: "First" }, { name: "Second" }]);
    });
    // The first's answer did not put "First" back over the screen.
    expect(items()?.[0]?.name).toBe("Second");
    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });
    expect(items()?.[0]?.name).toBe("Second");
  });

  it("LIM-3.1: on a full list, an add is sent only after a remove's answer", async () => {
    const answer = gate();
    const sent: string[] = [];
    server.use(
      withSession,
      http.delete(itemPath(milk.id), async () => {
        sent.push("remove");
        await answer.opened;
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${listPath}/items`, () => {
        sent.push("add");
        return HttpResponse.json(bananas, { status: 201 });
      }),
      http.get(listPath, () => HttpResponse.json(listWith(bananas))),
    );
    const full = Array.from({ length: itemLimits.perList }, (_, i) => ({
      ...milk,
      id:
        i === 0
          ? milk.id
          : `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    }));
    const { wrapper } = setup(listWith(...full));
    const { result } = renderHook(
      () => ({
        remove: useRemoveItem(listId, milk.id),
        add: useAddItem(listId, bananas.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.remove.mutate();
      result.current.add.mutate({ name: "Bananas" });
    });
    await waitFor(() => {
      expect(sent).toEqual(["remove"]);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toEqual(["remove"]);

    answer.open();

    await waitFor(() => {
      expect(sent).toEqual(["remove", "add"]);
    });
  });

  it("a failed change of one item leaves another item's change as it is", async () => {
    const oatMilk = { ...milk, name: "Oat milk" };
    const answer = gate();
    let refetched = 0;
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), async () => {
        await answer.opened;
        return HttpResponse.json({ error: { message: "x" } }, { status: 500 });
      }),
      http.patch(itemPath(milk.id), () => HttpResponse.json(oatMilk)),
      http.get(listPath, () => {
        refetched += 1;
        return HttpResponse.json(listWith(bananas, oatMilk));
      }),
    );
    const { wrapper, items } = setup(listWith(bananas, milk));
    const { result } = renderHook(
      () => ({
        a: useUpdateItem(listId, bananas.id),
        b: useUpdateItem(listId, milk.id),
        observed: useObservedList(),
      }),
      { wrapper },
    );
    const byId = (id: string): ListItem | undefined =>
      items()?.find((item) => item.id === id);

    // One queue per list: the second change waits behind the first.
    act(() => {
      result.current.a.mutate({ name: "Plantains" });
      result.current.b.mutate({ name: "Oat milk" });
    });
    await waitFor(() => {
      expect(byId(bananas.id)?.name).toBe("Plantains");
    });
    expect(byId(milk.id)?.name).toBe("Oat milk");

    answer.open();
    await waitFor(() => {
      expect(result.current.a.isError).toBe(true);
    });

    // The first change went back; the second kept its state.
    expect(byId(bananas.id)?.name).toBe("Bananas");
    expect(byId(milk.id)?.name).toBe("Oat milk");
    await waitFor(() => {
      expect(refetched).toBe(1);
    });
    expect(byId(milk.id)?.name).toBe("Oat milk");
  });

  it("a failed update with a remove of the same item queued ends with the item gone", async () => {
    const refusal = gate();
    let refetched = 0;
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), async () => {
        await refusal.opened;
        return HttpResponse.json({ error: { message: "x" } }, { status: 500 });
      }),
      http.delete(
        itemPath(bananas.id),
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get(listPath, () => {
        refetched += 1;
        return HttpResponse.json(listWith(milk));
      }),
    );
    const { wrapper, items } = setup(listWith(bananas, milk));
    const { result } = renderHook(
      () => ({
        update: useUpdateItem(listId, bananas.id),
        remove: useRemoveItem(listId, bananas.id),
        observed: useObservedList(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.update.mutate({ name: "Plantains" });
      result.current.remove.mutate();
    });
    refusal.open();

    await waitFor(() => {
      expect(result.current.remove.isSuccess).toBe(true);
    });
    await waitFor(() => {
      expect(refetched).toBe(1);
    });
    await waitFor(() => {
      expect(items()).toEqual([milk]);
    });
  });

  it("a removed item leaves the list and comes back when the remove fails", async () => {
    const refusal = gate();
    server.use(
      withSession,
      http.delete(itemPath(bananas.id), async () => {
        await refusal.opened;
        return HttpResponse.json({ error: { message: "x" } }, { status: 500 });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith(bananas, milk));
    const { result } = renderHook(() => useRemoveItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate();
    });
    await waitFor(() => {
      expect(items()).toEqual([milk]);
    });
    refusal.open();

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(items()).toEqual([bananas, milk]);
  });

  it("APP-7.2: an add and a tick of the same item, both failing, leave the list without it", async () => {
    server.use(
      withSession,
      http.post(`${listPath}/items`, () => HttpResponse.error()),
      http.patch(itemPath(bananas.id), () => HttpResponse.error()),
      http.get(listPath, () => HttpResponse.error()),
    );
    const { client, wrapper, items } = setup(listWith(milk));
    const { result } = renderHook(
      () => ({
        add: useAddItem(listId, bananas.id),
        tick: useUpdateItem(listId, bananas.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.add.mutate({ name: "Bananas" });
      result.current.tick.mutate({ checked: true });
    });

    await waitFor(() => {
      expect(result.current.add.isError).toBe(true);
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(items()).toEqual([milk]);
  });

  it("APP-7.2: a failed tick of an item that left the list meanwhile does not bring it back", async () => {
    const refusal = gate();
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), async () => {
        await refusal.opened;
        return HttpResponse.error();
      }),
      http.get(listPath, () => HttpResponse.error()),
    );
    const { client, wrapper, items } = setup(listWith(bananas, milk));
    const { result } = renderHook(() => useUpdateItem(listId, bananas.id), {
      wrapper,
    });
    act(() => {
      result.current.mutate({ checked: true });
    });
    await waitFor(() => {
      expect(items()?.[0]?.checkedAt).not.toBeNull();
    });

    act(() => {
      client.setQueryData(key, listWith(milk));
    });
    refusal.open();

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(items()).toEqual([milk]);
  });

  it("a restored item is sent with every field", async () => {
    let body: unknown;
    server.use(
      withSession,
      http.post(`${listPath}/items`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(bananas, { status: 201 });
      }),
    );
    const { wrapper, items } = setup(listWith(milk));
    const { result } = renderHook(() => useRestoreItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(bananas);
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(body).toEqual(bananas);
    expect(items()).toContainEqual(bananas);
  });

  it("ORD-1.1: the sort setting shows at once and goes back, with its own words, when refused", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    const refusal = gate();
    server.use(
      withSession,
      http.patch(listPath, async () => {
        await refusal.opened;
        return HttpResponse.json({ error: { message: "x" } }, { status: 500 });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(bananas));
    const { result } = renderHook(() => useSortByCategory(listId), {
      wrapper,
    });
    const sorted = () =>
      client.getQueryData<ListWithItems>(key)?.sortByCategory;

    act(() => {
      result.current.mutate(false);
    });
    await waitFor(() => {
      expect(sorted()).toBe(false);
    });
    refusal.open();

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "Sorting wasn't saved. Check your connection and try again.",
        }),
      );
    });
    expect(sorted()).toBe(true);
    expect(client.getQueryData<ListWithItems>(key)?.items).toEqual([bananas]);
    shown.mockRestore();
  });
});

describe("the item hooks, edge by edge", () => {
  const noteSaved = " wasn't saved. Check your connection and try again.";
  const refuse = () =>
    HttpResponse.json({ error: { message: "x" } }, { status: 500 });
  const description = (name: string): unknown =>
    expect.objectContaining({ description: `${name}${noteSaved}` });

  it("APP-7.2: a refused add leaves the list as it was and names the item", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, refuse),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith(milk));
    const { result } = renderHook(() => useAddItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(description("Bananas"));
    });
    expect(items()).toEqual([milk]);
    shown.mockRestore();
  });

  it.each([
    ["the connection", () => HttpResponse.error()],
    ["a 500", refuse],
  ])(
    "APP-7.2: an add lost to %s takes its waiting update with it, with one message",
    async (_, fail) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const answer = gate();
      const patched = vi.fn(refuse);
      server.use(
        withSession,
        http.post(`${listPath}/items`, async () => {
          await answer.opened;
          return fail();
        }),
        http.patch(itemPath(bananas.id), patched),
        http.get(listPath, () => delay("infinite")),
      );
      const { client, wrapper, items } = setup(listWith(milk));
      const { result } = renderHook(
        () => ({
          add: useAddItem(listId, bananas.id),
          update: useUpdateItem(listId, bananas.id),
        }),
        { wrapper },
      );

      act(() => {
        result.current.add.mutate({ name: "Bananas" });
      });
      await waitFor(() => {
        expect(items()).toHaveLength(2);
      });
      act(() => {
        result.current.update.mutate({ quantity: 2000 });
      });
      await waitFor(() => {
        expect(items()?.[1]?.quantity).toBe(2000);
      });
      answer.open();

      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      expect(patched).not.toHaveBeenCalled();
      expect(items()).toEqual([milk]);
      expect(shown.mock.calls).toEqual([[description("Bananas")]]);
      shown.mockRestore();
    },
  );

  it.each([
    ["2 and a step of 0.5", 2000, 500, 2500],
    ["none", null, 1000, 2000],
    [
      "just under the largest",
      itemLimits.quantity.max - 1,
      1000,
      itemLimits.quantity.max,
    ],
  ])(
    "ITM-4.2: an increase from %s sends the step and shows the new quantity at once",
    async (_from, quantity, by, shown) => {
      const sent: unknown[] = [];
      server.use(
        withSession,
        http.post(`${itemPath(milk.id)}/increase`, async ({ request }) => {
          sent.push(await request.json());
          return delay("infinite");
        }),
      );
      const { wrapper, items } = setup(
        listWith(bananas, { ...milk, quantity }),
      );
      const { result } = renderHook(() => useIncreaseItem(listId, milk.id), {
        wrapper,
      });

      act(() => {
        result.current.mutate(by);
      });

      await waitFor(() => {
        expect(sent).toEqual([{ by }]);
      });
      expect(items()).toEqual([bananas, { ...milk, quantity: shown }]);
    },
  );

  it("an increase in a template sends the new quantity of that item", async () => {
    const owner = templateOwner("0198c000-0000-7000-8000-000000000001");
    const sent: unknown[] = [];
    server.use(
      withSession,
      http.patch(
        `/api/${owner.replace("/", "s/")}/items/${milk.id}`,
        async ({ request }) => {
          sent.push(await request.json());
          return delay("infinite");
        },
      ),
    );
    const { client, wrapper } = setup(listWith());
    client.setQueryData(
      ["lists", owner],
      listWith({ ...bananas, quantity: 7000 }, { ...milk, quantity: 2000 }),
    );
    const { result } = renderHook(() => useIncreaseItem(owner, milk.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(500);
    });

    await waitFor(() => {
      expect(sent).toEqual([{ quantity: 2500 }]);
    });
  });

  it("ITM-4.2: two increases at once are both sent and both count", async () => {
    let stored = 2000;
    const first = gate();
    let sent = 0;
    server.use(
      withSession,
      http.post(`${itemPath(milk.id)}/increase`, async () => {
        sent += 1;
        if (sent === 1) await first.opened;
        stored += 1000;
        return HttpResponse.json({ ...milk, quantity: stored });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper, items } = setup(
      listWith({ ...milk, quantity: 2000 }),
    );
    const { result } = renderHook(() => useIncreaseItem(listId, milk.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(1000);
      result.current.mutate(1000);
    });
    await waitFor(() => {
      expect(items()?.[0]?.quantity).toBe(4000);
    });
    expect(sent).toBe(1);
    first.open();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sent).toBe(2);
    expect(items()?.[0]?.quantity).toBe(4000);
  });

  it.each([
    ["is answered", true],
    ["fails", false],
  ])(
    "an increase behind the item's add and its quantity starts from that quantity, when the add %s",
    async (_how, answered) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const answer = gate();
      const sent: unknown[] = [];
      server.use(
        withSession,
        http.post(`${listPath}/items`, async () => {
          sent.push("add");
          await answer.opened;
          return answered
            ? HttpResponse.json(milk, { status: 201 })
            : HttpResponse.error();
        }),
        http.patch(itemPath(milk.id), async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({ ...milk, quantity: 5000 });
        }),
        http.post(`${itemPath(milk.id)}/increase`, async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({ ...milk, quantity: 6000 });
        }),
        http.get(listPath, () => delay("infinite")),
      );
      const { client, wrapper, items } = setup(listWith());
      const { result } = renderHook(
        () => ({
          add: useAddItem(listId, milk.id),
          update: useUpdateItem(listId, milk.id),
          increase: useIncreaseItem(listId, milk.id),
        }),
        { wrapper },
      );

      act(() => {
        result.current.add.mutate({ name: "Milk" });
        result.current.update.mutate({ quantity: 5000 });
        result.current.increase.mutate(1000);
      });
      await waitFor(() => {
        expect(items()?.[0]?.quantity).toBe(6000);
      });
      expect(sent).toEqual(["add"]);
      answer.open();

      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      expect(sent).toEqual(
        answered ? ["add", { quantity: 5000 }, { by: 1000 }] : ["add"],
      );
      expect(items()?.map((item) => item.quantity)).toEqual(
        answered ? [6000] : [],
      );
      expect(shown).toHaveBeenCalledTimes(answered ? 0 : 1);
      shown.mockRestore();
    },
  );

  it.each([
    ["the connection", () => HttpResponse.error()],
    ["a 500", refuse],
  ])(
    "APP-7.2: an increase lost to %s restores the quantity, with the toast, and is not sent again",
    async (_, fail) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const increased = vi.fn(fail);
      server.use(
        withSession,
        http.post(`${itemPath(milk.id)}/increase`, increased),
        http.get(listPath, () => delay("infinite")),
      );
      const { client, wrapper, items } = setup(
        listWith({ ...milk, quantity: 2000 }),
      );
      const { result } = renderHook(() => useIncreaseItem(listId, milk.id), {
        wrapper,
      });

      act(() => {
        result.current.mutate(1000);
      });

      await waitFor(() => {
        expect(shown.mock.calls).toEqual([[description("Milk")]]);
      });
      expect(items()).toEqual([{ ...milk, quantity: 2000 }]);
      expect(client.isMutating()).toBe(0);
      expect(increased).toHaveBeenCalledTimes(1);
      shown.mockRestore();
    },
  );

  it("APP-7.2: after a lost add, a waiting remove is still sent, and so is what follows it", async () => {
    const answer = gate();
    const sent: unknown[] = [];
    server.use(
      withSession,
      http.post(`${listPath}/items`, async () => {
        sent.push("POST");
        if (sent.length > 1) return HttpResponse.json(bananas, { status: 201 });
        await answer.opened;
        return HttpResponse.error();
      }),
      http.delete(itemPath(bananas.id), () => {
        sent.push("DELETE");
        return new HttpResponse(null, { status: 204 });
      }),
      http.patch(itemPath(bananas.id), async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(bananas);
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(milk));
    const { result } = renderHook(
      () => ({
        add: useAddItem(listId, bananas.id),
        update: useUpdateItem(listId, bananas.id),
        remove: useRemoveItem(listId, bananas.id),
        restore: useRestoreItem(listId, bananas.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.add.mutate({ name: "Bananas" });
      result.current.update.mutate({ quantity: 2000 });
      result.current.remove.mutate();
      result.current.restore.mutate(bananas);
      result.current.update.mutate({ checked: true });
    });
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    answer.open();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sent).toEqual(["POST", "DELETE", "POST", { checked: true }]);
  });

  it("APP-7.2: a refused remove of the last item puts it back in its place, and names it", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.delete(itemPath(milk.id), refuse),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith(bananas, milk));
    const { result } = renderHook(() => useRemoveItem(listId, milk.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate();
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(description("Milk"));
    });
    expect(items()).toEqual([bananas, milk]);
    shown.mockRestore();
  });

  it.each([
    ["in the order of the IDs", [bananas, milk]],
    ["in another order", [milk, bananas]],
  ])(
    "APP-7.2: a refused update of one item restores that item, %s",
    async (_, order) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      server.use(
        withSession,
        http.patch(itemPath(milk.id), refuse),
        http.get(listPath, () => delay("infinite")),
      );
      const { wrapper, items } = setup(listWith(...order));
      const { result } = renderHook(() => useUpdateItem(listId, milk.id), {
        wrapper,
      });

      act(() => {
        result.current.mutate({ checked: true });
      });

      await waitFor(() => {
        expect(shown).toHaveBeenCalledWith(description("Milk"));
      });
      expect(items()).toEqual(order);
      shown.mockRestore();
    },
  );

  it("APP-7.2: a refused restore names the item", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, refuse),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper } = setup(listWith(milk));
    const { result } = renderHook(() => useRestoreItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(bananas);
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(description("Bananas"));
    });
    shown.mockRestore();
  });

  it.each([
    ["restore", "is dropped", 0],
    ["update", "is still sent", 1],
  ] as const)(
    "APP-7.2: after a failed %s, a waiting update of the same item %s",
    async (first, _, times) => {
      const answer = gate();
      const held = async () => {
        await answer.opened;
        return refuse();
      };
      const patched = vi.fn(() => HttpResponse.json(bananas));
      server.use(
        withSession,
        http.post(`${listPath}/items`, held),
        http.patch(itemPath(bananas.id), patched),
        http.get(listPath, () => delay("infinite")),
      );
      if (first === "update")
        server.use(http.patch(itemPath(bananas.id), held, { once: true }));
      const { client, wrapper } = setup(
        listWith(...(first === "update" ? [bananas] : [])),
      );
      const { result } = renderHook(
        () => ({
          restore: useRestoreItem(listId, bananas.id),
          update: useUpdateItem(listId, bananas.id),
          later: useUpdateItem(listId, bananas.id),
        }),
        { wrapper },
      );

      act(() => {
        if (first === "restore") result.current.restore.mutate(bananas);
        else result.current.update.mutate({ name: "Plantains" });
      });
      act(() => {
        result.current.later.mutate({ quantity: 2000 });
      });
      await waitFor(() => {
        expect(result.current.later.isPaused).toBe(true);
      });
      answer.open();

      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      expect(patched).toHaveBeenCalledTimes(times);
    },
  );

  // Every request about the item waits for `answer`, then fails.
  function failing(answer: Promise<void>) {
    const refuse = async () => {
      await answer;
      return new HttpResponse(null, { status: 500 });
    };
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), refuse),
      http.delete(itemPath(bananas.id), refuse),
      http.post(`${listPath}/items`, refuse),
      http.post(`${itemPath(bananas.id)}/increase`, refuse),
      http.get(listPath, () => delay("infinite")),
    );
  }
  const useChanges = () => ({
    update: useUpdateItem(listId, bananas.id),
    increase: useIncreaseItem(listId, bananas.id),
    remove: useRemoveItem(listId, bananas.id),
    restore: useRestoreItem(listId, bananas.id),
  });
  type Changes = ReturnType<typeof useChanges>;

  it.each<[string, (one: Changes) => void, (one: Changes) => void]>([
    [
      "a tick and its untick",
      (one) => {
        one.update.mutate({ checked: true });
      },
      (one) => {
        one.update.mutate({ checked: false });
      },
    ],
    [
      "two increases",
      (one) => {
        one.increase.mutate(1000);
      },
      (one) => {
        one.increase.mutate(1000);
      },
    ],
    [
      "a rename and a removal",
      (one) => {
        one.update.mutate({ name: "Plantains" });
      },
      (one) => {
        one.remove.mutate();
      },
    ],
    [
      "a removal and its Undo",
      (one) => {
        one.remove.mutate();
      },
      (one) => {
        one.restore.mutate(bananas);
      },
    ],
  ])(
    "APP-7.2: %s, both failing, leave the item as it was before them",
    async (_, first, second) => {
      const answer = gate();
      failing(answer.opened);
      const before = { ...bananas, quantity: 1000 };
      const { client, wrapper, items } = setup(listWith(before, milk));
      const { result } = renderHook(useChanges, { wrapper });

      act(() => {
        first(result.current);
      });
      await waitFor(() => {
        expect(items()).not.toEqual([before, milk]);
      });
      act(() => {
        second(result.current);
      });
      await waitFor(() => {
        expect(client.isMutating()).toBe(2);
      });
      answer.open();

      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
      // Undo puts the item last until the list is loaded again.
      expect(items()?.toSorted((a, b) => (a.id < b.id ? -1 : 1))).toEqual([
        before,
        milk,
      ]);
    },
  );

  it("APP-7.2: changes of two items that both fail leave each as it was", async () => {
    const answer = gate();
    failing(answer.opened);
    server.use(
      http.patch(
        itemPath(milk.id),
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const { client, wrapper, items } = setup(listWith(bananas, milk));
    const { result } = renderHook(
      () => ({
        bananas: useUpdateItem(listId, bananas.id),
        milk: useUpdateItem(listId, milk.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.bananas.mutate({ name: "Plantains" });
      result.current.milk.mutate({ name: "Oat milk" });
    });
    await waitFor(() => {
      expect(items()?.map((one) => one.name)).toEqual([
        "Plantains",
        "Oat milk",
      ]);
    });
    answer.open();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(items()).toEqual([bananas, milk]);
  });

  it("APP-7.2: a change that fails behind an answered one goes back to the answer", async () => {
    const answer = gate();
    let sent = 0;
    server.use(
      withSession,
      http.post(`${itemPath(milk.id)}/increase`, async () => {
        sent += 1;
        await answer.opened;
        return sent === 2
          ? HttpResponse.json({ ...milk, quantity: 2000 })
          : new HttpResponse(null, { status: 500 });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper, items } = setup(
      listWith({ ...milk, quantity: 1000 }),
    );
    const { result } = renderHook(() => useIncreaseItem(listId, milk.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(1000);
      result.current.mutate(1000);
      result.current.mutate(1000);
    });
    await waitFor(() => {
      expect(items()?.[0]?.quantity).toBe(4000);
    });
    answer.open();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sent).toBe(3);
    expect(items()?.[0]?.quantity).toBe(2000);
  });

  it("NET-1.2: a change still waiting when the connection is lost is not sent, and goes back with its message", async () => {
    const shown = vi.spyOn(toasts, "showNotSaved");
    const answer = gate();
    const sent: unknown[] = [];
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), async ({ request }) => {
        sent.push(await request.json());
        await answer.opened;
        return HttpResponse.error();
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper, items } = setup(listWith(bananas));
    const { result } = renderHook(() => useUpdateItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ quantity: 1000 });
      result.current.mutate({ quantity: 2000 });
      result.current.mutate({ quantity: 3000 });
    });
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    onlineManager.setOnline(false);
    try {
      answer.open();
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
    } finally {
      onlineManager.setOnline(true);
    }

    expect(sent).toEqual([{ quantity: 1000 }]);
    expect(items()).toEqual([bananas]);
    expect(shown).toHaveBeenCalledTimes(3);
    shown.mockRestore();
  });

  it("ITM-7.4: a rename shows at once and keeps the item checked", async () => {
    const checked = { ...bananas, checkedAt: "2026-01-02T03:04:05.000Z" };
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith(checked));
    const { result } = renderHook(() => useUpdateItem(listId, bananas.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate({ name: "Plantains" });
    });

    await waitFor(() => {
      expect(items()?.[0]?.name).toBe("Plantains");
    });
    expect(items()?.[0]?.checkedAt).toBe(checked.checkedAt);
  });

  it.each([true, false])(
    "SHR-4.6: checked: %s names nobody until the answer",
    async (checked) => {
      const checkedBy = "0198d000-0000-7000-8000-000000000001";
      server.use(
        withSession,
        http.patch(itemPath(bananas.id), () => delay("infinite")),
      );
      const { wrapper, items } = setup(
        listWith({
          ...bananas,
          checkedAt: checked ? null : "2026-01-02T03:04:05.000Z",
          checkedBy,
        }),
      );
      const { result } = renderHook(() => useUpdateItem(listId, bananas.id), {
        wrapper,
      });

      act(() => {
        result.current.mutate({ checked });
      });

      await waitFor(() => {
        expect(items()?.[0]?.checkedAt !== null).toBe(checked);
      });
      expect(items()?.[0]?.checkedBy).toBeNull();
    },
  );

  it("ORD-1.1: two sort changes are sent in order, and the first answer does not undo the second", async () => {
    const first = gate();
    const second = gate();
    const received: boolean[] = [];
    server.use(
      withSession,
      http.patch(listPath, async ({ request }) => {
        const body = (await request.json()) as { sortByCategory: boolean };
        received.push(body.sortByCategory);
        await (received.length === 1 ? first : second).opened;
        return HttpResponse.json({
          ...listWith(),
          sortByCategory: body.sortByCategory,
        });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(bananas));
    const { result } = renderHook(() => useSortByCategory(listId), {
      wrapper,
    });
    const sorted = () =>
      client.getQueryData<ListWithItems>(key)?.sortByCategory;

    act(() => {
      result.current.mutate(false);
    });
    await waitFor(() => {
      expect(received).toEqual([false]);
    });
    act(() => {
      result.current.mutate(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(received).toEqual([false]);

    first.open();
    await waitFor(() => {
      expect(received).toEqual([false, true]);
    });
    expect(sorted()).toBe(true);

    second.open();
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sorted()).toBe(true);
  });

  it("ORD-1.1: two sort changes that both fail end at the setting before them", async () => {
    const answer = gate();
    server.use(
      withSession,
      http.patch(listPath, async () => {
        await answer.opened;
        return new HttpResponse(null, { status: 500 });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(bananas));
    const sorted = () =>
      client.getQueryData<ListWithItems>(key)?.sortByCategory;
    const { result } = renderHook(() => useSortByCategory(listId), { wrapper });

    act(() => {
      result.current.mutate(false);
    });
    await waitFor(() => {
      expect(sorted()).toBe(false);
    });
    act(() => {
      result.current.mutate(true);
    });
    await waitFor(() => {
      expect(sorted()).toBe(true);
    });
    answer.open();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sorted()).toBe(true);
  });

  it("ORD-1.1: the server's word on the sort setting wins, whatever else is in flight elsewhere", async () => {
    server.use(
      withSession,
      http.patch(listPath, () =>
        HttpResponse.json({ ...listWith(), sortByCategory: true }),
      ),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(bananas, milk));
    const { result } = renderHook(
      () => ({
        sort: useSortByCategory(listId),
        // A change with no scope and no key, like another screen's.
        other: useMutation({ mutationFn: () => new Promise<void>(() => {}) }),
      }),
      { wrapper },
    );
    act(() => {
      result.current.other.mutate();
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(1);
    });

    act(() => {
      result.current.sort.mutate(false);
    });

    await waitFor(() => {
      expect(result.current.sort.isSuccess).toBe(true);
    });
    expect(client.getQueryData<ListWithItems>(key)?.sortByCategory).toBe(true);
  });

  it("ORD-1.1: an item's change waiting behind the sort change does not hold back the server's word on the sort", async () => {
    server.use(
      withSession,
      http.patch(listPath, () =>
        HttpResponse.json({ ...listWith(), sortByCategory: true }),
      ),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(bananas, milk));
    const { result } = renderHook(
      () => ({
        sort: useSortByCategory(listId),
        // An item's change: the list's scope, and the item's ID in its meta.
        item: useMutation({
          mutationFn: () => new Promise<void>(() => {}),
          scope: { id: `list-${listId}` },
          meta: { itemId: "an-item" },
        }),
      }),
      { wrapper },
    );
    act(() => {
      result.current.sort.mutate(false);
    });
    act(() => {
      result.current.item.mutate();
    });

    await waitFor(() => {
      expect(result.current.sort.isSuccess).toBe(true);
    });
    expect(client.getQueryData<ListWithItems>(key)?.sortByCategory).toBe(true);
  });

  it("ORD-1.1: a sort change in flight in one list does not hold back another list's", async () => {
    const otherList = "other-list";
    const held = gate();
    const received: string[] = [];
    server.use(
      withSession,
      http.patch(listPath, async () => {
        received.push("first");
        await held.opened;
        return HttpResponse.json(listWith());
      }),
      http.patch(`/api/lists/${otherList}`, () => {
        received.push("second");
        return HttpResponse.json(listWith());
      }),
      http.get("/api/lists/:id", () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith());
    client.setQueryData(["lists", otherList], listWith());
    const { result } = renderHook(
      () => ({
        first: useSortByCategory(listId),
        second: useSortByCategory(otherList),
      }),
      { wrapper },
    );

    act(() => {
      result.current.first.mutate(false);
    });
    await waitFor(() => {
      expect(received).toEqual(["first"]);
    });
    act(() => {
      result.current.second.mutate(false);
    });

    await waitFor(() => {
      expect(received).toEqual(["first", "second"]);
    });
    held.open();
  });

  it("a change touches only its own list: other queries run on and the list is asked once", async () => {
    let listReads = 0;
    let otherReads = 0;
    let answeredReads = 0;
    server.use(
      withSession,
      http.patch(itemPath(bananas.id), () => HttpResponse.json(bananas)),
      http.patch(listPath, () => HttpResponse.json(listWith(bananas))),
      http.get(listPath, () => {
        listReads += 1;
        return HttpResponse.json(listWith(bananas));
      }),
    );
    const { client, wrapper } = setup(listWith(bananas));
    const { result } = renderHook(
      () => ({
        update: useUpdateItem(listId, bananas.id),
        sort: useSortByCategory(listId),
        observed: useObservedList(),
        // A query of another screen, still waiting for its answer.
        elsewhere: useQuery({
          queryKey: ["elsewhere"],
          queryFn: () => {
            otherReads += 1;
            return new Promise<string>(() => {});
          },
        }),
        // And one that has its answer.
        answered: useQuery({
          queryKey: ["answered"],
          queryFn: () => {
            answeredReads += 1;
            return "x";
          },
          staleTime: Infinity,
        }),
        // A change with no scope and no key, in flight meanwhile.
        other: useMutation({ mutationFn: () => new Promise<void>(() => {}) }),
      }),
      { wrapper },
    );
    act(() => {
      result.current.other.mutate();
    });

    act(() => {
      result.current.update.mutate({ name: "Plantains" });
    });
    await waitFor(() => {
      expect(listReads).toBe(1);
    });
    act(() => {
      result.current.sort.mutate(false);
    });
    await waitFor(() => {
      expect(listReads).toBe(2);
    });

    expect(otherReads).toBe(1);
    expect(answeredReads).toBe(1);
    expect(client.getQueryState(["elsewhere"])?.fetchStatus).toBe("fetching");
  });
});

function useObservedList() {
  return useQuery({
    queryKey: key,
    queryFn: () => getList(listId),
    retry: false,
    staleTime: Infinity,
  });
}

describe("the item hooks, quota and rate refusals", () => {
  const quota =
    "You've reached the limit of 500 items on this list. Delete some to make room.";
  const answer = (status: number, code: string, message: string) =>
    HttpResponse.json({ error: { code, message } }, { status });

  it("LIM-3.1: a 409 on an add removes only its row and hands the name and text to onRefused", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, () =>
        answer(409, "quota_exceeded", quota),
      ),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith(milk));
    const onRefused = vi.fn(() => true);
    const { result } = renderHook(
      () => useAddItem(listId, bananas.id, onRefused),
      { wrapper },
    );

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(onRefused).toHaveBeenCalledWith("Bananas", quota);
    });
    expect(items()).toEqual([milk]);
    expect(shown).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("LIM-3.1: after the quota's refusal of an add, a waiting remove is not sent", async () => {
    const refusal = gate();
    const sent: string[] = [];
    server.use(
      withSession,
      http.post(`${listPath}/items`, async () => {
        sent.push("POST");
        await refusal.opened;
        return answer(409, "quota_exceeded", quota);
      }),
      http.delete(itemPath(bananas.id), () => {
        sent.push("DELETE");
        return new HttpResponse(null, { status: 204 });
      }),
      http.get(listPath, () => delay("infinite")),
    );
    const { client, wrapper } = setup(listWith(milk));
    const { result } = renderHook(
      () => ({
        add: useAddItem(listId, bananas.id, () => true),
        remove: useRemoveItem(listId, bananas.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.add.mutate({ name: "Bananas" });
      result.current.remove.mutate();
    });
    await waitFor(() => {
      expect(sent).toEqual(["POST"]);
    });
    refusal.open();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sent).toEqual(["POST"]);
  });

  it.each([
    [itemLimits.perList - 1, 1],
    [itemLimits.perList, 0],
  ])(
    "LIM-3.1: with %i items on the list, an add shows %i row before the answer",
    async (count, shown) => {
      let sent = false;
      server.use(
        withSession,
        http.post(`${listPath}/items`, () => {
          sent = true;
          return delay("infinite");
        }),
      );
      const full = Array.from({ length: count }, () => milk);
      const { wrapper, items } = setup(listWith(...full));
      const { result } = renderHook(() => useAddItem(listId, bananas.id), {
        wrapper,
      });

      act(() => {
        result.current.mutate({ name: "Bananas" });
      });

      await waitFor(() => {
        expect(sent).toBe(true);
      });
      expect(items()).toHaveLength(count + shown);
    },
  );

  it("LIM-3.1: when onRefused says it was not shown, the toast speaks", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, () =>
        answer(409, "quota_exceeded", quota),
      ),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper } = setup(listWith(milk));
    const { result } = renderHook(
      () => useAddItem(listId, bananas.id, () => false),
      { wrapper },
    );

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description: `Bananas wasn't saved. ${quota}`,
        }),
      );
    });
    shown.mockRestore();
  });

  it("LIM-3.1: a 409 without a text is a toast, never an empty box", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, () => answer(409, "quota_exceeded", "")),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper } = setup(listWith(milk));
    const onRefused = vi.fn(() => true);
    const { result } = renderHook(
      () => useAddItem(listId, bananas.id, onRefused),
      { wrapper },
    );

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledOnce();
    });
    expect(onRefused).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("LIM-3.1: a 429 on an add is a toast with the reason, never the box", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, () =>
        answer(
          429,
          "too_many_requests",
          "Too many changes at once. Try again in a minute.",
        ),
      ),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper } = setup(listWith(milk));
    const onRefused = vi.fn(() => true);
    const { result } = renderHook(
      () => useAddItem(listId, bananas.id, onRefused),
      { wrapper },
    );

    act(() => {
      result.current.mutate({ name: "Bananas" });
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "Bananas wasn't saved. Too many changes at once. Try again in a minute.",
        }),
      );
    });
    expect(onRefused).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("LIM-3.1: a refused undo says the quota's text in a toast", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      withSession,
      http.post(`${listPath}/items`, () =>
        answer(409, "quota_exceeded", quota),
      ),
      http.get(listPath, () => delay("infinite")),
    );
    const { wrapper, items } = setup(listWith(bananas));
    const { result } = renderHook(() => useRestoreItem(listId, milk.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(milk);
    });

    await waitFor(() => {
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          description: `${milk.name} wasn't saved. ${quota}`,
        }),
      );
    });
    expect(items()).toEqual([bananas]);
    shown.mockRestore();
  });
});

describe("the batch add", () => {
  const answered = (...ids: ListItem[]) =>
    http.post(`${listPath}/items/batch`, () =>
      HttpResponse.json({ items: ids }, { status: 201 }),
    );

  it("a refetch still open when the batch answers is cancelled, so its older answer does not take the added items out", async () => {
    const answerLate = gate();
    server.use(
      withSession,
      http.get(listPath, async () => {
        await answerLate.opened;
        return HttpResponse.json(listWith());
      }),
      answered(bananas),
    );
    const { client, wrapper, items } = setup(listWith());
    const refetch = client
      .query({
        queryKey: key,
        queryFn: () => getList(listId),
        staleTime: 0,
      })
      .catch(() => undefined);
    // A query of another screen, still waiting for its answer.
    void client.query({
      queryKey: ["elsewhere"],
      queryFn: () => new Promise<string>(() => {}),
    });
    const { result } = renderHook(() => useAddItems(listId), { wrapper });

    act(() => {
      result.current.mutate({ items: [bananas] });
    });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    answerLate.open();
    await refetch;

    expect(items()?.map((item) => item.id)).toEqual([bananas.id]);
    expect(client.getQueryState(["elsewhere"])?.fetchStatus).toBe("fetching");
  });

  it("APP-7.2: a failed item change beside a successful batch is loaded again", async () => {
    const batch = gate();
    let loads = 0;
    server.use(
      withSession,
      http.post(`${listPath}/items/batch`, async () => {
        await batch.opened;
        return HttpResponse.json({ items: [bananas] }, { status: 201 });
      }),
      http.patch(itemPath(milk.id), () => HttpResponse.error()),
      http.get(listPath, () => {
        loads += 1;
        return HttpResponse.json(listWith(milk, bananas));
      }),
    );
    const { client, wrapper } = setup(listWith(milk));
    const { result } = renderHook(
      () => ({
        // A screen that observes the list, so an invalidation loads it.
        list: useQuery({
          queryKey: key,
          queryFn: () => getList(listId),
          staleTime: Infinity,
        }),
        batch: useAddItems(listId),
        update: useUpdateItem(listId, milk.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.batch.mutate({ items: [bananas] });
      result.current.update.mutate({ note: "two" });
    });
    await waitFor(() => {
      expect(result.current.update.isError).toBe(true);
    });
    expect(loads).toBe(0);
    batch.open();

    await waitFor(() => {
      expect(loads).toBe(1);
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
  });

  it("an answered item the cache already holds is not put in twice", async () => {
    server.use(withSession, answered(bananas, milk));
    const { wrapper, items } = setup(listWith(bananas));
    const { result } = renderHook(() => useAddItems(listId), { wrapper });

    act(() => {
      result.current.mutate({ items: [bananas, milk] });
    });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(items()?.map((item) => item.id)).toEqual([bananas.id, milk.id]);
  });
});
