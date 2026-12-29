// What is tested: the phone's menu, which loads on demand: the frame with the
// real route table, and the piece held back or failing by hand.
//
// Cases:
// - AppShell's drawer:
//   - opens on the first tap, also when its piece arrives late and ☰ is tapped
//     again meanwhile; the focus goes into it, and back to ☰ on Esc
//   - says so when the piece cannot be loaded, keeps the page, and the next
//     tap tries again

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { drawerPiece } from "./drawer-piece.ts";

const real = drawerPiece.load;

async function renderPage() {
  await renderApp("/design");
  return screen.getByRole("button", { name: "Open menu" });
}

const drawer = () => screen.queryByRole("dialog", { name: "Menu" });

describe("AppShell's drawer", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    drawerPiece.loaded = undefined;
  });

  it("opens on the first tap, also when its piece arrives late; the focus goes in, and back to ☰ on Esc", async () => {
    const gate = Promise.withResolvers<undefined>();
    vi.spyOn(drawerPiece, "load").mockImplementation(async () => {
      await gate.promise;
      return real();
    });
    const button = await renderPage();

    await userEvent.click(button);
    await userEvent.click(button);
    expect(drawer()).toBeNull();
    expect(button).toHaveAttribute("aria-expanded", "true");

    gate.resolve(undefined);
    const menu = await screen.findByRole("dialog", { name: "Menu" });
    await waitFor(() => {
      expect(menu).toContainElement(document.activeElement as HTMLElement);
    });
    await userEvent.keyboard("{Escape}");

    await waitFor(() => {
      expect(drawer()).toBeNull();
    });
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("says so when the piece cannot be loaded, keeps the page, and the next tap tries again", async () => {
    const load = vi
      .spyOn(drawerPiece, "load")
      .mockRejectedValue(new TypeError("Failed to fetch"));
    const button = await renderPage();

    fireEvent.click(button);

    expect(
      (await screen.findAllByText(/The menu could not be loaded/))[0],
    ).toBeInTheDocument();
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();

    load.mockImplementation(real);
    fireEvent.click(button);
    expect(
      await screen.findByRole("dialog", { name: "Menu" }),
    ).toBeInTheDocument();
  });
});
