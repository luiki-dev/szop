// What is tested: the app's open screens while other people change the same
// lists: the real routes, a server that keeps one list, and its events.
//
// Cases:
// - SYN-1.2: the app holds one stream for a session, also after a move, and
//   none after a log out
// - my changes on their way (SYN-1.3):
//   - another's change during my check comes after its answer, and the tick
//     never jumps back
//   - during two checks one after the other it comes after the second
//   - during an archiving or a deletion Lists is asked once it has ended
// - what I am writing (SYN-1.5):
//   - a list's name being typed stays, and leaving the field saves it
//   - a list's name only in focus shows the new one, and leaving saves nothing
//   - the item's window keeps the fields I changed, the others take the new
//     values
//   - a field put back as it was follows the item again
//   - an item's note being written stays, and is sent with the note it was
//     written from
//   - a note typed back to what it was written from shows the new one
//   - a list's note being written stays the same way; one not touched follows
//   - an item another ticks off or puts back keeps its window
//   - the cart's drawer: the item's window takes the new values there too
// - the focus on a row (SYN-1.5):
//   - it stays when a row above disappears
//   - a row that is gone gives it to the next, the last one to the previous,
//     the only one to the page
//   - a row that moved to another card keeps it
//   - in the cart's drawer it stays in the drawer
//   - closing the window of an item put back meanwhile keeps it in the drawer
//   - a menu open on a row that is gone closes, and the next row has it
//   - it stays away from the rows when it was not on one
// - SYN-2.1: I change the price, another the name: both stay
// - an item removed while its window is open: the window says so and only
//   closes, on the list and in the cart's drawer
// - SYN-2.1: an item removed before its removal reaches me: the refused save
//   turns the window into the same one, without a toast

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ListItem, ListWithItems } from "@szop/shared";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { changedByOther, streams } from "../test/event-source.ts";
import { bananas, listId, listWith, milk } from "../test/items.ts";
import { threeLists } from "../test/lists.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const butter = {
  ...bananas,
  id: "0198b000-0000-7000-8000-000000000003",
  name: "Butter",
};
const time = "2026-12-28T10:00:00.000Z";
const user = () => userEvent.setup();

// The server's list, which others change too. A held request waits for
// `release`, and takes effect only then.
function serve(...items: ListItem[]) {
  let gates: (() => void)[] = [];
  const state = {
    list: listWith(...items),
    asked: [] as string[],
    sent: [] as object[],
    holding: false,
    gone: false,
    release: () => {
      const [first, ...rest] = gates;
      gates = rest;
      first?.();
    },
  };
  const pass = () =>
    state.holding
      ? new Promise<void>((resolve) => {
          gates.push(resolve);
        })
      : Promise.resolve();
  server.use(
    http.get("/api/auth/get-session", () =>
      HttpResponse.json({
        user: { name: "Ada", email: "ada@example.com", isAnonymous: false },
      }),
    ),
    http.get("/api/lists", () => {
      state.asked.push("lists");
      return HttpResponse.json({
        lists: [...(state.gone ? [] : [state.list]), ...threeLists.slice(1)],
      });
    }),
    http.get("/api/lists/:id", () => {
      state.asked.push("list");
      return HttpResponse.json(state.list);
    }),
    http.patch("/api/lists/:id", async ({ request }) => {
      const body = (await request.json()) as Partial<ListWithItems>;
      state.sent.push(body);
      await pass();
      state.list = { ...state.list, ...body };
      return HttpResponse.json(state.list);
    }),
    http.put("/api/lists/:id/note", async ({ request }) => {
      const body = (await request.json()) as { note: string | null };
      state.sent.push(body);
      state.list = { ...state.list, note: body.note };
      return new HttpResponse(null, { status: 204 });
    }),
    http.post("/api/lists/archive", async ({ request }) => {
      state.sent.push((await request.json()) as object);
      await pass();
      return new HttpResponse(null, { status: 204 });
    }),
    http.delete("/api/lists/:id", async () => {
      state.sent.push({ deleted: true });
      await pass();
      return new HttpResponse(null, { status: 204 });
    }),
    http.patch("/api/lists/:id/items/:item", async ({ request, params }) => {
      const { checked, noteBase, ...fields } = (await request.json()) as {
        checked?: boolean;
        noteBase?: string | null;
      };
      state.sent.push({
        ...(checked === undefined ? {} : { checked }),
        ...fields,
        ...(noteBase === undefined ? {} : { noteBase }),
      });
      await pass();
      if (!state.list.items.some((one) => one.id === params["item"]))
        return HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        );
      change(String(params["item"]), {
        ...fields,
        ...(checked === undefined ? {} : { checkedAt: checked ? time : null }),
      });
      return HttpResponse.json(
        state.list.items.find((one) => one.id === params["item"]),
      );
    }),
  );
  const change = (id: string, fields: Partial<ListItem>) => {
    state.list = {
      ...state.list,
      items: state.list.items.map((one) =>
        one.id === id ? { ...one, ...fields } : one,
      ),
    };
  };
  return Object.assign(state, {
    // What others do: change an item, or any part of the list.
    theyChange: (id: string, fields: Partial<ListItem>) => {
      change(id, fields);
      changedByOther(listId);
    },
    theyWrite: (part: Partial<ListWithItems>) => {
      state.list = { ...state.list, ...part };
      changedByOther(listId);
    },
  });
}

