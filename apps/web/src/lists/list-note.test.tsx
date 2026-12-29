// What is tested: a list's note on its screen and the window that writes it,
// on the real page against the fake API. jsdom has no layout, so the heights
// that decide the fold are stubbed; a browser checks the real ones
// (e2e/tests/lists.spec.ts).
//
// Cases:
// - LST-7.1: a note taller than two lines has Show all, which unfolds it and
//   becomes Show less; a short one has neither
// - LST-7.2: a link hidden by the fold unfolds the note when it takes focus
// - LST-7.1: Shift+N adds the first note, with a counter of its characters
// - LST-7.1: an emptied note disappears and ⋮ takes the focus; an unchanged
//   one sends nothing
// - LST-7.1: an archived list shows its note with no way to write it
// - a save that fails keeps the window and the text, with the reason
// - SYN-2.2: a note changed meanwhile shows both versions; Esc comes back with
//   my text, and a third version shows again before mine is saved
// - SYN-2.2: keeping the one on the list saves nothing more; a deleted note is
//   said to be deleted

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bananas, listId, listWith } from "../test/items.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

// The note's text is `tall` px high in a box that shows 40.
function layout(tall: number) {
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(tall);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(40);
}

afterEach(() => {
  vi.restoreAllMocks();
});

// The server's note; a PUT written from another one is refused.
async function open(note: string | null, archivedAt: string | null = null) {
  const state = { note, puts: [] as unknown[] };
  server.use(
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json({
        ...listWith(bananas),
        note: state.note,
        archivedAt,
      }),
    ),
    http.put(`/api/lists/${listId}/note`, async ({ request }) => {
      const body = (await request.json()) as {
        note: string | null;
        base: string | null;
      };
      state.puts.push(body);
      if (body.base !== state.note)
        return HttpResponse.json(
          { error: { code: "note_changed", message: "Changed" } },
          { status: 409 },
        );
      state.note = body.note;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  await renderApp(`/lists/${listId}`);
  await screen.findByRole("button", { name: "List actions" });
  return state;
}

const pencil = () => screen.getByRole("button", { name: "Edit note" });
const field = () => screen.getByRole("textbox", { name: "Note" });
const press = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));
const gone = (name: string) =>
  waitFor(() => {
    expect(screen.queryByRole("dialog", { name })).not.toBeInTheDocument();
  });
async function write(text: string) {
  await userEvent.clear(field());
  if (text) await userEvent.type(field(), text);
  await press("Save");
}
const versions = () =>
  screen.findByRole("dialog", { name: "The note has two versions" });

describe("a list's note", () => {
  it("LST-7.1: a note taller than two lines has Show all, which unfolds it and becomes Show less; a short one has neither", async () => {
    layout(100);
    await open("Milk\nBread\nEggs");
    await userEvent.click(
      await screen.findByRole("button", { name: "Show all" }),
    );
    const less = screen.getByRole("button", { name: "Show less" });
    expect(less).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(less);
    expect(screen.getByRole("button", { name: "Show all" })).toBeVisible();
  });

  it("LST-7.1: a note that fits has no Show all", async () => {
    layout(40);
    await open("Milk");
    await screen.findByText("Milk");
    expect(
      screen.queryByRole("button", { name: "Show all" }),
    ).not.toBeInTheDocument();
  });

  it("LST-7.2: a link hidden by the fold unfolds the note when it takes focus", async () => {
    layout(100);
    Object.defineProperty(HTMLElement.prototype, "offsetTop", {
      configurable: true,
      get: () => 60,
    });
    try {
      await open("a\nb\nc\nhttps://example.com");
      await screen.findByRole("button", { name: "Show all" });
      screen.getByRole("link", { name: "https://example.com" }).focus();
      expect(
        await screen.findByRole("button", { name: "Show less" }),
      ).toBeVisible();
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "offsetTop");
    }
  });

  it("LST-7.1: Shift+N adds the first note, with a counter of its characters", async () => {
    const state = await open(null);
    await screen.findByRole("checkbox", { name: "Bananas" });
    await userEvent.keyboard("{Shift>}N{/Shift}");
    await screen.findByRole("dialog", { name: "List note" });
    await waitFor(() => {
      expect(field()).toHaveFocus();
    });
    await userEvent.type(field(), "Żur 🥣");
    expect(screen.getByText("5 of 2000 characters")).toBeVisible();
    await press("Save");
    await gone("List note");
    expect(state.puts).toEqual([{ note: "Żur 🥣", base: null }]);
    expect(await screen.findByText("Żur 🥣")).toBeVisible();
  });

  it("LST-7.1: an emptied note disappears and ⋮ takes the focus; an unchanged one sends nothing", async () => {
    const state = await open("Milk");
    await userEvent.click(pencil());
    await press("Save");
    await gone("List note");
    expect(state.puts).toEqual([]);

    await userEvent.click(pencil());
    await write("");
    await gone("List note");
    expect(state.puts).toEqual([{ note: null, base: "Milk" }]);
    expect(screen.queryByText("Milk")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "List actions" }),
      ).toHaveFocus();
    });
  });

  it("LST-7.1: an archived list shows its note with no way to write it", async () => {
    await open("Milk", "2026-11-01T12:00:00.000Z");
    expect(await screen.findByText("Milk")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Edit note" }),
    ).not.toBeInTheDocument();
    await press("List actions");
    await screen.findByRole("menu");
    expect(
      screen.queryByRole("menuitem", { name: /^List note/ }),
    ).not.toBeInTheDocument();
  });

  it("a save that fails keeps the window and the text, with the reason", async () => {
    await open("Milk");
    server.use(
      http.put(`/api/lists/${listId}/note`, () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    await userEvent.click(pencil());
    await write("Bread");
    const window = screen.getByRole("dialog", { name: "List note" });
    expect(await within(window).findByRole("alert")).toHaveTextContent(
      "The note wasn't saved.",
    );
    expect(field()).toHaveValue("Bread");
  });

  it("SYN-2.2: a note changed meanwhile shows both versions; Esc comes back with my text, and a third version shows again before mine is saved", async () => {
    const state = await open("Milk");
    await userEvent.click(pencil());
    state.note = "Milk and bread";
    await write("Milk and eggs");

    const window = await versions();
    expect(window).toHaveTextContent("Milk and bread");
    expect(screen.getByLabelText("Your version")).toHaveValue("Milk and eggs");
    await userEvent.keyboard("{Escape}");
    await gone("The note has two versions");
    expect(field()).toHaveValue("Milk and eggs");

    await press("Save");
    await versions();
    state.note = "Butter";
    await press("Save my version");
    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: "The note has two versions" }),
      ).toHaveTextContent("Butter");
    });
    await press("Save my version");
    await gone("List note");
    expect(state.note).toBe("Milk and eggs");
    expect(state.puts.at(-1)).toEqual({
      note: "Milk and eggs",
      base: "Butter",
    });
  });

  it("SYN-2.2: keeping the one on the list saves nothing more; a deleted note is said to be deleted", async () => {
    const state = await open("Milk");
    await userEvent.click(pencil());
    state.note = null;
    await write("Eggs");
    expect(await versions()).toHaveTextContent("The note was deleted.");
    await press("Keep the one on the list");
    await gone("List note");
    expect(state.puts).toHaveLength(1);
    expect(screen.queryByText("Eggs")).not.toBeInTheDocument();
  });
});
