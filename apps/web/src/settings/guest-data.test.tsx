// What is tested: the Settings page's "Your data as a guest" card.
//
// Cases:
// - GuestData:
//   - ACC-7.3: the dialog says what goes and asks for no password; the deletion
//     opens Lists with a toast; a 401 counts as deleted
//   - a guest whose lists are in an account now: /login?confirmed, no toast
//   - ACC-7.3: a failed deletion stays in the dialog

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

async function open(status: number, body: string | null = null) {
  server.use(
    http.delete("/api/guest", () => new HttpResponse(body, { status })),
    http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
  );
  const router = await renderApp("/settings");
  const card = within(
    await screen.findByRole("region", { name: "Your data as a guest" }),
  );
  const register = card.getByRole("link", { name: "Create account" });
  expect(register).toHaveAttribute("href", "/register");
  // Or the button's transparent border hides the outline's.
  expect(register).not.toHaveClass("border-transparent");
  await userEvent.click(card.getByRole("button", { name: "Delete my data" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  const confirm = () =>
    userEvent.click(dialog.getByRole("button", { name: "Delete my data" }));
  return { router, dialog, confirm };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GuestData", () => {
  it.each([204, 401])(
    "ACC-7.3: an answer %i opens Lists with a toast",
    async (status) => {
      const { router, dialog, confirm } = await open(status);
      expect(dialog.getByText("Delete your data?")).toBeInTheDocument();
      expect(dialog.getAllByRole("listitem")).toHaveLength(3);
      expect(dialog.queryByLabelText("Your password")).toBeNull();

      await confirm();

      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/");
      });
      expect(
        await screen.findAllByText("Your data was deleted."),
      ).not.toHaveLength(0);
    },
  );

  it("a converted guest's 401 opens /login?confirmed, with no toast", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      href: window.location.href,
      origin: window.location.origin,
      pathname: "/settings",
      assign,
    });
    const { router, dialog, confirm } = await open(
      401,
      JSON.stringify({
        error: { code: "guest_converted", message: "Confirmed elsewhere" },
      }),
    );

    await confirm();

    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/login?confirmed");
    });
    await delay(50);
    expect(router.state.location.pathname).toBe("/settings");
    expect(screen.queryByText("Your data was deleted.")).toBeNull();
    expect(dialog.queryByRole("alert")).toBeNull();
  });

  it("ACC-7.3: a failed deletion stays in the dialog", async () => {
    const { router, dialog, confirm } = await open(500);

    await confirm();

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Couldn't delete your data. Check your connection and try again.",
    );
    expect(router.state.location.pathname).toBe("/settings");
  });
});