async function open(...items: ListItem[]) {
  const state = serve(...items);
  const router = await renderApp(`/lists/${listId}`);
  await screen.findByRole("textbox", { name: "List name" });
  await waitFor(() => {
    expect(streams()).toHaveLength(1);
  });
  return Object.assign(state, { router });
}

const box = (name: string) => screen.queryByRole("checkbox", { name });
const pause = (ms: number) => act(() => delay(ms));

it("SYN-1.2: the app holds one stream for a session, also after a move, and none after a log out", async () => {
  const { router } = await open(milk);
  const [stream] = streams();

  await act(() => router.navigate("/"));
  await screen.findByRole("link", { name: "Party" });
  expect(streams()).toEqual([stream]);

  server.use(
    http.post("/api/auth/sign-out", () => HttpResponse.json({ success: true })),
  );
  await user().click(screen.getByRole("button", { name: "Open menu" }));
  await user().click(await screen.findByRole("button", { name: "Log out" }));
  await waitFor(() => {
    expect(streams()).toEqual([]);
  });
});

describe("my changes on their way (SYN-1.3)", () => {
  it("another's change during my check comes after its answer, and the tick never jumps back", async () => {
    const state = await open(milk, bananas);
    state.holding = true;
    state.asked.length = 0;

    await user().click(screen.getByRole("checkbox", { name: "Milk" }));
    await waitFor(() => {
      expect(state.sent).toEqual([{ checked: true }]);
    });
    state.theyChange(bananas.id, { name: "Plantains" });
    await pause(100);
    expect(state.asked).toEqual([]);
    expect(box("Milk")).toBeNull();

    state.release();
    expect(
      await screen.findByRole("checkbox", { name: "Plantains" }),
    ).toBeVisible();
    expect(box("Milk")).toBeNull();
  });

  it("during two checks one after the other it comes after the second", async () => {
    const state = await open(milk, bananas, butter);
    state.holding = true;
    state.asked.length = 0;

    await user().click(screen.getByRole("checkbox", { name: "Milk" }));
    await user().click(screen.getByRole("checkbox", { name: "Bananas" }));
    state.theyChange(butter.id, { name: "Margarine" });
    await waitFor(() => {
      expect(state.sent).not.toEqual([]);
    });
    state.release();
    // The second is sent or still on its way: its box may not come back.
    await waitFor(() => {
      expect(state.sent).toEqual([{ checked: true }, { checked: true }]);
    });
    await pause(100);
    expect(state.asked).toEqual([]);
    expect([box("Milk"), box("Bananas")]).toEqual([null, null]);

    state.release();
    expect(
      await screen.findByRole("checkbox", { name: "Margarine" }),
    ).toBeVisible();
    expect([box("Milk"), box("Bananas")]).toEqual([null, null]);
  });

  it.each([
    ["an archiving", "Archive", undefined],
    ["a deletion", "Delete", "Delete"],
  ])(
    "during %s Lists is asked once it has ended",
    async (_name, action, confirm) => {
      const state = serve(milk);
      await renderApp("/");
      await screen.findByRole("link", { name: "Party" });
      await waitFor(() => {
        expect(streams()).toHaveLength(1);
      });
      state.holding = true;
      state.asked.length = 0;

      await user().click(screen.getByRole("button", { name: "Party actions" }));
      await user().click(await screen.findByRole("menuitem", { name: action }));
      if (confirm) {
        const question = within(await screen.findByRole("alertdialog"));
        await user().click(question.getByRole("button", { name: confirm }));
      }
      await waitFor(() => {
        expect(state.sent).toHaveLength(1);
      });
      changedByOther(listId);
      await pause(100);
      expect(state.asked).toEqual([]);

      state.gone = true;
      state.release();
      await waitFor(() => {
        expect(state.asked).toContain("lists");
      });
      expect(screen.queryByRole("link", { name: "Party" })).toBeNull();
    },
  );
});

