// What is tested: the window that shares a list, opened from the list's screen
// against the fake API.
//
// Cases:
// - SHR-1.1: a list with nobody on it is shared from "Share", at inviting, with
//   "Can edit" chosen; a sent invitation shows the people
// - SHR-1.4: a wrong address and the server's refusals are said where they
//   belong, and the address stays
// - SHR-2.1: Copy link and a link's Copy make the link and say until when; the
//   write starts in the click; a refused copying shows the link to copy by
//   hand; a link that isn't made is said
// - the window stays, busy, while an invitation is sent; Cancel goes back or
//   closes
// - SHR-3.1: a person's level is shown ticked and changed; a level or person
//   gone meanwhile is said
// - SHR-3.2: access is removed after a question, and the focus goes on
// - SYN-1.5: a person who left takes the question about them, or their open
//   menu, along
// - SHR-2.4: an invitation is sent again or turned off, a link turned off
// - SHR-3.3: anyone else sees names only, and nothing is asked of the server
// - SHR-3.4: leaving asks first and goes to Lists, also for a guest and for
//   someone removed meanwhile
// - SHR-1.1: a guest is told that sharing needs an account
// - an archived list only takes access away
// - CON-1.2: the contacts are offered at the address, by name or address, and
//   five at most, and picked with the arrows; Esc never empties the address; an
//   address that is none of them is saved with the invitation, a second try
//   under the same ID, or from a person's menu; both sides are asked again
//   after a change of the other

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Contact, Person, SharingResponse } from "@szop/shared";
import { changedByOther } from "../test/event-source.ts";
import { bananas, listId, listWith } from "../test/items.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const me = "01890000-0000-7000-8000-000000000001";
const marta = "01890000-0000-7000-8000-000000000002";
const guest = "01890000-0000-7000-8000-000000000003";
const kuba = "01890000-0000-7000-8000-000000000004";
const later = "2027-01-03T12:00:00.000Z";

const person = (
  id: string,
  name: string | null,
  role: Person["role"],
): Person => ({
  id,
  name,
  guestNumber: name === null ? 1 : null,
  role,
  you: id === me,
});

const shared: SharingResponse = {
  people: [
    { ...person(me, "Ada", "owner"), address: "ada@example.com" },
    { ...person(marta, "Marta", "editor"), address: "marta@example.com" },
    { ...person(guest, null, "shopper"), address: null },
  ],
  invitations: [
    {
      id: kuba,
      email: "kuba@example.com",
      name: null,
      role: "shopper",
      expiresAt: later,
    },
  ],
  links: [{ url: "http://x/join/abc", role: "shopper", expiresAt: later }],
};

const nobody: SharingResponse = { people: [], invitations: [], links: [] };

interface Options {
  account?: boolean;
  data?: SharingResponse;
  list?: Record<string, unknown>;
  contacts?: Contact[];
}

