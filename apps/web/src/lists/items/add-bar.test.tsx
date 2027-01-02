// What is tested: the field that adds items: the adds, the focus it reports,
// the suggestions, a pick, the quantity step, the duplicate question, the
// offer to save a name to the catalog, and a refused add.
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
//   - a submit never loads the page again
//   - tells the haul when the field gains and loses the focus, and when the
//     catalog link does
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
// - AddBar, the suggestions:
//   - CAT-5.3: a suggestion starts with its category's icon
//   - ITM-2.1 and ITM-2.7: one letter shows five products above the field, the
//     best one last, with the path and the price
//   - ITM-2.7: the arrow up highlights the nearest one and leaves the text; a
//     changed text drops the highlight
//   - ITM-2.1: Esc closes the box and keeps the text, and the next letter opens
//     it
//   - ITM-2.1: no box without a catalog, a match or the focus
//   - ITM-2.7: a catalog that reorders the rows drops the highlight, and one
//     that does not keeps it
//   - ITM-2.3: after Esc or a blur with a highlight, Enter adds the typed text
//   - ITM-2.1: a catalog that arrives after the text opens the box
//   - APP-6.1: one match is announced as "1 suggestion"
// - AddBar, a pick:
//   - ITM-2.2 and ITM-2.3: each way to pick (a tap, the arrow up with Enter, a
//     product's full name) adds the product with its category, unit and price,
//     and no quantity; Enter after the pick leaves the field empty
//   - ITM-2.5: Enter without a highlight adds the text alone, and asks for its
//     quantity with no unit
//   - ITM-2.5: with Ask for quantity off, an item of one's own asks nothing
//   - ITM-2.3: Enter that ends a composition, told by either sign, adds
//     nothing, highlighted or not; another key in a composition is left alone
// - AddBar, the quantity step:
//   - ITM-2.5: the field is empty, named after the item, with its unit and a
//     numeric keyboard
//   - ITM-2.5: Enter or Done saves the number once, to the added item, and
//     returns to the add field
//   - ITM-2.5: an empty quantity sends nothing
//   - ITM-2.5: what is not a number shows the edit form's message and stays,
//     until it is corrected
//   - ITM-2.9: a blur by switching to another app saves nothing and keeps the
//     step and its text; a blur within the page saves once
//   - ITM-2.5: leaving the step with a number, an empty field or what is not a
//     number: only the number is saved, and the focus is not taken back
//   - ORD-1.8: a tap elsewhere keeps the step in its place until the click
//   - ITM-2.5: coming back during the tap keeps the step, and the same number
//     or what is not one is not sent again
//   - ITM-2.5: without a unit the field has no description, and a press on
//     Done leaves the focus in it
//   - APP-6.1: Tab reaches Done without ending the step, and Done saves once
//   - ITM-2.8: with Ask for quantity off, a pick leaves the focus in the add
//     field
//   - ITM-2.5: Enter that ends a composition, told by either sign, does not
//     save
//   - ITM-2.5: the quantity waits for the add, and the next add is an item of
//     its own
//   - the step ends when its add fails, also on a full list, where no row was
//     drawn
//   - the step ends when the item is removed or the list is gone
// - AddBar, a pick refused by the quota (LIM-3.1):
//   - during the quantity step, returns to the name with its text and the
//     message, and drops the quantity
//   - an own item refused by the server takes its step and its offer, and the
//     name is back
//   - after the step, sends no quantity for the item that was never made
//   - during another item's step, leaves that step
// - AddBar, the duplicate question (ITM-4):
//   - ITM-4.1: each way to add (Enter, Add, a pick) asks about an item on the
//     list and about one in the haul, and sends nothing
//   - ITM-4.1: ✕, Esc in the field or on a button, and a new letter close it
//     and keep the text
//   - ITM-4.1: the one on the list is asked about before the haul's, then the
//     newest
//   - ITM-4.1: Enter that ends a composition does not ask
//   - ITM-4.2: what the main button says, by the item's quantity and unit, and
//     no such button at the largest quantity
//   - UNT-1.3: the question says the label where the unit is gone
//   - ITM-4.2: the question follows the item while it is open, and the focus
//     stays on its button
//   - ITM-4.2: an item that goes closes the question, keeps the text, and gives
//     the focus back from a button, once; the item coming back does not ask
//     again, and neither does a list that is gone
//   - ITM-4.2: Increase sends the step, shows the new quantity, empties the
//     field, and leaves an item of the haul in the haul; the question closes
//     a moment later
//   - a second press on Increase within the moment does nothing, also near
//     the largest quantity, and does not start the moment again; typing closes
//     the question at once; an earlier moment does not close a new question;
//     Add separately within the moment adds nothing
//   - ITM-4.2: an increase that fails restores the quantity, with the toast
//   - ITM-4.2: Add separately adds typed text, and a pick with its quantity
//     step when that is on, without asking again, and brings the focus to the
//     field when the button did not take it
//   - APP-6.1: a screen reader hears the question, the field points at it, and
//     the buttons follow the order on the screen
//   - ORD-1.8: opening, tabbing through and closing never says the focus is
//     gone
//   - a press on the question leaves the focus in the field, and leaving both
//     is told
//   - ORD-1.8: leaving the question from one of its buttons is told, and the
//     focus is not taken back
//   - the question takes the place of a refusal, when the refused name is added
//     again
//   - ITM-4.1: an item renamed to another name closes the question and keeps
//     the text; in other letters it keeps the question
//   - ITM-4.2: while the item's unit is not known yet, without a catalog or
//     with one that lacks it, only Add separately shows, and Increase comes
//     with the catalog
//   - LIM-3.1: a refusal that arrives while the question is open shows alone,
//     and Enter brings the question back
// - AddBar, Save to catalog (ITM-3):
//   - ITM-3.1: a name the catalog lacks is offered, named as added, with the
//     focus kept, as a sentence and its action; Add separately offers it too
//   - ITM-3.1: with Ask for quantity on, the offer shows after the step, done
//     or left, not during it
//   - ITM-3.1: a product, Increase and an unknown catalog offer nothing
//   - ITM-3.1: ✕, Esc and the next letter close the offer; ✕ brings the focus
//     to the field when the button did not take it
//   - ITM-3.1: an increase takes away an offer that waits under a refusal
//   - ITM-3.1: the next add replaces it; a refused or failed add, an item
//     removed or renamed, and a name that became a product take it away
//   - ITM-3.2: the form opens with the name and sends nothing until Save;
//     Cancel leaves the offer
//   - ITM-3.2, PRD-1.4: Save creates the product, gives the item its category,
//     unit and price, and the new product is suggested next
//   - ITM-3.2: a name-only form changes nothing on the item, which keeps its
//     name; an item that went is left alone, one in the haul is not; what the
//     item was given meanwhile stays where the form's field is empty
//   - APP-6.1: the form opens from the keyboard, and Esc returns the focus to
//     the field; Esc then closes the offer
//   - APP-6.1: the field shows the focus ring after the form only when the
//     keyboard opened it
//   - ITM-3.1: an offer made while the form of another is open stays after its
//     Save
//   - ITM-3.1: an offer goes with a list that is gone, and Save changes no item
//   - ITM-3.2: a save answered after the bar is gone gives the item its
//     category, unit and price, and changes no item that was taken off
//     meanwhile
//   - ORD-1.8: a press on the offer keeps the focus in the field, and leaving
//     the bar is told
//   - APP-6.1: Esc in the field while the form is open closes the form and
//     leaves the offer
//   - ITM-3.1: two adds of unknown names, the first fails: the second's offer
//     stays
//   - ITM-3.2: Save while the item's add waits sends the update after the add;
//     an add that fails before or after Save sends no update
// - AddBar, on somebody else's list:
//   - SHR-5.2: a pick of my product lands in the owner's category and unit
//   - SHR-5.3: in another currency the price stays behind
//   - SHR-5.2: the duplicate question counts by the owner's unit
//   - SHR-5.4: Save to catalog saves mine, and the item takes it as the list
//     does

import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
  skipToken,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  itemLimits,
  type CatalogResponse,
  type ListItem,
  type ListWithItems,
} from "@szop/shared";
import { smallCatalog } from "../../test/catalog.ts";
import { bananas, listId, listWith, milk } from "../../test/items.ts";
import { server } from "../../test/server.ts";
import { icons } from "../../test/icons.ts";
import * as toasts from "../../shell/toasts.tsx";
import { storeAskQuantity } from "../../shell/ask-quantity.ts";
import { stubMatchMedia } from "../../test/match-media.ts";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { useList } from "../use-lists.ts";
import { AddBar } from "./add-bar.tsx";

// My own list, in the catalog's currency.
const mine = { catalog: null, currency: "EUR" as const };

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
          unitLabel: null,
          price: null,
          categoryId: null,
          note: null,
          checkedAt: null,
          checkedBy: null,
        },
        { status: 201 },
      );
    }),
  );
  const onFocusChange = vi.fn();
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AddBar
          listId={listId}
          listName="Weekend groceries"
          catalog={undefined}
          list={mine}
          items={undefined}
          onFocusChange={onFocusChange}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return {
    posts,
    onFocusChange,
    unmount,
    field: () =>
      screen.getByRole("combobox", {
        name: "Add an item to Weekend groceries",
      }),
  };
}

// Off by default (ITM-2.8); the blocks about the quantity step turn it on.
beforeEach(() => {
  storeAskQuantity(false);
});
const asking = () => {
  storeAskQuantity(true);
};

