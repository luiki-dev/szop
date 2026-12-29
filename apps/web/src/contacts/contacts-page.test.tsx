// What is tested: the Contacts page at /contacts and its window, against the
// fake API.
//
// Cases:
// - CON-1.1: the contacts by name, each with its address and shared lists; the
//   empty state; a new contact saved from the window; a taken address said at
//   the field
// - CON-1.3: a change sends only what changed, and nothing changed sends
//   nothing; a name from an account is text; a tap on a list, an archived one
//   too, goes to it
// - CON-1.4: deleted at once, with Undo that sends the same contact; a failed
//   deletion and a failed Undo are said; two deletions in a row stay; the focus
//   goes to the next row, the previous one, then the button
// - a guest is told that sharing needs an account, and nothing is asked

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Contact } from "@szop/shared";
import { listId, listWith } from "../test/items.ts";
import { threeLists } from "../test/lists.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const marta: Contact = {
  id: "01890000-0000-7000-8000-000000000011",
  email: "marta@example.com",
  name: "Marta",
  accountName: null,
  lists: [
    { id: listId, name: "Weekend", role: "editor" },
    {
      id: "01890000-0000-7000-8000-000000000012",
      name: "BBQ",
      role: "shopper",
    },
  ],
};
const ada: Contact = {
  id: "01890000-0000-7000-8000-000000000013",
  email: "zz@example.com",
  name: "typed",
  accountName: "Ada",
  lists: [],
};
const bare: Contact = {
  id: "01890000-0000-7000-8000-000000000014",
  email: "kuba@example.com",
  name: null,
  accountName: null,
  lists: [],
};