const field = (name: string) => screen.getByRole("textbox", { name });
// Opens the window of an item by its row on the list.
async function edit(name: RegExp) {
  await user().click(screen.getByRole("button", { name }));
  return within(await screen.findByRole("dialog", { name: "Edit item" }));
}
const milkIs = (fields: Partial<ListItem>) => ({ ...milk, ...fields });

describe("what I am writing (SYN-1.5)", () => {
  it("a list's name being typed stays, and leaving the field saves it", async () => {
    const state = await open(milk);
    await user().type(field("List name"), " 2");

    state.theyWrite({ name: "Fiesta", items: [milkIs({ name: "Oat milk" })] });
    await screen.findByRole("checkbox", { name: "Oat milk" });
    expect(field("List name")).toHaveValue("Party 2");

    await user().tab();
    await waitFor(() => {
      expect(state.sent).toEqual([{ name: "Party 2" }]);
    });
    expect(field("List name")).toHaveValue("Party 2");
  });

  it("a list's name only in focus shows the new one, and leaving saves nothing", async () => {
    const state = await open(milk);
    await user().click(field("List name"));

    state.theyWrite({ name: "Fiesta" });
    await waitFor(() => {
      expect(field("List name")).toHaveValue("Fiesta");
    });
    expect(field("List name")).toHaveFocus();

    await user().tab();
    await pause(50);
    expect(state.sent).toEqual([]);
    expect(field("List name")).toHaveValue("Fiesta");
  });

  it("the item's window keeps the fields I changed, the others take the new values", async () => {
    const state = await open(milkIs({ price: 129, note: "2%" }));
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Name"), "shake");

    state.theyChange(milk.id, {
      name: "Oat milk",
      price: 250,
      quantity: 3000,
      note: "3.2%",
    });
    await waitFor(() => {
      expect(window.getByLabelText("Price per unit (optional)")).toHaveValue(
        "2.50",
      );
    });
    expect(window.getByLabelText("Quantity (optional)")).toHaveValue("3");
    expect(window.getByLabelText("Note (optional)")).toHaveValue("3.2%");
    expect(window.getByLabelText("Name")).toHaveValue("Milkshake");
    expect(window.getByLabelText("Name")).toHaveFocus();

    await user().click(window.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(state.sent).toEqual([{ name: "Milkshake" }]);
    });
  });

  it("a field put back as it was follows the item again", async () => {
    const state = await open(milk);
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Name"), "s{Backspace}");
    state.theyChange(milk.id, { name: "Oat milk" });
    await waitFor(() => {
      expect(window.getByLabelText("Name")).toHaveValue("Oat milk");
    });
  });

  it("an item's note being written stays, and is sent with the note it was written from", async () => {
    const state = await open(milkIs({ note: "2%" }));
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Note (optional)"), ", cold");
    state.theyChange(milk.id, { note: "3.2%", name: "Oat milk" });
    await waitFor(() => {
      expect(window.getByLabelText("Name")).toHaveValue("Oat milk");
    });
    expect(window.getByLabelText("Note (optional)")).toHaveValue("2%, cold");

    await user().click(window.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(state.sent).toEqual([{ note: "2%, cold", noteBase: "2%" }]);
    });
  });

  it("a note typed back to what it was written from shows the new one", async () => {
    const state = await open(milkIs({ note: "2%" }));
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Note (optional)"), "!");
    state.theyChange(milk.id, { note: "3.2%", name: "Oat milk" });
    await waitFor(() => {
      expect(window.getByLabelText("Name")).toHaveValue("Oat milk");
    });

    await user().type(window.getByLabelText("Note (optional)"), "{Backspace}");

    expect(window.getByLabelText("Note (optional)")).toHaveValue("3.2%");
  });

  it("a list's note being written stays the same way; one not touched follows", async () => {
    const state = await open(milk);
    state.theyWrite({ note: "At six" });
    await user().click(
      await screen.findByRole("button", { name: "Edit note" }),
    );
    await screen.findByRole("dialog", { name: "List note" });
    expect(field("Note")).toHaveValue("At six");

    state.theyWrite({ note: "At seven" });
    await waitFor(
      () => {
        expect(field("Note")).toHaveValue("At seven");
      },
      { timeout: 3000 },
    );
    await user().type(field("Note"), "!");
    state.theyWrite({
      note: "At eight",
      items: [milkIs({ name: "Oat milk" })],
    });
    await waitFor(
      () => {
        expect(document.body).toHaveTextContent("Oat milk");
      },
      { timeout: 3000 },
    );
    expect(field("Note")).toHaveValue("At seven!");

    await user().click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(state.sent).toEqual([{ note: "At seven!", base: "At seven" }]);
    });
  });

  it("an item another ticks off or puts back keeps its window", async () => {
    const state = await open(milk, bananas);
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Name"), "s");
    state.theyChange(milk.id, { checkedAt: time, price: 250 });
    await waitFor(() => {
      expect(window.getByLabelText("Price per unit (optional)")).toHaveValue(
        "2.50",
      );
    });
    expect(window.getByLabelText("Name")).toHaveValue("Milks");
  });

  it("the cart's drawer: the item's window takes the new values there too", async () => {
    const state = await open(milkIs({ checkedAt: time }), bananas);
    await user().click(screen.getByRole("button", { name: /^Cart/ }));
    const drawer = within(await screen.findByRole("dialog", { name: "Cart" }));
    await user().click(drawer.getByRole("button", { name: /^Milk/ }));
    const window = within(
      await screen.findByRole("dialog", { name: "Edit item" }),
    );
    await user().type(window.getByLabelText("Name"), "s");
    state.theyChange(milk.id, { checkedAt: null, price: 250 });
    await waitFor(() => {
      expect(window.getByLabelText("Price per unit (optional)")).toHaveValue(
        "2.50",
      );
    });
    expect(window.getByLabelText("Name")).toHaveValue("Milks");
  });
});