describe("AddBar", () => {
  it("ITM-2.4: two fast adds are each sent with the ID of their own row", async () => {
    const posts: { id: string; name: string }[] = [];
    server.use(
      http.post(`/api/lists/${listId}/items`, async ({ request }) => {
        const body = (await request.json()) as { id: string; name: string };
        posts.push(body);
        await delay(200);
        return created(body);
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
        <MemoryRouter>
          <AddBar
            listId={listId}
            listName="L"
            catalog={undefined}
            list={mine}
            items={undefined}
            onFocusChange={() => undefined}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await userEvent.type(
      screen.getByRole("combobox", { name: "Add an item to L" }),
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

    const add = screen.getByRole("button", { name: "Add" });
    expect(add).toBeDisabled();
    await userEvent.type(field(), "   {Enter}");
    expect(add).toBeDisabled();
    // A press on the disabled button keeps the phone's keyboard open.
    expect(fireEvent.mouseDown(add.parentElement ?? add)).toBe(false);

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
    expect(field()).toHaveAttribute("data-protonpass-ignore", "true");
    expect(field()).toHaveAttribute("autocomplete", "off");
  });

  it("a submit never loads the page again", async () => {
    asking();
    const { field } = setup();
    expect(fireEvent.submit(field())).toBe(false);
    cleanup();

    const step = smartSetup();
    await userEvent.type(step.field(), "milk{Enter}");
    expect(fireEvent.submit(quantity())).toBe(false);
  });

  it("tells the haul when the catalog link gains and loses the focus", () => {
    const { onFocusChange } = setup();
    const link = screen.getByRole("link", { name: "Add from the catalog" });

    act(() => {
      link.focus();
    });
    expect(onFocusChange.mock.calls).toEqual([[true]]);
    act(() => {
      link.blur();
    });
    expect(onFocusChange.mock.calls).toEqual([[true], [false]]);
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
    // jsdom's frame timer is a setTimeout: one left on the fake clock would stop
    // requestAnimationFrame for every later test in this file.
    act(() => {
      vi.runOnlyPendingTimers();
    });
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
      quantity: null,
      unitId: null,
      unitLabel: null,
      price: null,
      categoryId: null,
      note: null,
      checkedAt: null,
      checkedBy: null,
      ...body,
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
        <MemoryRouter>
          <AddBar
            listId={listId}
            listName="L"
            catalog={undefined}
            list={mine}
            items={undefined}
            onFocusChange={() => undefined}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return {
      ...view,
      client,
      field: () => screen.getByRole("combobox", { name: "Add an item to L" }),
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
            checkedBy: null,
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
    await adds.arrived(1);
    await waitFor(() => {
      expect(rows()?.map((row) => row.name)).toEqual(["Milk", "Eggs"]);
    });
    adds.release(1);

    expect(await screen.findByRole("alert")).toHaveTextContent(quota);
    // The second add goes after the first's answer, one queue per list.
    await adds.arrived(2);
    adds.release(2);
    await waitFor(() => {
      expect(rows()?.map((row) => row.name)).toEqual(["Eggs"]);
    });
    expect(field()).toHaveValue("Milk");
  });
});

// An item's category and unit are UUIDs, or its answer is not read.
const uuid = (id: string) =>
  id.replace(
    /^([cpu])(\d+)$/,
    (_, kind: string, n: string) =>
      `0198c000-0000-7000-8000-${kind === "u" ? "a" : kind === "p" ? "b" : "c"}${n.padStart(11, "0")}`,
  );
// The catalog's Milk with a price, so a pick shows all it copies.
const priced: CatalogResponse = {
  units: smallCatalog.units.map((unit) => ({ ...unit, id: uuid(unit.id) })),
  categories: smallCatalog.categories.map((category) => ({
    ...category,
    id: uuid(category.id),
    parentId: category.parentId && uuid(category.parentId),
  })),
  products: smallCatalog.products.map((product) => ({
    ...product,
    id: uuid(product.id),
    categoryId: uuid(product.categoryId),
    unitId: product.unitId && uuid(product.unitId),
    price: product.id === "p3" ? 129 : null,
  })),
  timesListed: {},
  currency: "EUR",
};

// The bar as the list page draws it: the items come from the cached list.
// The catalog comes from the cache, as on the page, so a saved product reaches
// the bar.
function Page({
  onFocusChange,
}: {
  onFocusChange: (focused: boolean) => void;
}) {
  const list = useList(listId, false);
  // The query only wakes the page; the value is read at once, so a catalog set
  // before a render is in it.
  useQuery({ queryKey: ["catalog"], queryFn: skipToken });
  const catalog = useQueryClient().getQueryData<CatalogResponse>(["catalog"]);
  return (
    <AddBar
      listId={listId}
      listName="L"
      catalog={catalog}
      list={{
        catalog: list.data?.catalog ?? null,
        currency: list.data?.currency ?? "EUR",
      }}
      items={list.data?.items}
      onFocusChange={onFocusChange}
    />
  );
}

function smartSetup(
  catalog: CatalogResponse | null = priced,
  ...items: ListItem[]
) {
  const posts: Record<string, unknown>[] = [];
  const patches: { id: string; body: unknown }[] = [];
  server.use(
    http.get(`/api/lists/${listId}`, () => delay("infinite")),
    http.post(`/api/lists/${listId}/items`, async ({ request }) => {
      const body = (await request.json()) as { id: string; name: string };
      posts.push(body);
      return created(body);
    }),
    http.patch(
      `/api/lists/${listId}/items/:id`,
      async ({ request, params }) => {
        const body = await request.json();
        patches.push({ id: String(params.id), body });
        return HttpResponse.json({
          ...rows()?.find((row) => row.id === params.id),
        });
      },
    ),
  );
  const client = new QueryClient();
  client.setQueryData(["lists", listId], listWith(...items));
  const rows = () =>
    client.getQueryData<ListWithItems>(["lists", listId])?.items;
  const onFocusChange = vi.fn();
  if (catalog) client.setQueryData(["catalog"], catalog);
  const page = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Page onFocusChange={onFocusChange} />
        <button type="button">Elsewhere</button>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const { rerender } = render(page());
  return {
    // The list page takes the bar away: the list is archived now.
    removeBar: () => {
      rerender(
        <QueryClientProvider client={client}>{null}</QueryClientProvider>,
      );
    },
    loadCatalog: (next: CatalogResponse) => {
      client.setQueryData(["catalog"], next);
      rerender(page());
    },
    posts,
    patches,
    client,
    rows,
    onFocusChange,
    field: () => screen.getByRole("combobox", { name: "Add an item to L" }),
  };
}

const options = () => screen.queryAllByRole("option");

describe("AddBar, the suggestions", () => {
  it("CAT-5.3: a suggestion starts with its category's icon", async () => {
    const { field } = smartSetup({
      ...priced,
      categories: priced.categories.map((category) =>
        category.name === "Milk"
          ? { ...category, startingIcon: "glass-of-milk" as const }
          : category,
      ),
    });

    await userEvent.type(field(), "milk");

    const option = await screen.findByRole("option", { name: /^Milk/ });
    expect(icons(option)).toEqual(["glass-of-milk"]);
    expect(option.firstElementChild?.tagName).toBe("IMG");
  });

  it("ITM-1.3: a suggestion's price is in the workspace's currency", async () => {
    const { field } = smartSetup({ ...priced, currency: "PLN" });

    await userEvent.type(field(), "m");

    expect(options().map((row) => row.textContent)).toContain(
      "MilkDairy & eggs › Milk1.29\u00a0zł / l",
    );
  });

  it("ITM-2.1 and ITM-2.7: one letter shows five products above the field, the best one last, with the path and the price", async () => {
    const { field } = smartSetup();
    expect(options()).toHaveLength(0);
    expect(field()).toHaveAttribute("aria-expanded", "false");

    await userEvent.type(field(), "m");

    expect(options().map((row) => row.textContent)).toEqual([
      "Oat milkMilk › Plant-basedl",
      "Lactose-free milkDairy & eggs › Milkl",
      "Crème fraîcheDairy & eggskg",
      "Cream cheeseDairy & eggs › Cheesekg",
      "MilkDairy & eggs › Milk€1.29 / l",
    ]);
    expect(field()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("listbox")).toHaveAccessibleName("Suggestions");
    expect(screen.getByRole("status")).toHaveTextContent("5 suggestions");
    expect(screen.getByRole("listbox").compareDocumentPosition(field())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("ITM-2.7: the arrow up highlights the nearest one and leaves the text; a changed text drops the highlight", async () => {
    const { field, posts } = smartSetup();
    await userEvent.type(field(), "m");
    expect(field()).not.toHaveAttribute("aria-activedescendant");

    await userEvent.keyboard("{ArrowUp}");

    const last = options().at(-1);
    expect(last).toHaveAttribute("data-highlighted");
    expect(field()).toHaveAttribute("aria-activedescendant", last?.id);
    expect(field()).toHaveValue("m");

    await userEvent.keyboard("il");
    expect(document.querySelector("[data-highlighted]")).toBeNull();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(posts.map((post) => post.name)).toEqual(["mil"]);
    });
  });

  it("ITM-2.1: Esc closes the box and keeps the text, and the next letter opens it", async () => {
    const { field } = smartSetup();
    await userEvent.type(field(), "m{Escape}");

    expect(options()).toHaveLength(0);
    expect(field()).toHaveValue("m");
    expect(field()).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(field()).toHaveValue("m");

    await userEvent.keyboard("i");
    expect(options()).not.toHaveLength(0);
  });

  it("ITM-2.1: no box without a catalog, a match or the focus", async () => {
    const { field } = smartSetup();
    await userEvent.type(field(), "xyz");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await userEvent.clear(field());
    await userEvent.type(field(), "m");
    expect(options()).toHaveLength(5);
    await userEvent.tab();
    await userEvent.tab();
    expect(options()).toHaveLength(0);
    cleanup();

    const none = smartSetup(null);
    await userEvent.type(none.field(), "m");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("ITM-2.7: a catalog that reorders the rows drops the highlight, and one that does not keeps it", async () => {
    const { field, posts, loadCatalog } = smartSetup();
    await userEvent.type(field(), "mil{ArrowUp}");

    loadCatalog({ ...priced });
    expect(options().at(-1)).toHaveAttribute("data-highlighted");
    loadCatalog({ ...priced, timesListed: { [uuid("p5")]: 9 } });

    expect(options().at(-1)).not.toHaveTextContent(/^Milk/);
    expect(document.querySelector("[data-highlighted]")).toBeNull();
    expect(field()).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => {
      expect(posts.map((post) => post.name)).toEqual(["mil"]);
    });
  });

  it.each([
    ["Esc", () => userEvent.keyboard("{Escape}")],
    [
      "a blur",
      async () => {
        await userEvent.click(
          screen.getByRole("button", { name: "Elsewhere" }),
        );
        await waitFor(() => {
          expect(options()).toHaveLength(0);
        });
        await userEvent.click(screen.getByRole("combobox"));
      },
    ],
  ])(
    "ITM-2.3: after %s with a highlight, Enter adds the typed text",
    async (_how, leave) => {
      const { field, posts } = smartSetup();
      await userEvent.type(field(), "mil{ArrowUp}");

      await leave();
      await userEvent.keyboard("{Enter}");

      await waitFor(() => {
        expect(posts.map((post) => post.name)).toEqual(["mil"]);
      });
    },
  );

  it("APP-6.1: one match is announced as 1 suggestion", async () => {
    const { field } = smartSetup();
    await userEvent.type(field(), "croissant");
    expect(options()).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent(/^1 suggestion$/);
  });

  it("ITM-2.1: a catalog that arrives after the text opens the box", async () => {
    const { field, loadCatalog } = smartSetup(null);
    await userEvent.type(field(), "m");

    loadCatalog(priced);

    expect(options()).toHaveLength(5);
  });
});

const quantity = () => screen.getByRole("textbox", { name: /^Quantity of/ });
const noQuantity = () => {
  expect(screen.queryByRole("textbox", { name: /^Quantity of/ })).toBeNull();
};
const milkFields = {
  name: "Milk",
  categoryId: uuid("c2"),
  unitId: uuid("u2"),
  price: 129,
};

describe("AddBar, a pick", () => {
  beforeEach(asking);

  it.each([
    [
      "a tap on the row",
      "m",
      async () => {
        await userEvent.click(screen.getByRole("option", { name: /^Milk/ }));
      },
    ],
    [
      "the arrow up and Enter",
      "m",
      async () => {
        await userEvent.keyboard("{ArrowUp}{Enter}");
      },
    ],
    [
      "Enter on the product's name in other letters",
      "MILK",
      async () => {
        await userEvent.keyboard("{Enter}");
      },
    ],
    [
      "Add on the product's name with the box closed",
      " milk {Escape}",
      async () => {
        await userEvent.click(screen.getByRole("button", { name: "Add" }));
      },
    ],
  ])(
    "ITM-2.2 and ITM-2.3: %s adds the product with its category, unit and price, and no quantity",
    async (_how, typed, pick) => {
      const { field, posts, rows } = smartSetup();
      await userEvent.type(field(), typed);

      await pick();

      expect(quantity()).toHaveFocus();
      await waitFor(() => {
        expect(rows()).toEqual([
          expect.objectContaining({ ...milkFields, quantity: null }),
        ]);
      });
      await waitFor(() => {
        expect(posts).toEqual([{ id: rows()?.[0]?.id, ...milkFields }]);
      });
      await userEvent.keyboard("{Enter}");
      expect(field()).toHaveValue("");
    },
  );

  it("ITM-2.5: Enter without a highlight adds the text alone, and asks for its quantity with no unit", async () => {
    const { field, posts } = smartSetup();

    await userEvent.type(field(), "mil");
    await userEvent.hover(screen.getByRole("option", { name: /^Milk/ }));
    await userEvent.keyboard("{Enter}");

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]).toEqual({ id: posts[0]?.id, name: "mil" });
    const own = screen.getByRole("textbox", {
      name: "Quantity of mil (optional)",
    });
    expect(own).toHaveFocus();
    expect(own).not.toHaveAttribute("aria-describedby");
    await userEvent.keyboard("{Enter}");
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("");
  });

  it("ITM-2.5: with Ask for quantity off, an item of one's own asks nothing", async () => {
    storeAskQuantity(false);
    const { field, posts } = smartSetup();

    await userEvent.type(field(), "mil{Enter}");

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(field()).toHaveFocus();
    noQuantity();
  });

  it.each([
    ["isComposing", { isComposing: true }],
    ["the key code 229", { keyCode: 229 }],
  ])(
    "ITM-2.3: Enter that ends a composition (%s) adds nothing, highlighted or not",
    async (_how, composing) => {
      const { field, rows } = smartSetup();
      await userEvent.type(field(), "m");

      // A cancelled Enter does not submit the form.
      expect(fireEvent.keyDown(field(), { key: "Enter", ...composing })).toBe(
        false,
      );
      await userEvent.keyboard("{ArrowUp}");
      fireEvent.keyDown(field(), { key: "Enter", ...composing });

      expect(rows()).toEqual([]);
      expect(field()).toHaveValue("m");
      expect(fireEvent.keyDown(field(), { key: "a", ...composing })).toBe(true);
    },
  );
});

describe("AddBar, the quantity step", () => {
  beforeEach(asking);

  async function picked(...items: ListItem[]) {
    const view = smartSetup(priced, ...items);
    await userEvent.type(view.field(), "milk{Enter}");
    await waitFor(() => {
      expect(view.posts).toHaveLength(1);
    });
    expect(quantity()).toHaveFocus();
    return view;
  }
  // Long enough for a second, unwanted request to arrive.
  const settle = () => act(() => new Promise((done) => setTimeout(done, 50)));

  it("ITM-2.5: the field is empty, named after the item, with its unit and a numeric keyboard", async () => {
    await picked();

    expect(quantity()).toHaveFocus();
    expect(quantity()).toHaveValue("");
    expect(quantity()).toHaveAccessibleName("Quantity of Milk (optional)");
    expect(quantity()).toHaveAccessibleDescription("l");
    expect(quantity()).toHaveAttribute("inputmode", "decimal");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it.each([
    ["Enter", () => userEvent.keyboard("{Enter}")],
    [
      "Done",
      () => userEvent.click(screen.getByRole("button", { name: "Done" })),
    ],
  ])(
    "ITM-2.5: %s saves the number once, to the added item, and returns to the add field",
    async (_how, finish) => {
      const { field, posts, patches, onFocusChange } = await picked();

      await userEvent.keyboard("1,5");
      await finish();

      expect(field()).toHaveFocus();
      expect(field()).toHaveValue("");
      await settle();
      expect(patches).toEqual([{ id: posts[0]?.id, body: { quantity: 1500 } }]);
      // Never "the focus is gone" on the way there and back.
      expect(onFocusChange).not.toHaveBeenCalledWith(false);
    },
  );

  it("ITM-2.5: an empty quantity sends nothing", async () => {
    const { field, patches } = await picked();

    await userEvent.keyboard("{Enter}");

    expect(field()).toHaveFocus();
    await settle();
    expect(patches).toEqual([]);
  });

  it("ITM-2.5: what is not a number shows the edit form's message and stays, until it is corrected", async () => {
    const { field, patches } = await picked();

    await userEvent.keyboard("x{Enter}");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a number, such as 1.5.",
    );
    expect(quantity()).toHaveFocus();
    expect(quantity()).toBeInvalid();
    expect(quantity()).toHaveAccessibleDescription(
      "l Enter a number, such as 1.5.",
    );
    await userEvent.keyboard("{Backspace}2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.keyboard("{Enter}");
    expect(field()).toHaveFocus();
    await waitFor(() => {
      expect(patches.map((patch) => patch.body)).toEqual([{ quantity: 2000 }]);
    });
  });

  it.each([
    ["a number is saved", "2", [{ quantity: 2000 }]],
    ["nothing is sent for an empty field", "", []],
    ["what is not a number is dropped", "x", []],
  ])(
    "ITM-2.5: leaving the step, %s, and the focus is not taken back",
    async (_what, typed, bodies) => {
      const { field, patches, onFocusChange } = await picked();
      if (typed) await userEvent.keyboard(typed);

      await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));

      await waitFor(noQuantity);
      expect(field()).not.toHaveFocus();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(onFocusChange).toHaveBeenLastCalledWith(false);
      await settle();
      expect(patches.map((patch) => patch.body)).toEqual(bodies);
    },
  );

  it("ITM-2.9: a blur by switching to another app saves nothing and keeps the step and its text; a blur within the page saves once", async () => {
    const { patches, onFocusChange } = await picked();
    await userEvent.keyboard("2");
    const away = vi.spyOn(document, "hasFocus").mockReturnValue(false);

    act(() => {
      quantity().blur();
    });

    await settle();
    expect(patches).toEqual([]);
    expect(quantity()).toHaveValue("2");
    expect(onFocusChange).not.toHaveBeenCalledWith(false);
    away.mockRestore();
    act(() => {
      quantity().focus();
    });

    await userEvent.click(screen.getByRole("button", { name: "Elsewhere" }));

    await waitFor(noQuantity);
    await settle();
    expect(patches.map((patch) => patch.body)).toEqual([{ quantity: 2000 }]);
  });

  it("ORD-1.8: a tap elsewhere keeps the step in its place until the click", async () => {
    await picked();

    await userEvent.pointer({ keys: "[MouseLeft>]", target: document.body });
    expect(quantity()).toBeInTheDocument();
    fireEvent.click(document.body);

    await waitFor(noQuantity);
  });

  it("ITM-2.5: coming back during the tap keeps the step, and the same number or what is not one is not sent again", async () => {
    const { patches } = await picked();
    const press = () =>
      userEvent.pointer({ keys: "[MouseLeft>]", target: document.body });
    const back = () => {
      act(() => {
        quantity().focus();
      });
    };
    await userEvent.keyboard("2");
    await press();
    back();
    fireEvent.click(document.body);
    await settle();
    expect(quantity()).toHaveFocus();

    await press();
    back();
    await userEvent.keyboard("x");
    await press();

    await settle();
    expect(patches.map((patch) => patch.body)).toEqual([{ quantity: 2000 }]);
  });

  it("ITM-2.5: without a unit the field has no description, and a press on Done leaves the focus in it", async () => {
    const { field } = smartSetup();
    await userEvent.type(field(), "bread{Enter}");
    expect(quantity()).not.toHaveAttribute("aria-describedby");

    await userEvent.pointer({
      keys: "[MouseLeft>]",
      target: screen.getByRole("button", { name: "Done" }),
    });

    expect(quantity()).toHaveFocus();
  });

  it("APP-6.1: Tab reaches Done without ending the step, and Done saves once", async () => {
    const { field, patches } = await picked();

    await userEvent.keyboard("3{Tab}");
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    expect(field()).toHaveFocus();
    await settle();
    expect(patches.map((patch) => patch.body)).toEqual([{ quantity: 3000 }]);
  });

  it("ITM-2.8: with Ask for quantity off, a pick leaves the focus in the add field", async () => {
    storeAskQuantity(false);
    const { field, posts } = smartSetup();
    await userEvent.type(field(), "milk{Enter}");

    await waitFor(() => {
      expect(posts).toEqual([{ id: posts[0]?.id, ...milkFields }]);
    });
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("");
    noQuantity();
  });

  it.each([
    ["isComposing", { isComposing: true }],
    ["the key code 229", { keyCode: 229 }],
  ])(
    "ITM-2.5: Enter that ends a composition (%s) does not save",
    async (_how, composing) => {
      await picked();
      await userEvent.keyboard("2");

      expect(
        fireEvent.keyDown(quantity(), { key: "Enter", ...composing }),
      ).toBe(false);
    },
  );

  it("ITM-2.5: the quantity waits for the add, and the next add is an item of its own", async () => {
    const { field, posts, patches, rows } = smartSetup();
    const adds = holdAdds(created);
    await userEvent.type(field(), "milk{Enter}2{Enter}eggs{Enter}");
    await adds.arrived(1);
    await settle();
    expect(patches).toEqual([]);
    expect(rows()?.map((row) => [row.name, row.quantity])).toEqual([
      ["Milk", 2000],
      ["Eggs", null],
    ]);

    adds.release(1);

    await waitFor(() => {
      expect(patches).toEqual([
        { id: rows()?.[0]?.id, body: { quantity: 2000 } },
      ]);
    });
    // The next add goes after them, in the list's one queue.
    await adds.arrived(2);
    adds.release(2);
    expect(posts).toEqual([]);
  });

  it("the step ends when its add fails, also on a full list, where no row was drawn", async () => {
    const { client, field, patches } = smartSetup();
    client.setQueryData(
      ["lists", listId],
      listWith(...Array.from({ length: itemLimits.perList }, () => bananas)),
    );
    const adds = holdAdds(() => HttpResponse.json({}, { status: 500 }));
    await userEvent.type(field(), "milk{Enter}2");
    await adds.arrived(1);
    adds.release(1);

    await waitFor(noQuantity);
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("");
    await settle();
    expect(patches).toEqual([]);
  });

  it.each([
    ["the item is removed", () => listWith(bananas)],
    ["the list is gone", () => undefined],
  ])("the step ends when %s", async (_what, data) => {
    const { client, patches } = await picked(bananas);
    await userEvent.keyboard("2");

    act(() => {
      const next = data();
      if (next) client.setQueryData(["lists", listId], next);
      else
        client.setQueryData(["lists", listId], {
          ...listWith(),
          items: undefined,
        });
    });

    await waitFor(noQuantity);
    await settle();
    expect(patches).toEqual([]);
  });
});

describe("AddBar, a pick refused by the quota (LIM-3.1)", () => {
  beforeEach(asking);

  async function heldPick(typed: string) {
    const toast = vi.spyOn(toasts.toastManager, "add");
    const view = smartSetup();
    const adds = holdAdds((body, n) => (n === 1 ? refusal() : created(body)));
    await userEvent.type(view.field(), `milk{Enter}${typed}`);
    await adds.arrived(1);
    adds.release(1);
    const box = await screen.findByRole("alert");
    expect(box).toHaveTextContent("You've reached the limit of 500 items");
    // Long enough for an update to arrive, if one were sent.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(view.patches).toEqual([]);
    expect(toast).not.toHaveBeenCalled();
    toast.mockRestore();
    return view;
  }

  it("during the quantity step, returns to the name with its text and the message, and drops the quantity", async () => {
    const { field, rows } = await heldPick("2");

    noQuantity();
    expect(field()).toHaveValue("Milk");
    expect(field()).toHaveFocus();
    expect(rows()).toEqual([]);
  });

  it("LIM-3.1: an own item refused by the server takes its quantity step and its offer, and the name is back", async () => {
    const view = smartSetup();
    const adds = holdAdds(refusal);
    await userEvent.type(view.field(), "candles{Enter}2");
    expect(
      screen.getByRole("textbox", { name: "Quantity of candles (optional)" }),
    ).toHaveFocus();
    await adds.arrived(1);
    adds.release(1);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You've reached the limit of 500 items",
    );
    noQuantity();
    expect(view.field()).toHaveValue("candles");
    expect(view.field()).toHaveFocus();
    expect(screen.queryByText(/isn't in your catalog/)).toBeNull();
    expect(view.patches).toEqual([]);
  });

  it("after the step, sends no quantity for the item that was never made", async () => {
    const { field, rows, client } = await heldPick("2{Enter}");

    expect(field()).toHaveValue("Milk");
    expect(rows()).toEqual([]);
    expect(client.isMutating()).toBe(0);
  });

  it("during another item's step, leaves that step", async () => {
    const { field, rows } = smartSetup();
    const adds = holdAdds((body, n) => (n === 1 ? refusal() : created(body)));
    await userEvent.type(field(), "bread rolls{Enter}{Enter}milk{Enter}");
    await adds.arrived(1);
    adds.release(1);
    // The second add goes after the first's refusal, in the list's one queue.
    await adds.arrived(2);
    adds.release(2);

    await waitFor(() => {
      expect(rows()?.map((row) => row.name)).toEqual(["Milk"]);
    });
    expect(quantity()).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You've reached the limit of 500 items",
    );
    expect(field()).toHaveValue("bread rolls");
  });
});

describe("AddBar, the duplicate question (ITM-4)", () => {
  const withGrams: CatalogResponse = {
    ...priced,
    units: [...priced.units, { id: uuid("u4"), name: "g", step: 100_000 }],
  };
  const litres = { ...milk, quantity: 2000, unitId: uuid("u2") };
  const inHaul = { ...litres, checkedAt: "2026-12-14T10:00:00.000Z" };
  const settle = () => act(() => new Promise((done) => setTimeout(done, 50)));
  const button = (name: string | RegExp) =>
    screen.getByRole("button", { name });
  const question = () => screen.queryByText(/is already/)?.textContent;

  // The list with these items, and what reaches the increase endpoint.
  function listed(...items: ListItem[]) {
    const view = smartSetup(withGrams, ...items);
    const increases: { id: string; body: unknown }[] = [];
    server.use(
      http.post(
        `/api/lists/${listId}/items/:id/increase`,
        async ({ request, params }) => {
          increases.push({ id: String(params.id), body: await request.json() });
          return HttpResponse.json(
            view.rows()?.find((row) => row.id === params.id),
          );
        },
      ),
    );
    const show = (...next: ListItem[]) => {
      act(() => {
        view.client.setQueryData(["lists", listId], listWith(...next));
      });
    };
    return { ...view, increases, show };
  }
  async function asked(...items: ListItem[]) {
    const view = listed(...items);
    await userEvent.type(view.field(), "milk{Enter}");
    expect(question()).toBeDefined();
    return view;
  }

  const ways: [string, string, () => Promise<unknown>][] = [
    ["Enter", "milk", () => userEvent.keyboard("{Enter}")],
    ["Add", "milk", () => userEvent.click(button("Add"))],
    [
      "a pick",
      "mil",
      () => userEvent.click(screen.getByRole("option", { name: /^Milk/ })),
    ],
  ];
  it.each(
    ways.flatMap(([way, typed, act]) => [
      { way, typed, act, where: "on the list", item: litres },
      { way, typed, act, where: "in the cart", item: inHaul },
    ]),
  )(
    "ITM-4.1: $way asks about an item $where, and sends nothing",
    async ({ typed, act: go, where, item }) => {
      const { field, posts, increases, onFocusChange } = listed(item);
      await userEvent.type(field(), typed);

      await go();

      expect(question()).toBe(`Milk is already ${where} (2 l).`);
      expect(options()).toHaveLength(0);
      expect(field()).toHaveValue(typed);
      expect(field()).toHaveFocus();
      expect(button("Increase to 3 l")).toBeVisible();
      expect(button("Add separately")).toBeVisible();
      await userEvent.keyboard("{Enter}");
      await settle();
      expect(posts).toEqual([]);
      expect(increases).toEqual([]);
      expect(onFocusChange).not.toHaveBeenCalledWith(false);
    },
  );

  it.each([
    ["✕", "milk", () => userEvent.click(button("Close"))],
    ["Esc in the field", "milk", () => userEvent.keyboard("{Escape}")],
    [
      "Esc on a button",
      "milk",
      async () => {
        await userEvent.tab({ shift: true }); // the catalog link
        await userEvent.tab({ shift: true });
        expect(button("Add separately")).toHaveFocus();
        await userEvent.keyboard("{Escape}");
      },
    ],
    ["a new letter", "milks", () => userEvent.keyboard("s")],
  ])(
    "ITM-4.1: %s closes the question and keeps the text",
    async (_how, text, close) => {
      const { field, posts, increases } = await asked(litres);

      await close();

      expect(question()).toBeUndefined();
      expect(field()).toHaveValue(text);
      expect(field()).toHaveFocus();
      // Only the question: the suggestions are back.
      if (text === "milk") expect(options()).not.toHaveLength(0);
      await settle();
      expect(posts).toEqual([]);
      expect(increases).toEqual([]);
    },
  );

  it("ITM-4.1: the one on the list is asked about before the haul's, then the newest", async () => {
    const id = (n: number) => `0198b000-0000-7000-8000-00000000001${String(n)}`;
    const { increases } = await asked(
      { ...litres, id: id(1), quantity: 4000 },
      { ...litres, id: id(2), quantity: 5000 },
      { ...inHaul, id: id(3), quantity: 6000 },
    );

    expect(question()).toBe("Milk is already on the list (5 l).");
    await userEvent.click(button("Increase to 6 l"));
    await waitFor(() => {
      expect(increases).toEqual([{ id: id(2), body: { by: 1000 } }]);
    });
  });

  it("ITM-4.1: Enter that ends a composition does not ask", async () => {
    const { field } = listed(litres);
    await userEvent.type(field(), "milk");

    expect(
      fireEvent.keyDown(field(), { key: "Enter", isComposing: true }),
    ).toBe(false);
    expect(question()).toBeUndefined();
  });

  it.each([
    ["2 l", 2000, "u2", " (2 l)", "Increase to 3 l"],
    ["1.5 kg", 1500, "u3", " (1.5 kg)", "Increase to 2 kg"],
    ["2 and no unit", 2000, null, " (2)", "Increase to 3"],
    ["no quantity in g", null, "u4", "", "Increase to 200 g"],
    ["no quantity in kg", null, "u3", "", "Increase to 1 kg"],
    ["no quantity and no unit", null, null, "", "Increase to 2"],
    [
      "one step under the largest",
      itemLimits.quantity.max - 1000,
      null,
      " (9,998)",
      "Increase to 9,999",
    ],
    ["the largest", itemLimits.quantity.max, null, " (9,999)", null],
    [
      "less than a step under the largest",
      itemLimits.quantity.max - 500,
      null,
      " (9,998.5)",
      null,
    ],
  ])(
    "ITM-4.2: what the question offers for %s",
    async (_what, amount, unit, brackets, label) => {
      await asked({ ...milk, quantity: amount, unitId: unit && uuid(unit) });

      expect(question()).toBe(`Milk is already on the list${brackets}.`);
      expect(
        screen.queryByRole("button", { name: /^Increase/ })?.textContent,
      ).toBe(label ?? undefined);
      expect(button("Add separately")).toBeVisible();
    },
  );

  it("UNT-1.3: the question says the label where the unit is gone", async () => {
    await asked({ ...milk, quantity: 2000, unitLabel: "pack" });

    expect(question()).toBe("Milk is already on the list (2 pack).");
    expect(button("Increase to 3 pack")).toBeVisible();
  });

  it("ITM-4.2: the question follows the item while it is open", async () => {
    const { show, increases, rows } = await asked(litres);

    show({ ...inHaul, quantity: 5000 });
    await waitFor(() => {
      expect(question()).toBe("Milk is already in the cart (5 l).");
    });
    await userEvent.click(button("Increase to 6 l"));

    await waitFor(() => {
      expect(increases).toEqual([{ id: milk.id, body: { by: 1000 } }]);
    });
    expect(rows()?.[0]?.quantity).toBe(6000);
  });

  it.each([
    ["the field", async () => {}],
    [
      "a button",
      async () => {
        await userEvent.tab({ shift: true }); // the catalog link
        await userEvent.tab({ shift: true });
      },
    ],
  ])(
    "ITM-4.2: an item that goes closes the question and keeps the text, with the focus in %s",
    async (_where, move) => {
      const { field, show, onFocusChange } = await asked(litres);
      await move();

      show(bananas);

      await waitFor(() => {
        expect(question()).toBeUndefined();
      });
      expect(field()).toHaveValue("milk");
      expect(field()).toHaveFocus();
      expect(onFocusChange).not.toHaveBeenCalledWith(false);

      // Undo brings the item back, and the focus may leave now.
      show(bananas, litres);
      await settle();
      expect(question()).toBeUndefined();
      act(() => {
        field().blur();
      });
      show(bananas);
      await settle();
      expect(field()).not.toHaveFocus();
    },
  );

  // Safari gives a pressed button no focus.
  it("ITM-4.2: Add separately brings the focus to the field when the button did not take it", async () => {
    const { field } = await asked(litres);
    storeAskQuantity(false);
    act(() => {
      field().blur();
    });

    fireEvent.click(button("Add separately"));

    expect(field()).toHaveFocus();
    await settle();
  });

  it("ITM-4.2: a list that is gone closes the question", async () => {
    const { client } = await asked(litres);

    act(() => {
      client.setQueryData(["lists", listId], {
        ...listWith(),
        items: undefined,
      });
    });

    await waitFor(() => {
      expect(question()).toBeUndefined();
    });
  });

  it("ITM-4.2: a change of the item leaves the focus on the question's button", async () => {
    const { show } = await asked(litres);
    await userEvent.tab({ shift: true }); // the catalog link
    await userEvent.tab({ shift: true });
    const focused = document.activeElement;
    expect(focused?.tagName).toBe("BUTTON");

    show({ ...litres, quantity: 5000 });

    await waitFor(() => {
      expect(question()).toMatch(/5 l/);
    });
    expect(focused).toHaveFocus();
  });

  it.each([
    ["on the list", litres],
    ["in the haul", inHaul],
  ])(
    "ITM-4.2: Increase on an item %s sends the step, shows the new quantity, empties the field and closes the question after a moment",
    async (_where, item) => {
      const { field, posts, increases, rows, onFocusChange } =
        await asked(item);

      await userEvent.click(button("Increase to 3 l"));

      expect(field()).toHaveValue("");
      expect(field()).toHaveFocus();
      expect(question()).toBe(
        `Milk is already ${_where === "on the list" ? "on the list" : "in the cart"} (3 l).`,
      );
      await waitFor(() => {
        expect(question()).toBeUndefined();
      });
      await waitFor(() => {
        expect(increases).toEqual([{ id: milk.id, body: { by: 1000 } }]);
      });
      await settle();
      expect(rows()).toEqual([{ ...item, quantity: 3000 }]);
      expect(posts).toEqual([]);
      expect(onFocusChange).not.toHaveBeenCalledWith(false);
    },
  );

  it("a second press on Increase within the moment does nothing, and the question closes", async () => {
    const { field, posts, increases, rows } = await asked(litres);
    const wait = (ms: number) =>
      act(() => new Promise((done) => setTimeout(done, ms)));

    await userEvent.click(button("Increase to 3 l"));
    await wait(300);
    // The button keeps its words: the step is taken, no other is offered.
    await userEvent.click(button("Increase to 3 l"));
    expect(question()).toBeDefined();
    expect(field()).toHaveFocus();
    // The second press does not start the moment again.
    await wait(300);

    expect(question()).toBeUndefined();
    expect(increases).toEqual([{ id: milk.id, body: { by: 1000 } }]);
    expect(posts).toEqual([]);
    expect(rows()).toEqual([{ ...litres, quantity: 3000 }]);
  });

  it("the next letter after Increase closes the question at once", async () => {
    const { field } = await asked(litres);

    await userEvent.click(button("Increase to 3 l"));
    await userEvent.type(field(), "x");

    expect(question()).toBeUndefined();
    expect(field()).toHaveValue("x");
  });

  it("the moment of an earlier question does not close a new one", async () => {
    const { field } = await asked(litres);
    await userEvent.click(button("Increase to 3 l"));
    await userEvent.type(field(), "x{Backspace}milk{Enter}");
    expect(question()).toBeDefined();

    await act(() => new Promise((done) => setTimeout(done, 700)));

    expect(question()).toBeDefined();
    expect(button("Increase to 4 l")).toBeVisible();
  });

  it("Add separately within the moment after Increase adds nothing", async () => {
    const { posts } = await asked(litres);

    await userEvent.click(button("Increase to 3 l"));
    await userEvent.click(button("Add separately"));
    await settle();

    expect(posts).toEqual([]);
    expect(question()).toBeDefined();
  });

  it("near the largest quantity Increase keeps its place for the moment", async () => {
    const { increases } = await asked({
      ...litres,
      quantity: itemLimits.quantity.max - 1000,
    });

    await userEvent.click(button(/^Increase to/));
    await userEvent.click(button(/^Increase to/));
    await settle();

    expect(increases).toHaveLength(1);
  });

  it("ITM-4.2: an increase that fails restores the quantity, with the toast", async () => {
    const toast = vi.spyOn(toasts.toastManager, "add");
    const { field, rows } = await asked(litres);
    server.use(
      http.post(`/api/lists/${listId}/items/:id/increase`, () =>
        HttpResponse.error(),
      ),
    );

    await userEvent.click(button("Increase to 3 l"));

    await waitFor(() => {
      expect(toast).toHaveBeenCalledTimes(1);
    });
    expect(rows()).toEqual([litres]);
    expect(field()).toHaveValue("");
    toast.mockRestore();
  });

  it.each([
    ["typed text", "candles", true, true],
    ["a pick", "milk", true, true],
    ["a pick with Ask for quantity off", "milk", false, false],
  ])(
    "ITM-4.2: Add separately after %s adds it without asking again",
    async (_what, typed, ask, step) => {
      storeAskQuantity(ask);
      const candles = { ...bananas, name: "Candles" };
      const { field, posts, increases, rows, onFocusChange } = listed(
        candles,
        litres,
      );
      await userEvent.type(field(), `${typed}{Enter}`);

      await userEvent.click(button("Add separately"));

      await waitFor(() => {
        expect(posts).toEqual([
          typed === "milk"
            ? { id: posts[0]?.id, ...milkFields }
            : { id: posts[0]?.id, name: "candles" },
        ]);
      });
      expect(question()).toBeUndefined();
      if (step) expect(quantity()).toHaveFocus();
      else {
        noQuantity();
        expect(field()).toHaveFocus();
        expect(field()).toHaveValue("");
      }
      expect(rows()).toHaveLength(3);
      expect(increases).toEqual([]);
      expect(onFocusChange).not.toHaveBeenCalledWith(false);
    },
  );

  it.each([
    ["phone", false, ["Close", "Increase to 3 l", "Add separately"]],
    ["desktop", true, ["Add separately", "Increase to 3 l", "Close"]],
  ])(
    "APP-6.1: a screen reader hears the question, and the buttons follow the order on a %s's screen",
    async (_screen, desktop, order) => {
      stubMatchMedia({ [desktopQuery]: desktop });
      const { field } = await asked(litres);

      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(
        /^Milk is already on the list \(2 l\)\.$/,
      );
      expect(field()).toHaveAccessibleDescription(
        "Milk is already on the list (2 l).",
      );
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      const names: (string | null | undefined)[] = [];
      await userEvent.tab({ shift: true }); // the catalog link, before the field
      while (names.length < order.length) {
        await userEvent.tab({ shift: true });
        names.unshift(
          document.activeElement?.getAttribute("aria-label") ??
            document.activeElement?.textContent,
        );
      }
      expect(names).toEqual(order);
    },
  );

  it("ORD-1.8: opening, tabbing through and closing never says the focus is gone", async () => {
    const { field, onFocusChange, increases } = await asked(litres);

    await userEvent.tab({ shift: true }); // the catalog link
    await userEvent.tab({ shift: true });
    await userEvent.tab({ shift: true });
    expect(button("Increase to 3 l")).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    expect(field()).toHaveFocus();
    await userEvent.tab({ shift: true });
    await userEvent.tab({ shift: true });
    await userEvent.tab({ shift: true });
    await userEvent.keyboard("{Enter}");

    expect(field()).toHaveFocus();
    await waitFor(() => {
      expect(question()).toBeUndefined();
    });
    expect(increases).toHaveLength(1);
    expect(onFocusChange).not.toHaveBeenCalledWith(false);
  });

  it("a press on the question leaves the focus in the field, and leaving both is told", async () => {
    const { field, onFocusChange } = await asked(litres);

    await userEvent.click(screen.getByRole("alert"));
    expect(field()).toHaveFocus();
    expect(onFocusChange).not.toHaveBeenCalledWith(false);

    await userEvent.tab({ shift: true });
    await userEvent.click(button("Elsewhere"));
    await waitFor(() => {
      expect(onFocusChange).toHaveBeenLastCalledWith(false);
    });
    expect(question()).toBeDefined();
    await userEvent.click(button("Close"));
    expect(field()).toHaveFocus();
  });

  it("ORD-1.8: leaving the question from one of its buttons is told, and the focus is not taken back", async () => {
    const { onFocusChange } = await asked(litres);
    await userEvent.tab({ shift: true }); // the catalog link
    await userEvent.tab({ shift: true });
    expect(onFocusChange).not.toHaveBeenCalledWith(false);

    await userEvent.click(document.body);

    await waitFor(() => {
      expect(onFocusChange).toHaveBeenLastCalledWith(false);
    });
    expect(document.body).toHaveFocus();
    expect(question()).toBeDefined();
  });

  it("the question takes the place of a refusal, when the refused name is added again", async () => {
    const { field } = await asked(litres);
    holdAdds(refusal).release(1);
    await userEvent.click(button("Add separately"));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/limit of 500/);
    });
    expect(field()).toHaveValue("Milk");

    await userEvent.keyboard("{Enter}");

    expect(screen.getByRole("alert")).toHaveTextContent(/is already/);
    expect(button("Increase to 3 l")).toBeVisible();
  });

  it("ITM-4.1: an item renamed to another name closes the question and keeps the text", async () => {
    const { field, show, increases } = await asked(litres);

    show({ ...litres, name: "Bread" });

    await waitFor(() => {
      expect(question()).toBeUndefined();
    });
    expect(field()).toHaveValue("milk");
    expect(field()).toHaveFocus();
    expect(increases).toEqual([]);
  });

  it("ITM-4.1: an item renamed in other letters keeps the question", async () => {
    const { show } = await asked(litres);

    show({ ...litres, name: "MILK" });

    await waitFor(() => {
      expect(question()).toBe("MILK is already on the list (2 l).");
    });
  });

  it("ITM-4.2: while the item's unit is not known yet only Add separately shows, and Increase comes with the catalog", async () => {
    const grams = { ...milk, quantity: 200_000, unitId: uuid("u4") };
    const view = smartSetup(null, grams);
    await userEvent.type(view.field(), "milk{Enter}");

    expect(question()).toBe("Milk is already on the list (200).");
    expect(button("Add separately")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Increase/ })).toBeNull();

    view.loadCatalog(priced);
    expect(screen.queryByRole("button", { name: /^Increase/ })).toBeNull();

    view.loadCatalog(withGrams);

    await waitFor(() => {
      expect(question()).toBe("Milk is already on the list (200 g).");
    });
    expect(button("Increase to 300 g")).toBeVisible();
  });

  it("LIM-3.1: a refusal that arrives while the question is open shows alone, and Enter brings the question back", async () => {
    const { field } = listed(litres);
    const held = holdAdds(refusal);
    await userEvent.type(field(), "candles{Enter}");
    await held.arrived(1);
    await userEvent.type(field(), "milk{Enter}");
    expect(question()).toBeDefined();

    held.release(1);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/limit of 500/);
    });
    expect(question()).toBeUndefined();
    expect(field()).toHaveValue("milk");
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/is already/);
    expect(button("Increase to 3 l")).toBeVisible();
  });
});

