// What is tested: the hooks that create, rename and delete lists
// (use-lists.ts): what the cache holds after each.
//
// Cases:
// - the lists hooks:
//   - LST-1.1: a created list is kept for its screen and refreshes the lists,
//     not the other lists' screens
//   - NFR-3.4: a created list is in the lists cache before the move
//   - NFR-3.4: a created list comes first, the others keep their order, and
//     none is there twice
//   - LST-1.1: a created list's screen starts with no items
//   - LST-4.1: a list made from another one is asked for when its screen opens
//   - LST-1.2: a renamed list is kept for its screen
//   - LST-1.2: a renamed list has its new name on Lists before the move there
//   - LST-1.2: a rename answered after a newer sort setting leaves the sort as
//     set
//   - NET-1.4: renames of one list run one after the other, and an answer with
//     more waiting does not overwrite them
//   - NET-1.5: two renames that both fail end at the name before them
//   - NET-1.4: the answer of the last rename is kept, also when it differs from
//     the name sent
//   - NET-1.4: a rename waits for no rename of another list
//   - NET-1.4: a rename cancels the reads of its own list only
//   - ITM-1.1: a rename keeps the items of the list on its screen
//   - NET-1.2: offline a write fails with an error, not a pause, and is not
//     sent
//   - LST-1.3: a deleted list leaves the cache, the other lists stay

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { server } from "../test/server.ts";
import { bananas, listWith } from "../test/items.ts";
import { threeLists } from "../test/lists.ts";
import {
  useCreateList,
  useDeleteLists,
  useList,
  useLists,
  useRenameList,
} from "./use-lists.ts";

const [party] = threeLists;
const id = party?.id ?? "";

function wrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("the lists hooks", () => {
  it("LST-1.1: a created list is kept for its screen and refreshes the lists, not the other lists' screens", async () => {
    const calls = { lists: 0, list: 0 };
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get("/api/lists", () => {
        calls.lists += 1;
        return HttpResponse.json({ lists: threeLists });
      }),
      http.get(`/api/lists/${id}`, () => {
        calls.list += 1;
        return HttpResponse.json(listWith());
      }),
      http.post("/api/lists", () =>
        HttpResponse.json({ ...party, name: "Fresh" }, { status: 201 }),
      ),
    );
    const client = new QueryClient();
    const { result } = renderHook(
      () => ({
        lists: useLists(),
        list: useList(id),
        create: useCreateList(),
      }),
      { wrapper: wrapper(client) },
    );
    await waitFor(() => {
      expect(result.current.lists.isSuccess).toBe(true);
      expect(result.current.list.isSuccess).toBe(true);
    });

    result.current.create.mutate({ id, name: "Fresh" });

    await waitFor(() => {
      expect(calls.lists).toBe(2);
    });
    expect(client.getQueryData(["lists", id])).toMatchObject({ name: "Fresh" });
    expect(calls.list).toBe(1);
  });

  it("NFR-3.4: a created list is in the lists cache before the move", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
      http.post("/api/lists", () =>
        HttpResponse.json({ ...party, name: "Fresh" }, { status: 201 }),
      ),
    );
    const client = new QueryClient();
    client.setQueryData(["lists"], []);
    const { result } = renderHook(() => useCreateList(), {
      wrapper: wrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ id, name: "Fresh" });
    });

    expect(client.getQueryData(["lists"])).toMatchObject([
      { id, name: "Fresh" },
    ]);
  });

  it("NFR-3.4: a created list comes first, the others keep their order, and none is there twice", async () => {
    const [newest, middle, oldest] = threeLists;
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
      http.post("/api/lists", () =>
        HttpResponse.json({ ...oldest, name: "Fresh" }, { status: 201 }),
      ),
    );
    const client = new QueryClient();
    client.setQueryData(["lists"], [newest, middle, oldest]);
    const { result } = renderHook(() => useCreateList(), {
      wrapper: wrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ id: oldest?.id ?? "", name: "Fresh" });
    });

    expect(client.getQueryData(["lists"])).toEqual([
      { ...oldest, name: "Fresh" },
      newest,
      middle,
    ]);
  });

  it("LST-1.1: a created list's screen starts with no items", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
      http.post("/api/lists", () =>
        HttpResponse.json({ ...party, name: "Fresh" }, { status: 201 }),
      ),
    );
    const client = new QueryClient();
    const { result } = renderHook(() => useCreateList(), {
      wrapper: wrapper(client),
    });

    await act(async () => {
      await result.current.mutateAsync({ id, name: "Fresh" });
    });

    expect(client.getQueryData(["lists", id])).toEqual({
      ...party,
      name: "Fresh",
      items: [],
      categoryOrder: null,
      people: [],
      catalog: null,
      note: null,
    });
  });

  it("LST-4.1: a list made from another one is asked for when its screen opens", async () => {
    server.use(
      http.post("/api/lists", () => HttpResponse.json(party, { status: 201 })),
      http.get(`/api/lists/${id}`, () => HttpResponse.json(listWith(bananas))),
    );
    const client = new QueryClient();
    const create = renderHook(() => useCreateList(), {
      wrapper: wrapper(client),
    });
    await act(async () => {
      await create.result.current.mutateAsync({ id, name: "Party" });
    });

    const { result } = renderHook(() => useList(id), {
      wrapper: wrapper(client),
    });

    await waitFor(() => {
      expect(result.current.data?.items).toEqual([bananas]);
    });
  });

  it("LST-1.2: a renamed list has its new name on Lists before the move there", async () => {
    server.use(
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...party, name: "Renamed" }),
      ),
    );
    const client = new QueryClient();
    client.setQueryData(["lists"], threeLists);
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    await act(() => result.current.mutateAsync("Renamed"));

    expect(client.getQueryData(["lists"])).toMatchObject([
      { name: "Renamed" },
      { name: threeLists[1]?.name },
      { name: threeLists[2]?.name },
    ]);
    expect(client.getQueryState(["lists"])?.isInvalidated).toBe(true);
  });

  it("LST-1.2: a renamed list is kept for its screen", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...party, name: "Renamed" }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    );
    const client = new QueryClient();
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    result.current.mutate("Renamed");

    await waitFor(() => {
      expect(client.getQueryData(["lists", id])).toMatchObject({
        name: "Renamed",
      });
    });
  });

  it("NET-1.4: renames of one list run one after the other, and an answer with more waiting does not overwrite them", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let releaseSecond: () => void = () => undefined;
    const secondGate = new Promise<void>((resolve) => {
      releaseSecond = resolve;
    });
    const sent: string[] = [];
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, async ({ request }) => {
        const { name } = (await request.json()) as { name: string };
        sent.push(name);
        await (name === "First" ? gate : secondGate);
        return HttpResponse.json({ ...party, name: `Server ${name}` });
      }),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get(`/api/lists/${id}`, () => new Promise(() => undefined)),
    );
    const client = new QueryClient();
    client.setQueryData(["lists", id], listWith());
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    act(() => {
      result.current.mutate("First");
      result.current.mutate("Second");
    });
    await waitFor(() => {
      expect(sent).toEqual(["First"]);
    });
    expect(client.getQueryData(["lists", id])).toMatchObject({
      name: "Second",
    });

    release();
    await waitFor(() => {
      expect(sent).toEqual(["First", "Second"]);
    });
    expect(client.getQueryData(["lists", id])).toMatchObject({
      name: "Second",
    });

    releaseSecond();
    await waitFor(() => {
      expect(client.getQueryData(["lists", id])).toMatchObject({
        name: "Server Second",
      });
    });
  });

  it("LST-1.2: a rename answered after a newer sort setting leaves the sort as set", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...party, name: "Renamed", sortByCategory: true }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      http.get(`/api/lists/${id}`, () => new Promise(() => undefined)),
    );
    const client = new QueryClient();
    client.setQueryData(["lists", id], {
      ...listWith(),
      sortByCategory: false,
    });
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    await act(() => result.current.mutateAsync("Renamed"));

    expect(client.getQueryData(["lists", id])).toMatchObject({
      name: "Renamed",
      sortByCategory: false,
    });
  });

  it("NET-1.5: two renames that both fail end at the name before them", async () => {
    let answer = (): void => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, async () => {
        await answered;
        return new HttpResponse(null, { status: 500 });
      }),
      http.get(`/api/lists/${id}`, () => new Promise(() => undefined)),
    );
    const client = new QueryClient();
    client.setQueryData(["lists", id], listWith());
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    act(() => {
      result.current.mutate("First");
      result.current.mutate("Second");
    });
    await waitFor(() => {
      expect(client.getQueryData(["lists", id])).toMatchObject({
        name: "Second",
      });
    });
    answer();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(client.getQueryData(["lists", id])).toMatchObject({
      name: party?.name,
    });
  });

  it("NET-1.4: the answer of the last rename is kept, also when it differs from the name sent", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...party, name: "From the server" }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    );
    const client = new QueryClient();
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    result.current.mutate("Sent");

    await waitFor(() => {
      expect(client.getQueryData(["lists", id])).toMatchObject({
        name: "From the server",
      });
    });
  });

  it("NET-1.4: a rename waits for no rename of another list", async () => {
    const other = threeLists[1]?.id ?? "";
    const gate = new Promise<void>(() => undefined);
    const sent: string[] = [];
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, async () => {
        sent.push(id);
        await gate;
        return HttpResponse.json(party);
      }),
      http.patch(`/api/lists/${other}`, () => {
        sent.push(other);
        return HttpResponse.json(threeLists[1]);
      }),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    );
    const client = new QueryClient();
    const { result } = renderHook(
      () => ({ one: useRenameList(id), two: useRenameList(other) }),
      { wrapper: wrapper(client) },
    );

    act(() => {
      result.current.one.mutate("A");
      result.current.two.mutate("B");
    });

    await waitFor(() => {
      expect(sent).toEqual([id, other]);
    });
  });

  it("NET-1.4: a rename cancels the reads of its own list only", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...party, name: "Renamed" }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    );
    const client = new QueryClient();
    void client.query({
      queryKey: ["lists"],
      queryFn: async () => {
        await gate;
        return "the lists";
      },
    });
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    result.current.mutate("Renamed");
    await waitFor(() => {
      expect(client.getQueryData(["lists", id])).toMatchObject({
        name: "Renamed",
      });
    });
    release();

    await waitFor(() => {
      expect(client.getQueryData(["lists"])).toBe("the lists");
    });
  });

  it("ITM-1.1: a rename keeps the items of the list on its screen", async () => {
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...party, name: "Renamed" }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
    );
    const client = new QueryClient();
    client.setQueryData(["lists", id], listWith(bananas));
    const { result } = renderHook(() => useRenameList(id), {
      wrapper: wrapper(client),
    });

    result.current.mutate("Renamed");

    await waitFor(() => {
      expect(client.getQueryData(["lists", id])).toMatchObject({
        name: "Renamed",
        items: [bananas],
      });
    });
  });

  it("NET-1.2: offline a write fails with an error, not a pause, and is not sent", async () => {
    onlineManager.setOnline(false);
    const sent = vi.fn(() => HttpResponse.json({}));
    server.use(
      http.post("/api/lists", sent),
      http.patch(`/api/lists/${id}`, sent),
    );
    const { result } = renderHook(
      () => ({ create: useCreateList(), rename: useRenameList(id) }),
      { wrapper: wrapper(new QueryClient()) },
    );

    result.current.create.mutate({ id, name: "X" });
    result.current.rename.mutate("X");

    await waitFor(() => {
      expect(result.current.create.isError).toBe(true);
      expect(result.current.rename.isError).toBe(true);
    });
    expect(sent).not.toHaveBeenCalled();
  });

  it("LST-1.3: a deleted list leaves the cache, the other lists stay", async () => {
    const [, other] = threeLists;
    server.use(
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.delete(
        `/api/lists/${id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    const client = new QueryClient();
    client.setQueryData(["lists", id], party);
    client.setQueryData(["lists", other?.id], other);
    const { result } = renderHook(() => useDeleteLists(), {
      wrapper: wrapper(client),
    });

    result.current.mutate([id]);

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
    expect(client.getQueryData(["lists", id])).toBeUndefined();
    expect(client.getQueryData(["lists", other?.id])).toEqual(other);
  });
});
