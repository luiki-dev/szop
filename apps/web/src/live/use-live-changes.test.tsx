// What is tested: what the app does with the stream of changes: when it is
// open, and what is fetched when. The stream, the clock and the server's
// answers are the test's own.
// Cases:
// - SYN-1.1: a list's event fetches the list, Lists and its people once
// - SYN-1.1: ten events in a second make two fetches
// - SYN-1.1: another list's event leaves the open one alone, and marks what is
//   not on the screen
// - SYN-1.1: null fetches everything
// - SYN-1.1: an event during a load is fetched after it (a first load of the
//   screen, and one no screen waits for)
// - SYN-1.1: another load on its way brings no second fetch
// - SYN-1.1: on a slow connection events that keep coming let each answer show
// - SYN-1.2: every opening fetches everything, but no first load twice
// - SYN-1.2: an opening during a fetch of what is shown fetches after it
// - SYN-1.2: no session, no stream
// - SYN-1.2: a hidden page has no stream; visible again, it opens one
// - SYN-1.2: a log out closes the stream, and nothing is left waiting, also
//   for a load on its way
// - SYN-1.2: another user gets another stream, the same one keeps it
// - SYN-1.2: React's strict mode leaves one stream open
// - SYN-1.3: an event during my changes waits for the last of them
// - SYN-1.3: a change outside the lists holds no event back
// - SYN-1.3: my change before the first opening fetches nothing by itself