describe("AddBar, Save to catalog (ITM-3)", () => {
  const settle = () => act(() => new Promise((done) => setTimeout(done, 50)));
  const button = (name: string | RegExp) =>
    screen.getByRole("button", { name });
  const offer = () =>
    screen.queryByText(/isn't in your catalog/)?.textContent ?? undefined;
  const candles = { ...bananas, name: "candles" };

  // The list page's bar, with the products endpoint answering with what it got.
  function served(...items: ListItem[]) {
    const view = smartSetup(priced, ...items);
    const products: Record<string, unknown>[] = [];
    server.use(
      http.post("/api/catalog/products", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        products.push(body);
        return HttpResponse.json(body, { status: 201 });
      }),
      // What the server holds, for the load after the save.
      http.get("/api/catalog", () =>
        HttpResponse.json({
          ...priced,
          products: [...priced.products, ...products],
        }),
      ),
    );
    const show = (...next: ListItem[]) => {
      act(() => {
        view.client.setQueryData(["lists", listId], listWith(...next));
      });
    };
    return { ...view, products, show };
  }
  // The name added, with the offer showing.
  async function offered(name = "candles") {
    const view = served();
    await userEvent.type(view.field(), `${name}{Enter}`);
    await waitFor(() => {
      expect(view.posts).toHaveLength(1);
    });
    expect(offer()).toBeDefined();
    return view;
  }

  it("ITM-3.1: a name the catalog lacks is offered for the catalog, named as added, and the focus stays", async () => {
    const { field, onFocusChange } = await offered("Birthday candles");

    expect(offer()).toBe("Birthday candles isn't in your catalog.");
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^Birthday candles isn't in your catalog\.$/,
    );
    expect(field()).toHaveAccessibleDescription(
      "Birthday candles isn't in your catalog.",
    );
    expect(button("Save to catalog")).toBeVisible();
    expect(button("Close")).toBeVisible();
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("");
    expect(onFocusChange).not.toHaveBeenCalledWith(false);
  });

  it.each([
    ["Done", () => userEvent.keyboard("{Enter}")],
    [
      "leaving the step",
      () => userEvent.click(screen.getByRole("button", { name: "Elsewhere" })),
    ],
  ])(
    "ITM-3.1: with Ask for quantity on, the offer shows after %s, not during the step",
    async (_how, finish) => {
      asking();
      const view = served();
      await userEvent.type(view.field(), "candles{Enter}2");
      expect(offer()).toBeUndefined();

      await finish();

      await waitFor(() => {
        expect(offer()).toBe("candles isn't in your catalog.");
      });
    },
  );

  it("ITM-3.1: the offer reads as a sentence and its action", async () => {
    await offered();
    expect(screen.getByRole("alert").parentElement).toHaveTextContent(
      "candles isn't in your catalog. Save to catalog",
    );
  });

  it("ITM-3.1: Add separately of a name the catalog lacks offers it too", async () => {
    const view = served(candles);
    await userEvent.type(view.field(), "candles{Enter}");
    expect(offer()).toBeUndefined();

    await userEvent.click(button("Add separately"));

    await waitFor(() => {
      expect(view.posts).toHaveLength(1);
    });
    expect(offer()).toBe("candles isn't in your catalog.");
  });

  it.each([
    ["Enter on a product", "milk{Enter}"],
    ["a pick", "mil{ArrowUp}{Enter}"],
  ])("ITM-3.1: %s offers nothing", async (_how, keys) => {
    const view = served();

    await userEvent.type(view.field(), keys);

    await waitFor(() => {
      expect(view.posts).toHaveLength(1);
    });
    expect(offer()).toBeUndefined();
    expect(
      screen.queryByRole("button", { name: "Save to catalog" }),
    ).toBeNull();
  });

  it("ITM-3.1: Increase offers nothing", async () => {
    const view = served({ ...candles, quantity: 1000 });
    server.use(
      http.post(`/api/lists/${listId}/items/:id/increase`, () =>
        HttpResponse.json(candles),
      ),
    );
    await userEvent.type(view.field(), "candles{Enter}");

    await userEvent.click(button(/^Increase/));

    expect(offer()).toBeUndefined();
  });

  it("ITM-3.1: no offer while the catalog is not known", async () => {
    const view = smartSetup(null);

    await userEvent.type(view.field(), "candles{Enter}");

    await waitFor(() => {
      expect(view.posts).toHaveLength(1);
    });
    expect(offer()).toBeUndefined();
  });

  it.each([
    ["✕", () => userEvent.click(button("Close"))],
    ["Esc in the field", () => userEvent.keyboard("{Escape}")],
    [
      "Esc on a button",
      async () => {
        await userEvent.tab({ shift: true }); // the catalog link
        await userEvent.tab({ shift: true });
        await userEvent.tab({ shift: true });
        expect(button("Save to catalog")).toHaveFocus();
        await userEvent.keyboard("{Escape}");
      },
    ],
    ["a letter with suggestions", () => userEvent.keyboard("c")],
    ["a letter without any", () => userEvent.keyboard("q")],
  ])(
    "ITM-3.1: %s closes the offer, with the focus in the field",
    async (_how, close) => {
      const { field, products } = await offered();

      await close();

      expect(offer()).toBeUndefined();
      expect(field()).toHaveFocus();
      await settle();
      expect(products).toEqual([]);
    },
  );

  // Safari gives a pressed button no focus.
  it("ITM-3.1: ✕ brings the focus to the field when the button did not take it", async () => {
    const { field } = await offered();
    act(() => {
      field().blur();
    });

    fireEvent.click(button("Close"));

    expect(field()).toHaveFocus();
  });

  it("ITM-3.1: the next add replaces the offer, or removes it for a product", async () => {
    const { field } = await offered();

    await userEvent.type(field(), "streamers{Enter}");
    expect(offer()).toBe("streamers isn't in your catalog.");

    await userEvent.type(field(), "milk{Enter}");
    expect(offer()).toBeUndefined();
  });

  it("ITM-3.1: an add that is refused takes its offer away, and the refusal shows", async () => {
    const view = served();
    const held = holdAdds(refusal);
    await userEvent.type(view.field(), "candles{Enter}");
    expect(offer()).toBeDefined();

    held.release(1);
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/limit of 500/);
    });
    expect(offer()).toBeUndefined();
  });

  it("ITM-3.1: an add that fails takes its offer away", async () => {
    const toast = vi.spyOn(toasts.toastManager, "add");
    const view = served();
    server.use(
      http.post(`/api/lists/${listId}/items`, () => HttpResponse.error()),
    );
    await userEvent.type(view.field(), "candles{Enter}");

    await waitFor(() => {
      expect(toast).toHaveBeenCalledTimes(1);
    });
    expect(offer()).toBeUndefined();
    toast.mockRestore();
  });

  it.each([
    ["removed", () => [] as ListItem[]],
    ["renamed", (id: string) => [{ ...candles, id, name: "Streamers" }]],
  ])("ITM-3.1: the item %s closes the offer", async (_what, next) => {
    const { show, rows, field } = await offered();
    const id = rows()?.[0]?.id ?? "";

    show(...next(id));

    await waitFor(() => {
      expect(offer()).toBeUndefined();
    });
    expect(field()).toHaveFocus();
  });

  it("ITM-3.1: a name that has become a product closes the offer", async () => {
    const { loadCatalog } = await offered();

    loadCatalog({
      ...priced,
      products: [
        ...priced.products,
        {
          id: uuid("p11"),
          name: "Candles",
          categoryId: uuid("c5"),
          unitId: null,
          price: null,
        },
      ],
    });

    expect(offer()).toBeUndefined();
  });

  it("ITM-3.2: the form opens with the name, sends nothing until Save, and Cancel leaves the offer", async () => {
    const { field, products, patches, onFocusChange } =
      await offered("Birthday candles");

    await userEvent.click(button("Save to catalog"));

    expect(screen.getByRole("heading", { name: "Add product" })).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Birthday candles");
    await userEvent.click(button("Cancel"));
    await waitFor(() => {
      expect(field()).toHaveFocus();
    });
    expect(offer()).toBe("Birthday candles isn't in your catalog.");
    await settle();
    expect(products).toEqual([]);
    expect(patches).toEqual([]);
    expect(onFocusChange).not.toHaveBeenCalledWith(false);
  });

  it("ITM-3.2, PRD-1.4: Save creates the product, gives the item its category, unit and price, and the new product is suggested next", async () => {
    const { field, products, patches, rows, onFocusChange } = await offered();
    const id = rows()?.[0]?.id;
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "l",
    );
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1,99",
    );
    await userEvent.click(button(/Category/));
    await userEvent.click(button("Dairy & eggs, subcategories"));
    await userEvent.click(screen.getByRole("radio", { name: "Cheese" }));

    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(patches).toEqual([
        {
          id,
          body: { categoryId: uuid("c4"), unitId: uuid("u2"), price: 199 },
        },
      ]);
    });
    expect(products).toEqual([
      {
        id: expect.any(String) as string,
        name: "candles",
        categoryId: uuid("c4"),
        unitId: uuid("u2"),
        price: 199,
      },
    ]);
    expect(offer()).toBeUndefined();
    await waitFor(() => {
      expect(field()).toHaveFocus();
    });
    expect(onFocusChange).not.toHaveBeenCalledWith(false);
    await userEvent.type(field(), "cand");
    expect(options().map((row) => row.textContent)).toContain(
      "candlesDairy & eggs › Cheese€1.99 / l",
    );
  });

  it("ITM-3.2: a form with only the name sends no change of the item, and the item keeps its name when the form's differs", async () => {
    const { field, products, patches, rows } = await offered();
    await userEvent.click(button("Save to catalog"));
    await userEvent.type(screen.getByLabelText("Name"), " and more");

    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(products).toHaveLength(1);
    });
    expect(products[0]).toMatchObject({ name: "candles and more" });
    await waitFor(() => {
      expect(field()).toHaveFocus();
    });
    expect(offer()).toBeUndefined();
    await settle();
    expect(patches).toEqual([]);
    expect(rows()?.[0]?.name).toBe("candles");
  });

  it("ITM-3.2: an item that went meanwhile is left alone, and one in the haul is not", async () => {
    const { products, patches, show, rows } = await offered();
    const item = rows()?.[0] as ListItem;
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "kg",
    );
    show(bananas);

    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(products).toHaveLength(1);
    });
    await settle();
    expect(patches).toEqual([]);
    expect(rows()).toEqual([bananas]);
    cleanup();

    const haul = await offered();
    const inHaul = haul.rows()?.[0] as ListItem;
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "kg",
    );
    haul.show(bananas, { ...inHaul, checkedAt: "2026-12-14T10:00:00.000Z" });
    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(haul.patches).toEqual([
        { id: inHaul.id, body: { unitId: uuid("u3") } },
      ]);
    });
    expect(item.name).toBe("candles");
  });

  it("ITM-3.2: what the item was given meanwhile is kept where the form's field is empty", async () => {
    const { patches, show, rows } = await offered();
    const item = rows()?.[0] as ListItem;
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "kg",
    );
    show({ ...item, price: 250, categoryId: uuid("c5") });

    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(patches).toEqual([{ id: item.id, body: { unitId: uuid("u3") } }]);
    });
    expect(rows()?.[0]).toMatchObject({ price: 250, categoryId: uuid("c5") });
  });

  it("APP-6.1: the form opens from the keyboard and Esc closes it with the focus in the field", async () => {
    const { field, products, onFocusChange } = await offered();
    await userEvent.tab({ shift: true }); // the catalog link
    await userEvent.tab({ shift: true });
    await userEvent.tab({ shift: true });
    expect(button("Save to catalog")).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("heading", { name: "Add product" })).toBeVisible();
    await userEvent.keyboard("{Escape}");

    await waitFor(() => {
      expect(field()).toHaveFocus();
    });
    expect(screen.queryByRole("heading", { name: "Add product" })).toBeNull();
    expect(offer()).toBeDefined();
    expect(products).toEqual([]);
    expect(onFocusChange).not.toHaveBeenCalledWith(false);

    await userEvent.keyboard("{Escape}");
    expect(offer()).toBeUndefined();
  });

  it.each([
    ["a press", false, () => userEvent.click(button("Save to catalog"))],
    [
      "the keyboard",
      true,
      async () => {
        button("Save to catalog").focus();
        await userEvent.keyboard("{Enter}");
      },
    ],
  ])(
    "APP-6.1: opened by %s, the form gives the focus back with the ring: %s",
    async (_how, ring, open) => {
      await offered();
      await open();
      const focus = vi.spyOn(HTMLElement.prototype, "focus");

      await userEvent.keyboard("{Escape}");

      await waitFor(() => {
        expect(focus).toHaveBeenCalledWith({ focusVisible: ring });
      });
      focus.mockRestore();
    },
  );

  it("ITM-3.1: an offer made while the form of another is open stays after its Save (the phone's case)", async () => {
    const { products } = await offered();
    await userEvent.click(button("Save to catalog"));
    // The form takes the focus to Name a moment after it opens; a field
    // focused before that loses it, and the typing goes into Name.
    await waitFor(() => {
      expect(document.getElementById("product-name")).toHaveFocus();
    });
    act(() => {
      screen
        .getByRole("combobox", { name: "Add an item to L", hidden: true })
        .focus();
    });
    await userEvent.keyboard("matches{Enter}");

    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(products).toHaveLength(1);
    });
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Add product" })).toBeNull();
    });
    expect(offer()).toBe("matches isn't in your catalog.");
  });

  it("ITM-3.1: an offer goes with a list that is gone, and Save changes no item", async () => {
    const { client, products, patches } = await offered();
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "kg",
    );

    act(() => {
      client.setQueryData(["lists", listId], {
        ...listWith(),
        items: undefined,
      });
    });
    await waitFor(() => {
      expect(offer()).toBeUndefined();
    });
    await userEvent.click(button("Save"));

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Add product" })).toBeNull();
    });
    await settle();
    expect(products).toHaveLength(1);
    expect(patches).toEqual([]);
  });

  // An offer saved with all it can hold, whose answer waits for `release`; the
  // bar is gone by then.
  async function savedWithoutBar() {
    const view = await offered();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post("/api/catalog/products", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        await gate;
        return HttpResponse.json(body, { status: 201 });
      }),
    );
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "l",
    );
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1,99",
    );
    await userEvent.click(button(/Category/));
    await userEvent.click(button("Dairy & eggs, subcategories"));
    await userEvent.click(screen.getByRole("radio", { name: "Cheese" }));
    await userEvent.click(button("Save"));
    view.removeBar();
    return { ...view, release };
  }

  it("ITM-3.2: a save answered after the bar is gone gives the item its category, unit and price", async () => {
    const { patches, rows, release } = await savedWithoutBar();
    const id = rows()?.[0]?.id;
    expect(patches).toEqual([]);

    release();

    await waitFor(() => {
      expect(patches).toEqual([
        {
          id,
          body: { categoryId: uuid("c4"), unitId: uuid("u2"), price: 199 },
        },
      ]);
    });
  });

  it("ITM-3.2: a save answered after the bar is gone changes no item that was taken off meanwhile", async () => {
    const { client, patches, release } = await savedWithoutBar();
    act(() => {
      client.setQueryData(["lists", listId], listWith());
    });

    release();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await settle();
    expect(patches).toEqual([]);
  });

  it("ITM-3.1: an increase takes away an offer that waits under a refusal", async () => {
    const litres = { ...milk, unitId: uuid("u2"), quantity: 2000 };
    const { field } = served(litres);
    server.use(
      http.post(`/api/lists/${listId}/items/:id/increase`, () =>
        HttpResponse.json({ ...litres, quantity: 3000 }),
      ),
    );
    const held = holdAdds((body, n) => (n === 1 ? refusal() : created(body)));
    await userEvent.type(field(), "milk{Enter}");
    storeAskQuantity(false);
    await userEvent.click(button("Add separately"));
    await held.arrived(1);
    await userEvent.type(field(), "candles{Enter}");
    expect(offer()).toBeDefined();
    held.release(1);
    await waitFor(() => {
      expect(field()).toHaveValue("Milk");
    });
    await userEvent.type(field(), "{Enter}");

    await userEvent.click(button("Increase to 3 l"));

    await act(() => new Promise((done) => setTimeout(done, 600)));
    expect(screen.queryByText(/is already/)).toBeNull();
    expect(offer()).toBeUndefined();
  });

  it("ORD-1.8: a press on the offer leaves the focus in the field, and leaving the bar is told", async () => {
    const { field, onFocusChange } = await offered();

    await userEvent.click(screen.getByRole("alert"));
    expect(field()).toHaveFocus();
    expect(onFocusChange).not.toHaveBeenCalledWith(false);

    await userEvent.tab({ shift: true });
    await userEvent.click(button("Elsewhere"));
    await waitFor(() => {
      expect(onFocusChange).toHaveBeenLastCalledWith(false);
    });
    expect(offer()).toBeDefined();
  });

  it("APP-6.1: Esc in the field while the form is open closes the form and leaves the offer (the phone's case)", async () => {
    const { field, products } = await offered();
    await userEvent.click(button("Save to catalog"));
    expect(screen.getByRole("heading", { name: "Add product" })).toBeVisible();

    // On a phone the field keeps the focus under the form's sheet.
    act(() => {
      screen
        .getByRole("combobox", { name: "Add an item to L", hidden: true })
        .focus();
    });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "Add product" })).toBeNull();
    });
    expect(offer()).toBeDefined();
    expect(field()).toHaveFocus();
    expect(products).toEqual([]);
  });

  it("ITM-3.1: two adds of unknown names, the first fails: the second's offer stays", async () => {
    const toast = vi.spyOn(toasts.toastManager, "add");
    const view = served();
    const held = holdAdds((body, n) =>
      n === 1 ? HttpResponse.error() : created(body),
    );
    await userEvent.type(view.field(), "candles{Enter}");
    await held.arrived(1);
    await userEvent.type(view.field(), "streamers{Enter}");
    expect(offer()).toBe("streamers isn't in your catalog.");

    held.release(1);

    await waitFor(() => {
      expect(toast).toHaveBeenCalledTimes(1);
    });
    // The second add goes after the first's failure, in the list's one queue.
    await held.arrived(2);
    held.release(2);
    expect(offer()).toBe("streamers isn't in your catalog.");
    toast.mockRestore();
  });

  it("ITM-3.2: Save while the item's add still waits sends the update after the add", async () => {
    const view = served();
    const held = holdAdds(created);
    await userEvent.type(view.field(), "candles{Enter}");
    await held.arrived(1);
    await userEvent.click(button("Save to catalog"));
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "kg",
    );
    await userEvent.click(button("Save"));
    await waitFor(() => {
      expect(view.products).toHaveLength(1);
    });
    await settle();
    expect(view.patches).toEqual([]);

    held.release(1);

    await waitFor(() => {
      expect(view.patches).toEqual([
        { id: view.rows()?.[0]?.id, body: { unitId: uuid("u3") } },
      ]);
    });
  });

  it.each([
    ["before Save", true],
    ["after Save", false],
  ])(
    "ITM-3.2: the add failing %s sends no update of the item",
    async (_when, beforeSave) => {
      const toast = vi.spyOn(toasts.toastManager, "add");
      const view = served();
      const held = holdAdds(() => HttpResponse.error());
      await userEvent.type(view.field(), "candles{Enter}");
      await held.arrived(1);
      await userEvent.click(button("Save to catalog"));
      await userEvent.selectOptions(
        screen.getByLabelText("Unit (optional)"),
        "kg",
      );
      if (!beforeSave) {
        await userEvent.click(button("Save"));
        await waitFor(() => {
          expect(view.products).toHaveLength(1);
        });
      }
      held.release(1);
      await waitFor(() => {
        expect(toast).toHaveBeenCalledTimes(1);
      });
      if (beforeSave) await userEvent.click(button("Save"));

      await waitFor(() => {
        expect(view.products).toHaveLength(1);
      });
      await settle();
      expect(view.patches).toEqual([]);
      toast.mockRestore();
    },
  );
});