async function open({
  account = true,
  data = nobody,
  list,
  contacts = [],
}: Options = {}) {
  const state = {
    data: structuredClone(data),
    calls: [] as string[],
  };
  const call = async (request: Request) => {
    const body = await request.text();
    state.calls.push(
      `${request.method} ${new URL(request.url).pathname}${body && ` ${body}`}`,
    );
  };
  const api = `/api/lists/${listId}`;
  const done = () => new HttpResponse(null, { status: 204 });
  server.use(
    http.get("/api/contacts", () => HttpResponse.json({ contacts })),
    http.get("/api/auth/get-session", () =>
      HttpResponse.json(
        account
          ? {
              user: {
                name: "Ada",
                email: "ada@example.com",
                isAnonymous: false,
              },
            }
          : null,
      ),
    ),
    http.get(api, () => HttpResponse.json({ ...listWith(bananas), ...list })),
    http.get(`${api}/sharing`, async ({ request }) => {
      await call(request);
      return HttpResponse.json(state.data);
    }),
    http.put(`${api}/links/:role`, async ({ request, params }) => {
      await call(request);
      return HttpResponse.json({
        url: "http://x/join/new",
        role: params["role"],
        expiresAt: later,
      });
    }),
    http.post(`${api}/invitations`, async ({ request }) => {
      await call(request.clone());
      const body = (await request.json()) as { email: string };
      if (body.email === "marta@example.com")
        return HttpResponse.json(
          {
            error: {
              code: "already_member",
              message: "This person already has access to this list.",
            },
          },
          { status: 409 },
        );
      if (body.email === "full@example.com")
        return HttpResponse.json(
          { error: { code: "list_full", message: "No more will fit." } },
          { status: 409 },
        );
      const refused: Record<string, [string, number, string]> = {
        "ada@example.com": ["own_address", 400, "That is your own address."],
        "bounce@example.com": [
          "invitation_not_sent",
          503,
          "The email didn't go out.",
        ],
        "often@example.com": ["too_many_requests", 429, "Wait a little."],
      };
      const [code, status, message] = refused[body.email] ?? [];
      if (code)
        return HttpResponse.json({ error: { code, message } }, { status });
      return HttpResponse.json({ id: kuba }, { status: 201 });
    }),
    http.post(`${api}/invitations/:id/resend`, async ({ request }) => {
      await call(request);
      return new HttpResponse(null, { status: 200 });
    }),
    http.delete(`${api}/invitations/:id`, async ({ request }) => {
      await call(request);
      state.data.invitations = [];
      return done();
    }),
    http.delete(`${api}/links/:role`, async ({ request }) => {
      await call(request);
      state.data.links = [];
      return done();
    }),
    http.patch(`${api}/people/:id`, async ({ request }) => {
      await call(request);
      return HttpResponse.json(
        { error: { code: "not_found", message: "Not found" } },
        { status: 404 },
      );
    }),
    http.delete(`${api}/people/:id`, async ({ request, params }) => {
      await call(request);
      state.data.people = state.data.people.filter(
        (one) => one.id !== params["id"],
      );
      return done();
    }),
  );
  const router = await renderApp(`/lists/${listId}`);
  await screen.findByRole("button", { name: "List actions" });
  return { state, router };
}

async function openWindow(entry: "Share" | "Who has access", options = {}) {
  const opened = await open(options);
  await press("button", "List actions");
  await userEvent.click(
    await screen.findByRole("menuitem", { name: new RegExp(`^${entry}`) }),
  );
  await screen.findByRole("dialog");
  return opened;
}

const press = async (role: string, name: string | RegExp) => {
  await userEvent.click(await screen.findByRole(role, { name }));
};
const email = () => screen.getByRole("combobox", { name: "Email" });
const invite = async (address: string) => {
  await userEvent.clear(email());
  await userEvent.type(email(), address);
  await press("button", "Send invitation");
};
const rowOf = (name: RegExp) => screen.findByRole("button", { name });
const full = { openLinks: true, members: [marta, guest] };

describe("inviting", () => {
  it("SHR-1.1: starts with Can edit, and a sent invitation shows the people", async () => {
    const { state } = await openWindow("Share");
    expect(
      screen.getByRole("dialog", { name: "Share list" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Can edit" })).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Can shop" }),
    ).toHaveAccessibleDescription("Checks items off and writes notes.");
    state.data = structuredClone(shared);
    await invite("kuba@example.com");
    expect(
      await screen.findByText("Invitation sent to kuba@example.com"),
    ).toHaveAttribute("role", "status");
    expect(
      screen.getByRole("button", { name: "Invite another person" }),
    ).toHaveFocus();
    expect(state.calls).toContain(
      `POST /api/lists/${listId}/invitations {"email":"kuba@example.com","role":"editor"}`,
    );
  });

  it("SHR-1.4: says each refusal and keeps the address", async () => {
    const { state } = await openWindow("Share");
    await invite("nonsense");
    expect(email()).toHaveAccessibleDescription("Enter a valid email address.");
    expect(state.calls).toEqual([]);
    await invite("marta@example.com");
    await waitFor(() => {
      expect(email()).toHaveAccessibleDescription(
        "This person already has access to this list.",
      );
    });
    await invite("full@example.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No more will fit.",
    );
    expect(email()).toHaveValue("full@example.com");
    expect(
      screen.getByRole("dialog", { name: "Share list" }),
    ).toBeInTheDocument();
  });

  it("SHR-2.1: Copy link says until when", async () => {
    const write = vi.fn(() => Promise.resolve());
    const { state } = await openWindow("Share");
    vi.stubGlobal("ClipboardItem", vi.fn());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write },
    });
    await press("button", "Copy link");
    expect(
      await screen.findByText("Copied. The link works until 3 Jan 2027."),
    ).toBeInTheDocument();
    expect(state.calls).toContain(`PUT /api/lists/${listId}/links/editor`);
  });

  it("SHR-2.1: a refused copying shows the link to copy by hand", async () => {
    await openWindow("Share");
    vi.stubGlobal("ClipboardItem", vi.fn());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write: () => Promise.reject(new Error("NotAllowedError")) },
    });
    await press("button", "Copy link");
    const field = await screen.findByRole("textbox", {
      name: "Copy the link by hand",
    });
    expect(field).toHaveValue("http://x/join/new");
    expect(field).toHaveFocus();
    await userEvent.click(screen.getByRole("radio", { name: "Can shop" }));
    expect(field).not.toBeInTheDocument();
  });

  it("takes an address while the link to copy by hand is shown", async () => {
    await openWindow("Share");
    refuseCopying();
    await press("button", "Copy link");
    await byHand();
    await userEvent.type(email(), "kuba@example.com");
    expect(email()).toHaveValue("kuba@example.com");
    expect(email()).toHaveFocus();
  });
});