async function open(contacts: Contact[], account = true) {
  const state = { contacts: structuredClone(contacts), calls: [] as string[] };
  const call = async (request: Request) => {
    const body = await request.clone().text();
    state.calls.push(
      `${request.method} ${new URL(request.url).pathname}${body && ` ${body}`}`,
    );
  };
  server.use(
    http.get("/api/auth/get-session", () =>
      HttpResponse.json(
        account
          ? {
              user: {
                name: "Me",
                email: "me@example.com",
                isAnonymous: false,
              },
            }
          : null,
      ),
    ),
    http.get("/api/contacts", async ({ request }) => {
      await call(request);
      return HttpResponse.json({ contacts: state.contacts });
    }),
    http.post("/api/contacts", async ({ request }) => {
      await call(request);
      const body = (await request.json()) as Contact;
      if (body.email === marta.email)
        return HttpResponse.json(
          {
            error: {
              code: "contact_exists",
              message: "This address is already in your contacts.",
            },
          },
          { status: 409 },
        );
      state.contacts.push({ ...body, accountName: null, lists: [] });
      return HttpResponse.json(body, { status: 201 });
    }),
    http.patch("/api/contacts/:id", async ({ request }) => {
      await call(request);
      return HttpResponse.json({});
    }),
    http.delete("/api/contacts/:id", async ({ request, params }) => {
      await call(request);
      state.contacts = state.contacts.filter((one) => one.id !== params["id"]);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get("/api/lists/:id", ({ params }) => {
      const list = marta.lists.find((one) => one.id === params["id"]);
      return HttpResponse.json({
        ...listWith(),
        ...threeLists[0],
        id: list?.id,
        name: list?.name,
        archivedAt: list?.name === "BBQ" ? "2026-12-01T10:00:00.000Z" : null,
      });
    }),
  );
  const router = await renderApp("/contacts");
  return { state, router };
}

const rows = () =>
  within(screen.getByRole("main"))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

const writes = (calls: string[]) =>
  calls.filter((one) => !one.startsWith("GET"));

describe("the contacts page", () => {
  it("CON-1.1: lists the contacts by name, with address and shared lists", async () => {
    await open([marta, bare, ada]);
    expect(await screen.findByText("3 contacts")).toBeInTheDocument();
    expect(rows()).toEqual([
      "Adazz@example.com",
      "kuba@example.com",
      "Martamarta@example.com · 2 shared lists",
    ]);
  });

  it("CON-1.1: says that there are none, and saves a new one", async () => {
    const { state } = await open([]);
    expect(
      await screen.findByRole("heading", { name: "You have no contacts yet" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New contact" }));
    const window = await screen.findByRole("dialog", { name: "New contact" });
    const name = within(window).getByRole("textbox", { name: /^Name/ });
    await waitFor(() => {
      expect(name).toHaveFocus();
    });
    await userEvent.type(name, "Ola");
    await userEvent.type(
      within(window).getByRole("textbox", { name: "Email" }),
      "Ola@Example.com{Enter}",
    );
    expect(await screen.findByText("1 contact")).toBeInTheDocument();
    expect(writes(state.calls)).toEqual([
      expect.stringMatching(
        /^POST \/api\/contacts .*"email":"ola@example.com","name":"Ola"/,
      ),
    ]);
  });

  it("CON-1.1: a taken address is said at the field, and the window stays", async () => {
    await open([]);
    await userEvent.click(
      await screen.findByRole("button", { name: "New contact" }),
    );
    const email = await screen.findByRole("textbox", { name: "Email" });
    await userEvent.type(email, `${marta.email}{Enter}`);
    await waitFor(() => {
      expect(email).toHaveAccessibleDescription(
        "This address is already in your contacts.",
      );
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("CON-1.3: a change sends only what changed", async () => {
    const { state } = await open([marta]);
    await userEvent.click(
      await screen.findByRole("button", { name: /^Marta/ }),
    );
    const name = await screen.findByRole("textbox", { name: /^Name/ });
    await userEvent.type(name, " K");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(writes(state.calls)).toEqual([
        `PATCH /api/contacts/${marta.id} {"name":"Marta K"}`,
      ]);
    });
  });

  it("CON-1.3: nothing changed closes without a request", async () => {
    const { state } = await open([marta]);
    const row = await screen.findByRole("button", { name: /^Marta/ });
    await userEvent.click(row);
    await userEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(writes(state.calls)).toEqual([]);
    expect(screen.getByRole("button", { name: /^Marta/ })).toHaveFocus();
  });

  it("CON-1.3: a name from the person's account is text, not a field", async () => {
    await open([ada]);
    await userEvent.click(await screen.findByRole("button", { name: /^Ada/ }));
    const window = await screen.findByRole("dialog", { name: "Ada" });
    expect(
      within(window).getByText("From this person's account."),
    ).toBeInTheDocument();
    expect(
      within(window).queryByRole("textbox", { name: /^Name/ }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["Weekend", marta.lists[0]?.id],
    ["BBQ", marta.lists[1]?.id],
  ])("CON-1.3: the shared list %s opens from the window", async (list, id) => {
    const { router } = await open([marta, bare]);
    await userEvent.click(
      await screen.findByRole("button", { name: /^Marta/ }),
    );
    await userEvent.click(
      await screen.findByRole("link", { name: new RegExp(`^${list}`) }),
    );
    expect(
      await screen.findByRole("heading", { name: list }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/lists/${String(id)}`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("CON-1.4: deletes at once, and Undo sends the same contact again", async () => {
    const { state } = await open([marta, bare]);
    await userEvent.click(
      await screen.findByRole("button", { name: /^Marta/ }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete contact" }),
    );
    expect(await screen.findByText("1 contact")).toBeInTheDocument();
    expect(
      screen.getAllByText(
        "Contact “Marta” deleted. Access to 2 lists stays.",
      )[0],
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("2 contacts")).toBeInTheDocument();
    expect(writes(state.calls)).toEqual([
      `DELETE /api/contacts/${marta.id}`,
      `POST /api/contacts {"id":"${marta.id}","email":"marta@example.com","name":"Marta"}`,
    ]);
  });

  it("CON-1.4: D deletes the focused row; the focus goes to the next, the previous, the button", async () => {
    await open([ada, bare, marta]);
    (await screen.findByRole("button", { name: /^kuba/ })).focus();
    await userEvent.keyboard("d");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Marta/ })).toHaveFocus();
    });
    expect(
      screen.getAllByText("Contact “kuba@example.com” deleted.")[0],
    ).toBeInTheDocument();
    await userEvent.keyboard("d");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Ada/ })).toHaveFocus();
    });
    await userEvent.keyboard("d");
    await screen.findByRole("heading", { name: "You have no contacts yet" });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "New contact" })).toHaveFocus();
    });
  });

  it("CON-1.4: of two deletions in a row, the second stays while the first is saved", async () => {
    const { state } = await open([ada, bare, marta]);
    const asked = () =>
      state.calls.filter((one) => one === "GET /api/contacts");
    // Each deletion waits for the test to let it go.
    const sent: string[] = [];
    const gates = [bare, marta].map(({ id }) => {
      const gate = Promise.withResolvers<undefined>();
      server.use(
        http.delete(`/api/contacts/${id}`, async () => {
          sent.push(id);
          await gate.promise;
          state.contacts = state.contacts.filter((one) => one.id !== id);
          return new HttpResponse(null, { status: 204 });
        }),
      );
      return gate;
    });
    (await screen.findByRole("button", { name: /^kuba/ })).focus();
    await userEvent.keyboard("dd");
    await waitFor(() => {
      expect(sent).toEqual([bare.id]);
    });
    gates[0]?.resolve(undefined);
    await waitFor(() => {
      expect(sent).toEqual([bare.id, marta.id]);
    });
    // The contacts were not asked for in between: Marta would be back.
    expect(asked()).toHaveLength(1);
    expect(rows()).toEqual(["Adazz@example.com"]);
    gates[1]?.resolve(undefined);
    await waitFor(() => {
      expect(asked()).toHaveLength(2);
    });
    expect(rows()).toEqual(["Adazz@example.com"]);
  });

  it("CON-1.4: an Undo that fails is said, and the contact stays deleted", async () => {
    await open([marta, bare]);
    server.use(http.post("/api/contacts", () => HttpResponse.error()));
    (await screen.findByRole("button", { name: /^Marta/ })).focus();
    await userEvent.keyboard("d");
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(
      (await screen.findAllByText(/^Undo wasn't saved\./))[0],
    ).toBeInTheDocument();
    expect(await screen.findByText("1 contact")).toBeInTheDocument();
  });

  it("CON-1.4: a deletion that fails brings the row back and says why", async () => {
    await open([bare]);
    server.use(
      http.delete("/api/contacts/:id", () =>
        HttpResponse.json(
          { error: { code: "internal", message: "Broken." } },
          { status: 500 },
        ),
      ),
    );
    (await screen.findByRole("button", { name: /^kuba/ })).focus();
    await userEvent.keyboard("d");
    expect(
      (await screen.findAllByText(/^“kuba@example.com” wasn't deleted\./))[0],
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^kuba/ })).toBeInTheDocument();
    expect(
      screen.queryByText("Contact “kuba@example.com” deleted."),
    ).not.toBeInTheDocument();
  });

  it("G K opens Contacts, and N a new contact", async () => {
    const { router } = await open([bare]);
    await screen.findByText("1 contact");
    await router.navigate("/settings");
    await screen.findByRole("heading", { level: 1, name: "Settings" });
    await userEvent.keyboard("gk");
    await screen.findByText("1 contact");
    expect(router.state.location.pathname).toBe("/contacts");
    await userEvent.keyboard("n");
    expect(
      await screen.findByRole("dialog", { name: "New contact" }),
    ).toBeInTheDocument();
  });

  it("tells a guest that sharing needs an account, and asks for nothing", async () => {
    const { state } = await open([], false);
    expect(
      await screen.findByRole("heading", { name: "Sharing needs an account" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create account" }),
    ).toBeInTheDocument();
    expect(state.calls).toEqual([]);
  });
});