describe("AddBar, on somebody else's list", () => {
  // The owner's categories and units: my names under other IDs.
  const their = (id: string) =>
    `0198c000-0000-7000-8000-d${id.padStart(11, "0")}`;
  const theirs = {
    categories: [
      { id: their("1"), parentId: null, position: 0, name: "Dairy & eggs" },
      { id: their("2"), parentId: their("1"), position: 0, name: "Milk" },
    ],
    units: [{ id: their("3"), name: "l", step: 500 }],
  };
  function shared(currency = "EUR", ...items: ListItem[]) {
    const view = smartSetup(priced, ...items);
    act(() => {
      view.client.setQueryData(["lists", listId], {
        ...listWith(...items),
        role: "editor",
        catalog: theirs,
        currency,
      });
    });
    return view;
  }
  const sent = { name: "Milk", categoryId: their("2"), unitId: their("3") };

  it("SHR-5.2: a pick of my product lands in the owner's category and unit", async () => {
    asking();
    const { posts, field } = shared();

    await userEvent.type(field(), "Milk{Enter}");

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]).toMatchObject({ ...sent, price: 129 });
    expect(
      screen.getByRole("textbox", { name: "Quantity of Milk (optional)" }),
    ).toHaveAccessibleDescription("l");
  });

  it("SHR-5.3: in another currency the price stays behind", async () => {
    const { posts, field } = shared("PLN");

    await userEvent.type(field(), "Milk{Enter}");

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]).toMatchObject({ ...sent, price: null });
  });

  it("SHR-5.2: the duplicate question counts by the owner's unit", async () => {
    const { field } = shared("EUR", {
      ...milk,
      quantity: 1000,
      unitId: their("3"),
    });

    await userEvent.type(field(), "Milk{Enter}");

    expect(
      screen.getByRole("button", { name: "Increase to 1.5 l" }),
    ).toBeVisible();
  });

  it("SHR-5.4: Save to catalog saves mine, and the item takes it as the list does", async () => {
    const { patches, posts, field } = shared("PLN");
    const products: unknown[] = [];
    server.use(
      http.post("/api/catalog/products", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        products.push(body);
        return HttpResponse.json(body, { status: 201 });
      }),
      http.get("/api/catalog", () => HttpResponse.json(priced)),
    );
    await userEvent.type(field(), "candles{Enter}");
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Save to catalog" }),
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "l",
    );
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1,99",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(patches).toHaveLength(1);
    });
    expect(products).toMatchObject([{ unitId: uuid("u2"), price: 199 }]);
    expect(patches[0]?.body).toStrictEqual({ unitId: their("3") });
  });
});