import { StrictMode, type ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { streams } from "../test/event-source.ts";
import { useLiveChanges } from "./use-live-changes.ts";

const open = "0197a3c2-0000-7000-8000-000000000001";
const other = "0197a3c2-0000-7000-8000-000000000002";
const user = (email: string) => ({
  user: { name: "Ala", email, isAnonymous: false },
});

// What was asked for, in turn. An answer comes at once, or when the test lets it.
let asked: string[];
let held: (() => void)[] | null;
const load = (what: string) => () => {
  asked.push(what);
  return held === null
    ? Promise.resolve(what)
    : new Promise<string>((resolve) => {
        held?.push(() => {
          resolve(what);
        });
      });
};
const answerAll = async () => {
  const waiting = held;
  held = null;
  for (const answer of waiting ?? []) answer();
  await wait(0);
};

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const say = async (list: string | null) => {
  streams()[0]?.says("change", { list });
  await wait(0);
};

let visibility: DocumentVisibilityState;
const becomes = async (state: DocumentVisibilityState) => {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await wait(0);
};

let mine: { start: () => void; end: () => void }[];
function Mine({ of = "lists", list }: { of?: string; list: string }) {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const change = useMutation({
    mutationKey: [of, list],
    mutationFn: () => promise,
  });
  mine.push({
    start: () => {
      change.mutate();
    },
    end: () => {
      resolve(undefined);
    },
  });
  return null;
}

function Screen() {
  useLiveChanges();
  useQuery({ queryKey: ["lists"], queryFn: load("lists") });
  useQuery({ queryKey: ["lists", open], queryFn: load("open") });
  useQuery({ queryKey: ["sharing", open], queryFn: load("people") });
  return null;
}

async function show({
  session = user("ala@example.com"),
  around = (page) => page,
  opened = true,
}: {
  session?: object | null;
  around?: (page: ReactNode) => ReactNode;
  opened?: boolean;
} = {}) {
  const client = new QueryClient({
    // What the hook asks for, not what a mount does.
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["session"], session);
  const view = render(
    around(
      <QueryClientProvider client={client}>
        <Screen />
      </QueryClientProvider>,
    ),
  );
  await wait(0);
  if (opened) {
    streams()[0]?.opens();
    // The opening's own second of rest.
    await wait(1000);
    asked = [];
  }
  return { client, ...view };
}

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  held = null;
  mine = [];
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visibility,
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("SYN-1.1: a list's event fetches the list, Lists and its people once", async () => {
  await show();

  await say(open);
  await wait(5000);

  expect(asked.toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.1: ten events in a second make two fetches", async () => {
  await show();

  for (let n = 0; n < 10; n++) {
    await say(open);
    await wait(90);
  }
  await wait(5000);

  expect(asked.filter((what) => what === "open")).toHaveLength(2);
  expect(asked.filter((what) => what === "lists")).toHaveLength(2);
});

test("SYN-1.1: another list's event leaves the open one alone, and marks what is not on the screen", async () => {
  const { client } = await show();
  client.setQueryData(["lists", other], "other");

  await say(other);

  expect(asked).toEqual(["lists"]);
  expect(client.getQueryState(["lists", other])?.isInvalidated).toBe(true);
});

test("SYN-1.1: null fetches everything", async () => {
  const { client } = await show();
  client.setQueryData(["lists", other], "other");
  client.setQueryData(["catalog"], "catalog");

  await say(null);

  expect(asked.toSorted()).toEqual(["lists", "open", "people"]);
  expect(client.getQueryState(["lists", other])?.isInvalidated).toBe(true);
  expect(client.getQueryState(["catalog"])?.isInvalidated).toBe(false);
});

test.each([open, null])(
  "SYN-1.1: an event during the screen's first load is fetched after it (%s)",
  async (list) => {
    held = [];
    const { client } = await show({ opened: false });
    expect(asked).toEqual(["lists", "open", "people"]);

    await say(list);
    await wait(5000);
    expect(asked).toHaveLength(3);
    await answerAll();

    // At once: the screen has shown the old answer long enough.
    expect(asked.slice(3).toSorted()).toEqual(["lists", "open", "people"]);
    expect(client.isFetching()).toBe(0);
  },
);

test("SYN-1.1: an event during a load no screen waits for marks its answer", async () => {
  const { client } = await show();
  held = [];
  void client.query({ queryKey: ["lists", other], queryFn: load("other") });

  await say(other);
  await answerAll();
  await wait(1000);

  expect(client.getQueryState(["lists", other])).toMatchObject({
    data: "other",
    isInvalidated: true,
  });
});

test("SYN-1.1: another load on its way brings no second fetch", async () => {
  const { client } = await show();
  held = [];
  void client.query({ queryKey: ["catalog"], queryFn: load("catalog") });
  const [catalog] = held;
  held = null;

  await say(open);
  catalog?.();
  await wait(5000);

  expect(asked.toSorted()).toEqual(["catalog", "lists", "open", "people"]);
});

test("SYN-1.1: on a slow connection events that keep coming let each answer show", async () => {
  await show();
  held = [];

  for (let n = 0; n < 5; n++) {
    await say(open);
    await wait(900);
  }
  expect(asked.toSorted()).toEqual(["lists", "open", "people"]);

  await answerAll();
  await wait(5000);
  expect(asked.slice(3).toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.2: every opening fetches everything, but no first load twice", async () => {
  held = [];
  await show({ opened: false });
  streams()[0]?.opens();
  await wait(0);
  await answerAll();
  await wait(5000);
  expect(asked).toEqual(["lists", "open", "people"]);

  streams()[0]?.drops();
  streams()[0]?.opens();
  await wait(0);
  expect(asked.slice(3).toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.2: an opening during a fetch of what is shown fetches after it", async () => {
  await show();
  held = [];
  await say(open);
  expect(asked).toHaveLength(3);

  streams()[0]?.drops();
  streams()[0]?.opens();
  await wait(5000);
  expect(asked).toHaveLength(3);
  await answerAll();
  await wait(1000);

  expect(asked.slice(3).toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.2: no session, no stream", async () => {
  const { client } = await show({ session: null, opened: false });
  expect(streams()).toEqual([]);

  // A guest's is a session too.
  act(() => {
    client.setQueryData(["session"], {
      user: { name: "Guest", email: "g@example.com", isAnonymous: true },
    });
  });
  await wait(0);
  expect(streams()).toHaveLength(1);
});

test("SYN-1.2: a hidden page has no stream; visible again, it opens one", async () => {
  await show();

  await becomes("hidden");
  expect(streams()).toEqual([]);
  await wait(120_000);
  expect(streams()).toEqual([]);
  expect(asked).toEqual([]);

  await becomes("visible");
  expect(streams()).toHaveLength(1);
  streams()[0]?.opens();
  await wait(0);
  expect(asked.toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.2: a log out closes the stream, and nothing is left waiting", async () => {
  const { client } = await show();
  await say(open);
  await say(open);
  asked = [];

  act(() => {
    client.setQueryData(["session"], null);
  });
  await wait(0);

  expect(streams()).toEqual([]);
  await wait(120_000);
  expect(streams()).toEqual([]);
  expect(asked).toEqual([]);
});

test("SYN-1.2: after a log out the end of a load fetches nothing", async () => {
  const { client } = await show();
  held = [];
  await say(open);
  await say(open);
  await wait(2000);

  act(() => {
    client.setQueryData(["session"], null);
  });
  await wait(0);
  await answerAll();
  await wait(5000);

  expect(asked).toHaveLength(3);
});

test("SYN-1.2: another user gets another stream, the same one keeps it", async () => {
  const { client } = await show();
  const [first] = streams();

  act(() => {
    client.setQueryData(["session"], {
      user: { ...user("ala@example.com").user, name: "Alicja" },
    });
  });
  await wait(0);
  expect(streams()).toEqual([first]);

  act(() => {
    client.setQueryData(["session"], user("ola@example.com"));
  });
  await wait(0);
  expect(streams()).toHaveLength(1);
  expect(streams()[0]).not.toBe(first);
});

test("SYN-1.2: React's strict mode leaves one stream open", async () => {
  const { unmount } = await show({
    around: (page) => <StrictMode>{page}</StrictMode>,
  });
  expect(streams()).toHaveLength(1);

  unmount();
  expect(streams()).toEqual([]);
});

test("SYN-1.3: an event during my changes waits for the last of them", async () => {
  const { client } = await show();
  render(
    <QueryClientProvider client={client}>
      <Mine list={open} />
      <Mine list={other} />
    </QueryClientProvider>,
  );
  const [first, second] = mine;

  act(() => first?.start());
  await say(open);
  await wait(5000);
  expect(asked).toEqual([]);

  act(() => second?.start());
  first?.end();
  await wait(5000);
  expect(asked).toEqual([]);

  second?.end();
  await wait(0);
  expect(asked.toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.3: a change outside the lists holds no event back", async () => {
  const { client } = await show();
  render(
    <QueryClientProvider client={client}>
      <Mine of="catalog" list={open} />
    </QueryClientProvider>,
  );

  act(() => mine[0]?.start());
  await say(open);

  expect(asked.toSorted()).toEqual(["lists", "open", "people"]);
});

test("SYN-1.3: my change before the first opening fetches nothing by itself", async () => {
  const { client } = await show({ opened: false });
  render(
    <QueryClientProvider client={client}>
      <Mine list={open} />
    </QueryClientProvider>,
  );

  act(() => mine[0]?.start());
  mine[0]?.end();
  await wait(5000);

  expect(asked).toHaveLength(3);
});