describe("the focus on a row (SYN-1.5)", () => {
  const row = (name: RegExp) => screen.getByRole("button", { name });

  it("stays when a row above disappears", async () => {
    const state = await open(milk, bananas, butter);
    row(/^Bananas/).focus();
    state.theyWrite({ items: [bananas, butter] });
    await waitFor(() => {
      expect(box("Milk")).toBeNull();
    });
    expect(row(/^Bananas/)).toHaveFocus();
  });

  it("goes on from a row that is gone: to the next, the previous, the page", async () => {
    const state = await open(milk, bananas, butter);
    row(/^Bananas/).focus();
    state.theyChange(bananas.id, { checkedAt: time });
    await waitFor(() => {
      expect(row(/^Butter/)).toHaveFocus();
    });
    state.theyWrite({ items: [milk] });
    await waitFor(
      () => {
        expect(row(/^Milk/)).toHaveFocus();
      },
      { timeout: 3000 },
    );
    state.theyWrite({ items: [] });
    await waitFor(
      () => {
        expect(screen.getByRole("main")).toHaveFocus();
      },
      { timeout: 3000 },
    );
  });

  it("stays on a row that moved to another card", async () => {
    const state = await open(milk, bananas);
    const dairy = {
      id: "0198d000-0000-7000-8000-000000000001",
      parentId: null,
      position: 0,
      name: "Dairy",
    };
    state.list = { ...state.list, catalog: { categories: [dairy], units: [] } };
    row(/^Milk/).focus();
    state.theyChange(milk.id, { categoryId: dairy.id });
    await screen.findByRole("heading", { name: "Dairy" });
    expect(row(/^Milk/)).toHaveFocus();
  });

  it("stays in the cart's drawer", async () => {
    const inCart = milkIs({ checkedAt: time });
    const state = await open(inCart, { ...butter, checkedAt: time }, bananas);
    await user().click(screen.getByRole("button", { name: /^Cart/ }));
    const drawer = within(await screen.findByRole("dialog", { name: "Cart" }));
    drawer.getByRole("button", { name: /^Milk/ }).focus();
    state.theyChange(milk.id, { checkedAt: null });
    await waitFor(() => {
      expect(drawer.getByRole("button", { name: /^Butter/ })).toHaveFocus();
    });
  });

  it("closing the window of an item put back meanwhile keeps it in the drawer", async () => {
    const inCart = milkIs({ checkedAt: time });
    const state = await open(inCart, { ...butter, checkedAt: time }, bananas);
    await user().click(screen.getByRole("button", { name: /^Cart/ }));
    const drawer = await screen.findByRole("dialog", { name: "Cart" });
    await user().click(within(drawer).getByRole("button", { name: /^Milk/ }));
    await screen.findByRole("dialog", { name: "Edit item" });
    state.theyChange(milk.id, { checkedAt: null });
    await waitFor(() => {
      expect(
        within(drawer).queryByRole("button", { name: /^Milk/, hidden: true }),
      ).toBeNull();
    });
    const focused: (Element | null)[] = [];
    const note = () => focused.push(document.activeElement);
    window.addEventListener("focusin", note);
    await user().keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Edit item" })).toBeNull();
    });
    await waitFor(() => {
      expect(drawer).toContainElement(document.activeElement as HTMLElement);
    });
    window.removeEventListener("focusin", note);
    expect(focused.filter((one) => !drawer.contains(one))).toEqual([]);
  });

  it("a menu open on a row that is gone closes, and the next row has it", async () => {
    const state = await open(milk, bananas);
    row(/^Milk/).focus();
    await user().keyboard("m");
    await screen.findByRole("menu");
    state.theyWrite({ items: [bananas] });
    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    await waitFor(() => {
      expect(row(/^Bananas/)).toHaveFocus();
    });
  });

  it("stays away from the rows when it was not on one", async () => {
    const state = await open(milk, bananas);
    row(/^Milk/).focus();
    screen.getByRole("button", { name: "List actions" }).focus();
    state.theyWrite({ items: [bananas] });
    await waitFor(() => {
      expect(box("Milk")).toBeNull();
    });
    expect(screen.getByRole("button", { name: "List actions" })).toHaveFocus();
  });
});

