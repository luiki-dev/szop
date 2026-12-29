// What is tested: the links of an item's note on its row of the list's screen
// (LST-7.2, ITM-1.4), on the real page against the fake API.
//
// Cases:
// - ITM-1.4: a row with one link has ↗, which opens it in a new tab and checks
//   nothing
// - LST-7.2: two links make ↗ a menu of both, and the row takes the focus back
// - L on a row in focus opens its link, and the row's menu has Open link
// - L on a row with two links opens their menu; Enter and Esc come back to
//   the row
// - a note without a link gives its row neither

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { bananas, listId, listWith } from "../../test/items.ts";
import { renderApp } from "../../test/render-app.tsx";
import { server } from "../../test/server.ts";

async function open(note: string | null) {
  const patches: unknown[] = [];
  server.use(
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json(listWith({ ...bananas, note })),
    ),
    http.patch(`/api/lists/${listId}/items/${bananas.id}`, () => {
      patches.push(1);
      return HttpResponse.json(bananas);
    }),
  );
  await renderApp(`/lists/${listId}`);
  await screen.findByRole("checkbox", { name: "Bananas" });
  return patches;
}

const row = () =>
  document.querySelector<HTMLElement>("[data-row-main]") as HTMLElement;
// jsdom follows no link: the click is caught.
function clicks() {
  const opened: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    opened.push(this.href);
  });
  return opened;
}

describe("a row's link", () => {
  it("ITM-1.4: a row with one link has ↗, which opens it in a new tab and checks nothing", async () => {
    const patches = await open("see https://example.com/a.");
    const link = screen.getByRole("link", { name: "Open link" });
    expect(link).toHaveAttribute("href", "https://example.com/a");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    link.addEventListener("click", (event) => {
      event.preventDefault();
    });
    await userEvent.click(link);
    expect(patches).toEqual([]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("LST-7.2: two links make ↗ a menu of both, and the row takes the focus back", async () => {
    await open("https://a.example https://b.example");
    await userEvent.click(screen.getByRole("button", { name: "Open link" }));
    const links = await screen.findAllByRole("menuitem");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "https://a.example",
      "https://b.example",
    ]);
    expect(links[0]).toHaveAttribute("rel", "noopener noreferrer");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(row()).toHaveFocus();
    });
  });

  it("L on a row in focus opens its link, and the row's menu has Open link", async () => {
    await open("https://example.com");
    const opened = clicks();
    row().focus();
    await userEvent.keyboard("l");
    expect(opened).toEqual(["https://example.com/"]);
    await userEvent.keyboard("m");
    expect(
      await screen.findByRole("menuitem", { name: /^Open link/ }),
    ).toBeVisible();
  });

  it.each(["{Escape}", "{Enter}"])(
    "LST-7.2: L on a row with two links opens their menu, and %s gives the row the focus back",
    async (key) => {
      await open("https://a.example https://b.example");
      clicks();
      row().focus();
      await userEvent.keyboard("l");
      expect(await screen.findAllByRole("menuitem")).toHaveLength(2);
      await userEvent.keyboard(key);
      await waitFor(() => {
        expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(row()).toHaveFocus();
      });
    },
  );

  it("a note without a link gives its row neither", async () => {
    await open("ripe ones");
    expect(
      screen.queryByRole("link", { name: "Open link" }),
    ).not.toBeInTheDocument();
    row().focus();
    await userEvent.keyboard("m");
    await screen.findByRole("menu");
    expect(
      screen.queryByRole("menuitem", { name: /^Open link/ }),
    ).not.toBeInTheDocument();
  });
});
