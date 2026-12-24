// What is tested: the deletion of the account.
//
// Cases:
// - DeleteAccount:
//   - ACC-6.1: the dialog says what goes; an empty and a wrong password stay
//     in it
//   - ACC-6.1: the deletion opens Lists with a toast; any 401 counts as
//     deleted and does not open /login?ended; the focus is on the page's main
//     part
//   - a deletion whose answer was lost: the error, then the next try's 401
//     counts as deleted
//   - busy while it waits

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

async function open(...answers: (() => Response | Promise<Response>)[]) {
  const sent: unknown[] = [];
  server.use(
    http.get("/api/auth/get-session", () =>
      HttpResponse.json({
        user: { name: "Ala", email: "ala@example.com", isAnonymous: false },
      }),
    ),
    http.post("/api/account/delete", async ({ request }) => {
      sent.push(await request.json());
      const answer = answers[sent.length - 1] ?? answers.at(-1);
      return answer?.() ?? new HttpResponse(null, { status: 204 });
    }),
    http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
  );
  const router = await renderApp("/settings");
  await userEvent.click(
    await screen.findByRole("button", { name: "Delete my account" }),
  );
  const dialog = within(await screen.findByRole("alertdialog"));
  const field = () =>
    dialog.getByLabelText("Your password", { selector: "input" });
  const confirm = () =>
    userEvent.click(dialog.getByRole("button", { name: "Delete account" }));
  return { sent, router, dialog, field, confirm };
}

const status = (code: number) => () =>
  HttpResponse.json(
    { error: { code: "unauthorized", message: "Sign-in required" } },
    { status: code },
  );

describe("DeleteAccount", () => {
  it("ACC-6.1: the dialog says what goes; an empty and a wrong password stay in it", async () => {
    const { sent, router, dialog, field, confirm } = await open(() =>
      HttpResponse.json(
        { error: { code: "wrong_password", message: "Wrong password." } },
        { status: 400 },
      ),
    );
    expect(dialog.getByText("Delete your account?")).toBeInTheDocument();
    expect(dialog.getAllByRole("listitem").map((li) => li.textContent)).toEqual(
      [
        "all your lists, archived ones too",
        "your templates",
        "your catalog: products, categories and units",
        "your name, email and password",
      ],
    );

    await confirm();
    expect(dialog.getByText("Enter your password.")).toBeInTheDocument();
    expect(sent).toEqual([]);

    await userEvent.type(field(), "wrong");
    await confirm();

    expect(await dialog.findByText("Wrong password.")).toBeInTheDocument();
    expect(sent).toEqual([{ password: "wrong" }]);
    expect(router.state.location.pathname).toBe("/settings");
  });

  it.each([204, 401])(
    "ACC-6.1: an answer %i opens Lists with a toast, not /login?ended",
    async (code) => {
      const assign = vi.fn();
      vi.stubGlobal("location", {
        href: window.location.href,
        origin: window.location.origin,
        pathname: "/settings",
        assign,
      });
      const { router, field, confirm } = await open(
        code === 204
          ? () => new HttpResponse(null, { status: 204 })
          : status(code),
      );

      await userEvent.type(field(), "secret");
      await confirm();

      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/");
      });
      expect(router.state.location.state).toEqual({ guestInfo: true });
      expect(
        await screen.findAllByText("Your account was deleted."),
      ).not.toHaveLength(0);
      expect(localStorage.getItem("szop-account")).toBeNull();
      expect(assign).not.toHaveBeenCalled();
      expect(screen.getByRole("main")).toHaveFocus();
    },
  );

  it("a deletion whose answer was lost counts as done on the next try", async () => {
    const { router, dialog, field, confirm } = await open(
      () => HttpResponse.error(),
      status(401),
    );

    await userEvent.type(field(), "secret");
    await confirm();
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the account. Check your connection and try again.",
    );
    await confirm();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("is busy while it waits", async () => {
    const { dialog, field, confirm } = await open(async () => {
      await delay("infinite");
      return new HttpResponse(null, { status: 204 });
    });

    await userEvent.type(field(), "secret");
    await confirm();
    await userEvent.keyboard("{Escape}");

    expect(
      dialog.getByRole("button", { name: "Delete account" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
