// What is tested: the deletion of the account.
//
// Cases:
// - DeleteAccount:
//   - ACC-6.1: the dialog says what goes; an empty and a wrong password stay
//     in it
//   - ACC-6.1: the deletion opens Lists with a toast; the focus is on the
//     page's main part
//   - a 401 on a first try deletes nothing: /login?ended, no toast, no error
//   - a deletion whose answer was lost: the error, then the next try's 401
//     counts as deleted
//   - a try answered 500 is not a lost answer: a 401 after it opens
//     /login?ended
//   - busy while it waits
//   - SHR-3.5: says how many people lose access to all the lists, archived too
//   - SHR-3.5: waits for the lists before the button can be used
//   - SHR-3.5: lists that cannot be read leave the question without a number

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { threeLists } from "../test/lists.ts";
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

  function stubLocation() {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      href: window.location.href,
      origin: window.location.origin,
      pathname: "/settings",
      assign,
    });
    return assign;
  }

  it("ACC-6.1: the deletion opens Lists with a toast, not /login?ended", async () => {
    const assign = stubLocation();
    const { router, field, confirm } = await open(
      () => new HttpResponse(null, { status: 204 }),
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
  });

  // Nothing left the account, and the dialog waits for the page load.
  async function expectEnded(
    assign: ReturnType<typeof stubLocation>,
    { router, dialog }: Awaited<ReturnType<typeof open>>,
  ) {
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith("/login?ended");
    });
    await delay(50);
    expect(router.state.location.pathname).toBe("/settings");
    expect(screen.queryByText("Your account was deleted.")).toBeNull();
    expect(dialog.queryByRole("alert")).toBeNull();
    expect(
      dialog.getByRole("button", { name: "Delete account" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(localStorage.getItem("szop-account")).not.toBeNull();
  }

  it("a 401 on a first try deletes nothing and opens /login?ended", async () => {
    const assign = stubLocation();
    const opened = await open(status(401));

    await userEvent.type(opened.field(), "secret");
    await opened.confirm();

    await expectEnded(assign, opened);
  });

  it("a 401 after a try answered 500 does not count as deleted", async () => {
    const assign = stubLocation();
    const opened = await open(status(500), status(401));

    await userEvent.type(opened.field(), "secret");
    await opened.confirm();
    expect(await opened.dialog.findByRole("alert")).toBeInTheDocument();
    await opened.confirm();

    await expectEnded(assign, opened);
  });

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

describe("DeleteAccount and shared lists", () => {
  const [party, weekend] = threeLists;
  async function ask(lists: () => Response | Promise<Response>) {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Ala", email: "ala@example.com", isAnonymous: false },
        }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    await renderApp("/settings");
    // Only the question's own read gets the answer under test.
    server.use(http.get("/api/lists", lists));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete my account" }),
    );
    const dialog = within(await screen.findByRole("alertdialog"));
    return {
      dialog,
      confirm: dialog.getByRole("button", { name: "Delete account" }),
    };
  }

  it("SHR-3.5: says how many people lose access to all the lists, archived too", async () => {
    const { dialog } = await ask(() =>
      HttpResponse.json({
        lists: [
          {
            ...party,
            members: [
              "11111111-1111-4111-8111-111111111111",
              "11111111-1111-4111-8111-111111111112",
            ],
          },
          {
            ...weekend,
            members: [
              "11111111-1111-4111-8111-111111111112",
              "11111111-1111-4111-8111-111111111113",
            ],
            archivedAt: "2026-11-01T12:00:00.000Z",
          },
        ],
        hasWorkspace: true,
      }),
    );
    expect(
      await dialog.findByText(/3 people will lose access to your lists\./),
    ).toBeInTheDocument();
  });

  it("SHR-3.5: waits for the lists before the button can be used", async () => {
    const { confirm } = await ask(async () => {
      await delay("infinite");
      return new HttpResponse(null);
    });
    expect(confirm).toBeDisabled();
  });

  it("SHR-3.5: lists that cannot be read leave the question without a number", async () => {
    const { dialog, confirm } = await ask(
      () => new HttpResponse(null, { status: 500 }),
    );
    await waitFor(() => {
      expect(confirm).toBeEnabled();
    });
    expect(dialog.queryByText(/lose access/)).not.toBeInTheDocument();
  });
});