it("SYN-2.1: I change the price, another the name: both stay", async () => {
  const state = await open(milk);
  const window = await edit(/^Milk/);
  await user().type(window.getByLabelText("Price per unit (optional)"), "2.50");
  state.theyChange(milk.id, { name: "Oat milk" });
  await waitFor(() => {
    expect(window.getByLabelText("Name")).toHaveValue("Oat milk");
  });
  await user().click(window.getByRole("button", { name: "Save" }));
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  await waitFor(() => {
    expect(state.sent).toEqual([{ price: 250 }]);
  });
  expect(state.list.items[0]).toMatchObject({ name: "Oat milk", price: 250 });
  expect(
    await screen.findByRole("button", { name: /^Oat milk/ }),
  ).toBeVisible();
});

describe("an item removed while its window is open", () => {
  const goneWindow = async () => {
    const window = within(
      await screen.findByRole("dialog", {
        name: "This item is no longer on the list",
      }),
    );
    expect(window.queryAllByRole("textbox")).toEqual([]);
    // ✕ and the button.
    expect(window.getAllByRole("button").map((one) => one.textContent)).toEqual(
      expect.arrayContaining(["Close"]),
    );
    expect(window.queryByRole("button", { name: "Save" })).toBeNull();
    return window;
  };
  const close = async (window: Awaited<ReturnType<typeof goneWindow>>) => {
    await user().click(
      window.getAllByRole("button", { name: "Close" }).at(-1) as HTMLElement,
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /no longer/ })).toBeNull();
    });
  };

  it("the window says so and only closes", async () => {
    const state = await open(milk, bananas);
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Name"), "s");
    state.theyWrite({ items: [bananas] });
    await close(await goneWindow());
    expect(state.sent).toEqual([]);
  });

  it("the same in the cart's drawer, which stays", async () => {
    const state = await open(milkIs({ checkedAt: time }), bananas);
    await user().click(screen.getByRole("button", { name: /^Cart/ }));
    const drawer = within(await screen.findByRole("dialog", { name: "Cart" }));
    await user().click(drawer.getByRole("button", { name: /^Milk/ }));
    await screen.findByRole("dialog", { name: "Edit item" });
    state.theyWrite({ items: [bananas] });
    await close(await goneWindow());
    expect(screen.getByRole("dialog", { name: "Cart" })).toBeVisible();
  });

  it("SYN-2.1: a save refused for it turns the window into the same one, without a toast", async () => {
    const state = await open(milk, bananas);
    const window = await edit(/^Milk/);
    await user().type(window.getByLabelText("Note (optional)"), "cold");
    state.list = { ...state.list, items: [bananas] };
    await user().click(window.getByRole("button", { name: "Save" }));
    await goneWindow();
    expect(screen.queryByText(/wasn't saved/)).toBeNull();
  });
});
