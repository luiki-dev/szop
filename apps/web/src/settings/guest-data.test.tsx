// What is tested: the Settings page's "Your data as a guest" card.
//
// Cases:
// - GuestData:
//   - ACC-7.3: the dialog says what goes and asks for no password; the deletion
//     opens Lists with a toast; a 401 counts as deleted
//   - ACC-7.3: a failed deletion stays in the dialog

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

async function open(status: number) {
  server.use(
    http.delete("/api/guest", () => new HttpResponse(null, { status })),
    http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
  );
  const router = await renderApp("/settings");
  const card = within(
    await screen.findByRole("region", { name: "Your data as a guest" }),
  );
  const register = card.getByRole("link", { name: "Create account" });
  expect(register).toHaveAttribute("href", "/register");
  // Merged, or the button's transparent border hides the outline's.
  expect(register).not.toHaveClass("border-transparent");
  await userEvent.click(card.getByRole("button", { name: "Delete my data" }));
  const dialog = within(await screen.findByRole("alertdialog"));
  const confirm = () =>
    userEvent.click(dialog.getByRole("button", { name: "Delete my data" }));
  return { router, dialog, confirm };
}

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

  it("ACC-7.3: a failed deletion stays in the dialog", async () => {
    const { router, dialog, confirm } = await open(500);

    await confirm();

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Couldn't delete your data. Check your connection and try again.",
    );
    expect(router.state.location.pathname).toBe("/settings");
  });
});