const refuseCopying = () => {
  stubClipboard(() => Promise.reject(new Error("NotAllowedError")));
};
function stubClipboard(write: () => Promise<void>) {
  vi.stubGlobal("ClipboardItem", vi.fn());
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { write },
  });
}
const byHand = () =>
  screen.findByRole<HTMLInputElement>("textbox", {
    name: "Copy the link by hand",
  });

describe("inviting, what else can happen", () => {
  it("SHR-1.4: says one's own address at the field", async () => {
    await openWindow("Share");
    await invite("ada@example.com");
    await waitFor(() => {
      expect(email()).toHaveAccessibleDescription("That is your own address.");
    });
    // At the field, not as the form's own message.
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it.each([
    ["bounce@example.com", "The email didn't go out."],
    ["often@example.com", "Wait a little."],
  ])("SHR-1.4: keeps the server's words for %s", async (address, words) => {
    await openWindow("Share");
    await invite(address);
    expect(await screen.findByRole("alert")).toHaveTextContent(words);
  });

  it("stays, with a busy button, while the invitation is sent", async () => {
    await openWindow("Share");
    server.use(
      http.post(`/api/lists/${listId}/invitations`, () => delay("infinite")),
    );
    await invite("kuba@example.com");
    const send = screen.getByRole("button", { name: "Send invitation" });
    expect(send).toHaveAttribute("aria-busy", "true");
    await userEvent.keyboard("{Escape}");
    await press("button", "Close");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("Cancel closes the window that started at inviting", async () => {
    await openWindow("Share");
    await press("button", "Cancel");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("Cancel goes back to the people it was reached from", async () => {
    await openWindow("Who has access", { data: shared, list: full });
    await press("button", "Invite another person");
    await press("button", "Cancel");
    expect(
      await screen.findByRole("dialog", { name: "Who has access" }),
    ).toBeInTheDocument();
  });

  it("SHR-2.1: a link that isn't made is said, with no field", async () => {
    await openWindow("Share");
    refuseCopying();
    server.use(
      http.put(
        `/api/lists/${listId}/links/:role`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await press("button", "Copy link");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The link wasn't made.",
    );
    expect(screen.queryByRole("textbox", { name: /by hand/ })).toBeNull();
  });
});

// A browser's menu takes a while to close; jsdom's is gone at once.
function closingTakes(finished: Promise<unknown>) {
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => [{ finished }],
  });
}

describe("a link's Copy", () => {
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, "getAnimations");
  });
  const openMenu = async () => {
    const opened = await openWindow("Who has access", {
      data: shared,
      list: full,
    });
    await userEvent.click(await rowOf(/^Link/));
    const copy = await screen.findByRole("menuitem", { name: "Copy" });
    return { ...opened, copy };
  };

  it("SHR-2.1: writes within the click and says until when", async () => {
    const write = vi.fn(() => Promise.resolve());
    const { state, copy } = await openMenu();
    stubClipboard(write);
    // The menu never finishes closing, and nothing is awaited: a browser that
    // wants the tap gets the write in it.
    closingTakes(new Promise(() => undefined));
    fireEvent.click(copy);
    expect(write).toHaveBeenCalled();
    expect(
      await screen.findByText("Copied. The link works until 3 Jan 2027."),
    ).toBeInTheDocument();
    expect(state.calls).toContain(`PUT /api/lists/${listId}/links/shopper`);
  });

  it("SHR-2.1: refused, leaves the focus in the field, its text selected", async () => {
    const { copy } = await openMenu();
    refuseCopying();
    closingTakes(new Promise((done) => setTimeout(done, 200)));
    await userEvent.click(copy);
    const field = await byHand();
    await waitFor(() => {
      expect(screen.queryByRole("menu")).toBeNull();
    });
    expect(field).toHaveFocus();
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe("http://x/join/new".length);
  });
});

describe("the owner's people", () => {
  it("SHR-3.1: shows everyone but the owner, with the level ticked", async () => {
    const { state } = await openWindow("Who has access", {
      data: shared,
      list: full,
    });
    expect(await rowOf(/^Marta/)).toHaveTextContent(
      "Can editmarta@example.com",
    );
    expect(screen.getByRole("button", { name: /^Guest 1/ })).toHaveTextContent(
      "Can shopfrom a link",
    );
    expect(
      screen.getByRole("button", { name: /^kuba@example.com/ }),
    ).toHaveTextContent("Can shop · invitation until 3 Jan 2027");
    expect(
      screen.getByRole("button", { name: /^Link: can shop/ }),
    ).toHaveTextContent("Valid until 3 Jan 2027");
    expect(screen.queryByRole("button", { name: /^Ada/ })).toBeNull();

    await userEvent.click(await rowOf(/^Marta/));
    expect(
      await screen.findByRole("menuitemcheckbox", { name: "Can edit" }),
    ).toBeChecked();
    await press("menuitemcheckbox", "Can edit");
    expect(state.calls.join()).not.toContain("PATCH");

    await userEvent.click(await rowOf(/^Marta/));
    await press("menuitemcheckbox", "Can shop");
    expect(
      await screen.findAllByText(
        "The people on this list have changed. Check them and try again.",
      ),
    ).not.toHaveLength(0);
    expect(state.calls).toContain(
      `PATCH /api/lists/${listId}/people/${marta} {"role":"shopper"}`,
    );
  });

  it("SHR-3.2: removes access after a question", async () => {
    await openWindow("Who has access", { data: shared, list: full });
    await userEvent.click(await rowOf(/^Marta/));
    // A line keeps it apart from the two levels.
    expect(await screen.findByRole("separator")).toBeInTheDocument();
    await press("menuitem", "Remove access");
    const question = await screen.findByRole("alertdialog", {
      name: "Remove access?",
    });
    // It dims the window it stands over.
    expect(
      document.querySelector("[data-slot=alert-dialog-overlay]"),
    ).toBeInTheDocument();
    expect(question).toHaveTextContent(
      "Marta will stop seeing this list at once. The link they joined with will stop working too.",
    );
    await userEvent.click(
      within(question).getByRole("button", { name: "Remove access" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^Marta/ })).toBeNull();
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Guest 1/ })).toHaveFocus();
    });
  });

  it.each([
    ["the question about removing them", true],
    ["their open menu", false],
  ])("SYN-1.5: a person who left takes %s along", async (_name, asked) => {
    const { state } = await openWindow("Who has access", {
      data: shared,
      list: full,
    });
    await userEvent.click(await rowOf(/^Marta/));
    if (asked) {
      await press("menuitem", "Remove access");
      await screen.findByRole("alertdialog");
    } else await screen.findByRole("menu");
    state.data = {
      ...shared,
      people: shared.people.filter((one) => one.id !== marta),
    };
    changedByOther(listId);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Guest 1/ })).toHaveFocus();
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("SHR-2.4: sends an invitation again, and turns it and a link off", async () => {
    const { state } = await openWindow("Who has access", {
      data: shared,
      list: full,
    });
    await userEvent.click(await rowOf(/^kuba/));
    await press("menuitem", "Send again");
    expect(
      await screen.findAllByText("Invitation sent to kuba@example.com"),
    ).not.toHaveLength(0);
    await userEvent.click(await rowOf(/^kuba/));
    await press("menuitem", "Turn off");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^kuba/ })).toBeNull();
    });
    await userEvent.click(await rowOf(/^Link/));
    await press("menuitem", "Turn off");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^Link/ })).toBeNull();
    });
    expect(state.calls).toEqual(
      expect.arrayContaining([
        `POST /api/lists/${listId}/invitations/${kuba}/resend`,
        `DELETE /api/lists/${listId}/invitations/${kuba}`,
        `DELETE /api/lists/${listId}/links/shopper`,
      ]),
    );
  });

  it("says that nobody else has access once the last one went", async () => {
    await openWindow("Who has access", {
      data: { ...nobody, links: shared.links },
      list: { openLinks: true },
    });
    await userEvent.click(await rowOf(/^Link/));
    await press("menuitem", "Turn off");
    expect(
      await screen.findByText("Nobody else has access."),
    ).toBeInTheDocument();
  });

  it("goes back from inviting with Esc, then closes", async () => {
    await openWindow("Who has access", { data: shared, list: full });
    await press("button", "Invite another person");
    expect(
      screen.getByRole("dialog", { name: "Share list" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(
      await screen.findByRole("dialog", { name: "Who has access" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("an archived list only takes access away", async () => {
    await openWindow("Who has access", {
      data: shared,
      list: { ...full, archivedAt: later },
    });
    await userEvent.click(await rowOf(/^Marta/));
    // Besides that, only Marta can still be saved as a contact.
    expect(
      (await screen.findAllByRole("menuitem")).map((one) => one.textContent),
    ).toEqual(["Save in contacts", "Remove access"]);
    expect(screen.queryByRole("menuitemcheckbox")).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(
      screen.queryByRole("button", { name: "Invite another person" }),
    ).toBeNull();
  });
});

describe("anyone else", () => {
  const others = {
    role: "editor",
    people: [
      person(marta, "Marta", "owner"),
      person(me, "Ada", "editor"),
      person(guest, null, "shopper"),
    ],
  };

  it("SHR-3.3: sees names only, and nothing is asked of the server", async () => {
    const { state } = await openWindow("Who has access", { list: others });
    const window = screen.getByRole("dialog", { name: "Who has access" });
    expect(window).toHaveTextContent("MartaShares this list");
    expect(window).toHaveTextContent("Ada (you)Can edit");
    expect(window).toHaveTextContent("Guest 1Can shop");
    expect(window).not.toHaveTextContent("@");
    expect(state.calls).toEqual([]);
  });

  it.each([
    ["SHR-3.4: leaves after a question", true, 204],
    ["SHR-3.3, SHR-3.4: a guest leaves it too", false, 204],
    ["SHR-3.4: leaving a list one is off already ends the same", true, 404],
  ])("%s", async (_, account, status) => {
    const { state, router } = await openWindow("Who has access", {
      account,
      list: others,
    });
    if (status === 404)
      server.use(
        http.delete(`/api/lists/${listId}/people/me`, ({ request }) => {
          state.calls.push(`DELETE ${new URL(request.url).pathname}`);
          return HttpResponse.json(
            { error: { code: "not_found", message: "Not found" } },
            { status },
          );
        }),
      );
    await press("button", "Leave list");
    const question = await screen.findByRole("alertdialog", {
      name: "Leave the list?",
    });
    expect(question).toHaveTextContent(
      "To come back, you'll need a new invitation.",
    );
    await userEvent.click(
      within(question).getByRole("button", { name: "Leave list" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(state.calls).toEqual([`DELETE /api/lists/${listId}/people/me`]);
  });
});

it("SHR-1.1: tells a guest that sharing needs an account", async () => {
  const { state } = await openWindow("Share", { account: false });
  const window = await screen.findByRole("dialog", {
    name: "Sharing needs an account",
  });
  expect(
    within(window).getByRole("link", { name: "Create account" }),
  ).toHaveAttribute("href", "/register");
  expect(within(window).getByRole("link", { name: "Log in" })).toHaveAttribute(
    "href",
    "/login",
  );
  expect(state.calls).toEqual([]);
});

describe("contacts in the sharing window", () => {
  const contact = (n: number, email: string, name: string | null): Contact => ({
    id: `01890000-0000-7000-8000-0000000000c${String(n)}`,
    email,
    name,
    accountName: null,
    lists: [],
  });
  // As the server sends them: the ones invited last first.
  const contacts = [
    contact(1, "ola@example.com", "Ola"),
    contact(2, "ada@example.com", "Myself"),
    contact(3, "marta@example.com", "Marta"),
    contact(4, "jan.k@example.com", "Jan Kowalski"),
  ];
  const offered = () =>
    screen.queryAllByRole("option").map((one) => one.textContent);

  it("CON-1.2: offers the last invited in an empty field, then by name or address", async () => {
    await openWindow("Who has access", { data: shared, contacts, list: full });
    await press("button", "Invite another person");
    await userEvent.click(email());
    // Neither oneself nor who is on the list already.
    await waitFor(() => {
      expect(offered()).toEqual([
        "Olaola@example.com",
        "Jan Kowalskijan.k@example.com",
      ]);
    });
    await userEvent.type(email(), "kow");
    expect(offered()).toEqual(["Jan Kowalskijan.k@example.com"]);
    await userEvent.clear(email());
    await userEvent.type(email(), "ola@");
    expect(offered()).toEqual(["Olaola@example.com"]);
  });

  it("CON-1.2: ↓ and Enter fill the address without sending; Esc closes the offer only", async () => {
    const { state } = await openWindow("Share", { contacts });
    await userEvent.click(email());
    await screen.findAllByRole("option");
    await userEvent.keyboard("{Escape}");
    expect(offered()).toEqual([]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.type(email(), "o");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(email()).toHaveValue("ola@example.com");
    expect(email()).toHaveFocus();
    expect(offered()).toEqual([]);
    expect(state.calls.filter((one) => one.startsWith("POST"))).toEqual([]);
  });

  it("CON-1.2: offers five at most, and nobody who is on the list by another address", async () => {
    const many = [5, 6, 7, 8, 9].map((n) =>
      contact(n, `p${String(n)}@example.com`, null),
    );
    const known = {
      ...contact(0, "marta@work.example", "Marta"),
      lists: [{ id: listId, name: "Party", role: "editor" as const }],
    };
    await openWindow("Share", { contacts: [known, ...contacts, ...many] });
    await userEvent.click(email());
    await waitFor(() => {
      expect(offered()).toEqual([
        "Olaola@example.com",
        "Martamarta@example.com",
        "Jan Kowalskijan.k@example.com",
        "p5@example.com",
        "p6@example.com",
      ]);
    });
  });

  it("CON-1.2: Esc keeps the address of an invitation on its way", async () => {
    const { state } = await openWindow("Share", { contacts });
    const gate = Promise.withResolvers<undefined>();
    server.use(
      http.post(`/api/lists/${listId}/invitations`, async () => {
        await gate.promise;
        return HttpResponse.error();
      }),
    );
    await userEvent.type(email(), "new@example.com{Enter}");
    await userEvent.keyboard("{Escape}");
    expect(email()).toHaveValue("new@example.com");
    gate.resolve(undefined);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Send invitation" }),
      ).toBeEnabled();
    });
    expect(email()).toHaveValue("new@example.com");
    expect(state.calls.filter((one) => one.startsWith("POST"))).toEqual([]);
  });

  it("CON-1.2: a second try saves the contact under the same ID", async () => {
    await openWindow("Share", { contacts });
    const ids: unknown[] = [];
    server.use(
      http.post(`/api/lists/${listId}/invitations`, async ({ request }) => {
        const body = (await request.json()) as { contact: { id: string } };
        ids.push(body.contact.id);
        return HttpResponse.error();
      }),
    );
    await userEvent.type(email(), "new@example.com");
    await press("checkbox", "Save in contacts");
    for (const tries of [1, 2]) {
      await press("button", "Send invitation");
      await waitFor(() => {
        expect(ids).toHaveLength(tries);
      });
      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: "Send invitation" }),
        ).toBeEnabled();
      });
    }
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[1]).toBe(ids[0]);
  });

  it("CON-1.2: asks for the people and the list after a contact, and for the contacts after a person", async () => {
    await openWindow("Who has access", { data: shared, list: full });
    const asked: string[] = [];
    server.use(
      // Notes the request and leaves the answer to the others.
      http.all("/api/*", ({ request }) => {
        asked.push(`${request.method} ${new URL(request.url).pathname}`);
      }),
      http.post("/api/contacts", () => HttpResponse.json({}, { status: 201 })),
    );
    await userEvent.click(await rowOf(/^Marta/));
    await press("menuitem", "Save in contacts");
    await press("button", "Save");
    await screen.findByRole("dialog", { name: "Who has access" });
    await waitFor(() => {
      expect(asked).toEqual(
        expect.arrayContaining([
          "POST /api/contacts",
          `GET /api/lists/${listId}/sharing`,
          `GET /api/lists/${listId}`,
        ]),
      );
    });
    asked.length = 0;
    await userEvent.click(await rowOf(/^Marta/));
    await press("menuitemcheckbox", "Can shop");
    await waitFor(() => {
      expect(asked).toContain("GET /api/contacts");
    });
  });

  it("CON-1.2: saves an address that is no contact with the invitation", async () => {
    const { state } = await openWindow("Share", { contacts });
    const box = () =>
      screen.queryByRole("checkbox", { name: "Save in contacts" });
    await userEvent.type(email(), "ola@example.com");
    expect(box()).not.toBeInTheDocument();
    await userEvent.clear(email());
    await userEvent.type(email(), "new@example");
    expect(box()).not.toBeInTheDocument();
    await userEvent.type(email(), ".com");
    expect(box()).not.toBeChecked();
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Save in contacts" }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: /^Name/ }),
      "Nowa",
    );
    await press("button", "Send invitation");
    await waitFor(() => {
      expect(state.calls.find((one) => one.startsWith("POST"))).toMatch(
        /"contact":\{"id":"[0-9a-f-]{36}","name":"Nowa"\}/,
      );
    });
  });

  it("CON-1.2: an unticked box sends no contact", async () => {
    const { state } = await openWindow("Share", { contacts });
    await invite("new@example.com");
    await waitFor(() => {
      expect(state.calls.find((one) => one.startsWith("POST"))).toMatch(
        /invitations \{"email":"new@example.com","role":"editor"\}$/,
      );
    });
  });

  it.each([
    ["Marta", "marta@example.com", "Marta"],
    ["Zed", "zed@example.com", ""],
    ["kuba@example.com", "kuba@example.com", ""],
  ])(
    "CON-1.2: %s's menu opens a new contact, with a guest's own name only",
    async (row, address, name) => {
      const data = structuredClone(shared);
      // Marta typed their name as a guest; Zed's is their account's.
      Object.assign(data.people[1] ?? {}, { guest: true });
      data.people[2] = {
        ...person(guest, "Zed", "shopper"),
        address: "zed@example.com",
      };
      await openWindow("Who has access", { data, list: full });
      await userEvent.click(await rowOf(new RegExp(`^${row}`)));
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Save in contacts" }),
      );
      const window = await screen.findByRole("dialog", { name: "New contact" });
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      expect(
        within(window).getByRole("textbox", { name: "Email" }),
      ).toHaveValue(address);
      expect(
        within(window).getByRole("textbox", { name: /^Name/ }),
      ).toHaveValue(name);
      await userEvent.click(
        within(window).getByRole("button", { name: "Cancel" }),
      );
      await screen.findByRole("dialog", { name: "Who has access" });
      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: new RegExp(`^${row}`) }),
        ).toHaveFocus();
      });
    },
  );

  it("CON-1.2: no Save in contacts for a contact, nor without an address", async () => {
    const data = structuredClone(shared);
    await openWindow("Who has access", { data, contacts, list: full });
    for (const row of [/^Marta/, /^Guest/]) {
      await userEvent.click(await rowOf(row));
      await screen.findAllByRole("menuitemcheckbox");
      expect(
        screen.queryByRole("menuitem", { name: "Save in contacts" }),
      ).not.toBeInTheDocument();
      await userEvent.keyboard("{Escape}");
    }
  });
});
