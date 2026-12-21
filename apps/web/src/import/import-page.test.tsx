// What is tested: the page at /import, opened through the real routes with the
// API's answers replaced.
//
// Cases:
// - /import:
//   - each list is a Checkbox: a square box in a 48 px row, not the native look
//   - ACC-4.7: opens with every list ticked
//   - ACC-4.7: shows the items of each list, in the singular too
//   - ACC-4.7: unticking a list follows in the counts, the sentence and the
//     button
//   - ACC-4.7: with none ticked, Import is off and a hint replaces the sentence
//   - ACC-4.7: a tap on a row's name toggles it
//   - ACC-4.7: words the sentence for one account list, and for none
//   - ACC-4.7: words the sentence for an account with no lists
//   - ACC-4.10: names what is lost (categories, units, saved orders), only what
//     applies
//   - ACC-4.11: says the own products come along, in the singular too
//   - ACC-4.7: lists and templates in two groups, each with its count and Select
//     all
//   - ACC-4.7: sends the ticked templates with the ticked lists
//   - ACC-4.11: own products alone: no groups, Import enabled
//   - ACC-4.10: says nothing when the guest has nothing of its own
//   - ACC-4.7: keeps all three wordings in the DOM, the other two hidden from
//     assistive technology
//   - ACC-4.7: while importing, the button is busy with its label kept, ignores
//     clicks, and the controls are off
//   - ACC-4.7: imports only the ticked lists, then goes to Lists with a toast
//   - ACC-4.7: says 1 list in the toast for one
//   - ACC-4.7: says 1 list for a single list, in the heading, the count and the
//     button
//   - ACC-4.7: a list unticked and ticked again is ticked
//   - ACC-4.5: a quota_exceeded 409 shows the server's text, keeps the ticks,
//     and Import can be pressed again
//   - LIM-4.8: a 429 [Too many requests], or a 503 [Service unavailable] with
//     no text of its own, on Import shows its text
//   - ACC-4.7: a failed import shows an alert, keeps the ticks, and the next
//     try removes it
//   - ACC-4.9: Decide later goes to Lists without a request
//   - ACC-4.9: Decide later is disabled while Import runs
//   - ACC-4.9: Decide later shows busy while Lists loads
//   - ACC-4.9: after a failure Decide later stays under the red box
//   - ACC-4.7: a 409 goes to Lists with no toast and no error
//   - ACC-4.7: a failed import that is not a lost connection leaves out that
//     sentence
//   - ACC-4.7: after an Import or a Discard answered with success or a 409
//     [Conflict], opening /import again does not show the old lists
//   - ACC-4.7: Discard asks first, for every list, ticked or not; Cancel keeps
//     the ticks
//   - ACC-4.7: says 1 list in the toast for one discarded
//   - ACC-4.7: while discarding, Discard is busy with its label and Cancel is
//     disabled
//   - ACC-4.7: Escape and a tap on the backdrop do not close the dialog while
//     it waits
//   - ACC-4.7: after a failure the red box shows, a tap on the backdrop keeps
//     the dialog and Escape closes it
//   - ACC-4.7: confirming makes Discard busy, then goes to Lists with a toast
//   - ACC-4.7: closing the dialog after a failed discard forgets the failure
//   - ACC-4.7: a failed discard keeps the dialog open with the alert, and
//     Discard tries again
//   - ACC-4.7: a failed discard of one list says so in the singular
//   - ACC-4.7: a failed discard that is not a lost connection leaves out that
//     sentence
//   - ACC-4.7: a 409 on Discard goes to Lists with no toast
//   - ACC-4.7: goes to Lists for a guest's session, which the page asks by
//     itself
//   - ACC-4.7: goes to Lists when the question answers 204, 404 [Not found] or
//     500 [Internal server error]

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { ImportSummary } from "@szop/shared";
import { server } from "../test/server.ts";
import { renderApp } from "../test/render-app.tsx";

const weekly = "0198a000-0000-7000-8000-000000000001";
const party = "0198a000-0000-7000-8000-000000000002";
const hardware = "0198a000-0000-7000-8000-000000000003";

const summary = {
  lists: [
    { id: weekly, name: "Weekly shop", itemCount: 3 },
    { id: party, name: "Party", itemCount: 7 },
    { id: hardware, name: "Hardware store", itemCount: 0 },
  ],
  accountListCount: 5,
  ownProductCount: 0,
  ownCategoryCount: 0,
  ownUnitCount: 0,
  templates: [],
  ownOrderCount: 0,
} satisfies ImportSummary;

const tWeekly = "0198a000-0000-7000-8000-0000000000a1";
const tParty = "0198a000-0000-7000-8000-0000000000a2";
const withTemplates = {
  ...summary,
  templates: [
    { id: tWeekly, name: "Weekly template", itemCount: 18 },
    { id: tParty, name: "Party template", itemCount: 25 },
  ],
} satisfies ImportSummary;

const session = (isAnonymous = false) =>
  http.get("/api/auth/get-session", () =>
    HttpResponse.json({
      user: { name: "Ania", email: "ania@example.com", isAnonymous },
    }),
  );

// The server's answer to the question: the summary until it is answered.
let asked = 0;
async function open(answer: ImportSummary | null = summary) {
  asked = 0;
  server.use(
    session(),
    http.get("/api/import", () => {
      asked += 1;
      return answer
        ? HttpResponse.json(answer)
        : new HttpResponse(null, { status: 204 });
    }),
  );
  return await renderApp("/import");
}

const box = (name: string) =>
  screen.getByRole("checkbox", { name: new RegExp(name) });
const importButton = (name: string) => screen.getByRole("button", { name });
const settle = () => new Promise((resolve) => setTimeout(resolve, 80));
const failureBanner = "Nothing has changed";
const refuse = (status: number, code?: string) =>
  HttpResponse.json(
    { error: { code: code ?? "x", message: "No." } },
    { status },
  );

// The text above the buttons keeps its height by holding all its wordings in
// one cell; the visible one is the one not hidden from the accessibility tree.
function wordings() {
  return screen.getAllByText(
    /names stay as they are|Tick what you want to keep/,
  );
}
const current = () => wordings().filter((w) => !w.hasAttribute("aria-hidden"));

const backdrop = () => {
  const el = document.querySelector<HTMLElement>(
    '[data-slot="alert-dialog-overlay"]',
  );
  if (!el) throw new Error("no backdrop");
  return el;
};

describe("/import", () => {
  it("each list is a Checkbox: a square box in a 48 px row, not the native look", async () => {
    await open();
    await screen.findByText("3 of 3 ticked");

    for (const input of screen.getAllByRole("checkbox")) {
      expect(input.closest("label")).toHaveClass("min-h-12");
      expect(input).toHaveClass("size-6", "appearance-none");
    }
  });

  it("ACC-4.7: opens with every list ticked", async () => {
    await open();

    expect(
      await screen.findByText(
        "This browser has 3 lists from before you logged in.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Lists in this browser" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 of 3 ticked")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Deselect all" }),
    ).toBeInTheDocument();
    expect(importButton("Import 3 lists")).toBeEnabled();
    for (const name of ["Weekly shop", "Party", "Hardware store"]) {
      expect(box(name)).toBeChecked();
    }
    expect(current()).toHaveLength(1);
    expect(current()[0]).toHaveTextContent(
      "Your account has 5 lists. Importing adds these 3 next to them; names stay as they are.",
    );
    expect(current()[0]).not.toHaveTextContent("unticked");
  });

  it("ACC-4.7: shows the items of each list, in the singular too", async () => {
    await open({
      lists: [
        { id: weekly, name: "Weekly shop", itemCount: 3 },
        { id: party, name: "Party", itemCount: 1 },
        { id: hardware, name: "Hardware store", itemCount: 0 },
      ],
      accountListCount: 5,
      ownProductCount: 0,
      ownCategoryCount: 0,
      ownUnitCount: 0,
      templates: [],
      ownOrderCount: 0,
    });

    expect(await screen.findByText("3 items")).toBeInTheDocument();
    expect(screen.getByText("1 item")).toBeInTheDocument();
    expect(screen.getByText("No items")).toBeInTheDocument();
  });

  it("ACC-4.7: unticking a list follows in the counts, the sentence and the button", async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText("3 of 3 ticked");

    await user.click(box("Hardware store"));

    expect(screen.getByText("2 of 3 ticked")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Select all" }),
    ).toBeInTheDocument();
    expect(importButton("Import 2 lists")).toBeEnabled();
    expect(current()[0]).toHaveTextContent(
      "Your account has 5 lists. Importing adds these 2 next to them; names stay as they are. The unticked list is deleted.",
    );

    await user.click(box("Party"));
    expect(current()[0]).toHaveTextContent(
      "Importing adds this list next to them; names stay as they are. The unticked lists are deleted.",
    );
    expect(importButton("Import 1 list")).toBeEnabled();
  });

  it("ACC-4.7: with none ticked, Import is off and a hint replaces the sentence", async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText("3 of 3 ticked");

    await user.click(screen.getByRole("button", { name: "Deselect all" }));

    expect(screen.getByText("0 of 3 ticked")).toBeInTheDocument();
    expect(importButton("Import 0 lists")).toBeDisabled();
    expect(current()[0]).toHaveTextContent(
      "Tick what you want to keep, or discard it.",
    );
    await user.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.getByText("3 of 3 ticked")).toBeInTheDocument();
  });

  it("ACC-4.7: a tap on a row's name toggles it", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(await screen.findByText("Party"));

    expect(box("Party")).not.toBeChecked();
  });

  it("ACC-4.7: words the sentence for one account list, and for none", async () => {
    await open({ ...summary, accountListCount: 1 });
    await screen.findByText("3 of 3 ticked");
    expect(current()[0]).toHaveTextContent(
      "Your account has 1 list. Importing adds these 3 next to it;",
    );
  });

  it.each([
    [
      1,
      0,
      0,
      "Own categories you added or changed in this browser will be lost.",
    ],
    [0, 1, 0, "Own units you added or changed in this browser will be lost."],
    [
      0,
      0,
      1,
      "Own saved orders you added or changed in this browser will be lost.",
    ],
    [
      1,
      1,
      0,
      "Own categories and units you added or changed in this browser will be lost.",
    ],
    [
      1,
      1,
      1,
      "Own categories, units and saved orders you added or changed in this browser will be lost.",
    ],
  ])(
    "ACC-4.10: names what is lost, only what applies (%i categories, %i units, %i orders)",
    async (ownCategoryCount, ownUnitCount, ownOrderCount, line) => {
      await open({
        ...summary,
        ownCategoryCount,
        ownUnitCount,
        ownOrderCount,
      });
      expect(await screen.findByText(line)).toBeInTheDocument();
    },
  );

  it.each([
    [1, "Your 1 own product comes along."],
    [3, "Your 3 own products come along."],
  ])(
    "ACC-4.11: says the %i own product(s) are copied",
    async (ownProductCount, line) => {
      await open({ ...summary, ownProductCount });
      expect(await screen.findByText(line)).toBeInTheDocument();
      expect(screen.queryByText(/will be lost/)).toBeNull();
    },
  );

  it("ACC-4.7: shows lists and templates as two groups, each with its own count and Select all", async () => {
    const user = userEvent.setup();
    await open(withTemplates);
    expect(
      await screen.findByText(
        "This browser has 3 lists and 2 templates from before you logged in.",
      ),
    ).toBeInTheDocument();
    const lists = within(screen.getByRole("group", { name: "Lists" }));
    const templates = within(screen.getByRole("group", { name: "Templates" }));
    expect(lists.getByText("3 of 3 ticked")).toBeInTheDocument();
    expect(templates.getByText("2 of 2 ticked")).toBeInTheDocument();
    expect(templates.getByText("18 items")).toBeInTheDocument();
    expect(importButton("Import 3 lists and 2 templates")).toBeEnabled();

    await user.click(box("Party template"));
    expect(templates.getByText("1 of 2 ticked")).toBeInTheDocument();
    expect(lists.getByText("3 of 3 ticked")).toBeInTheDocument();
    expect(importButton("Import 3 lists and 1 template")).toBeEnabled();

    await user.click(templates.getByRole("button", { name: "Select all" }));
    expect(templates.getByText("2 of 2 ticked")).toBeInTheDocument();
    await user.click(lists.getByRole("button", { name: "Deselect all" }));
    expect(lists.getByText("0 of 3 ticked")).toBeInTheDocument();
    expect(templates.getByText("2 of 2 ticked")).toBeInTheDocument();
    expect(importButton("Import 2 templates")).toBeEnabled();
  });

  it("ACC-4.7: sends the ticked templates with the ticked lists, and the toast counts both", async () => {
    const user = userEvent.setup();
    await open(withTemplates);
    let body: unknown;
    server.use(
      http.post("/api/import", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ imported: 4 });
      }),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(box("Party template"));
    await user.click(box("Hardware store"));

    await user.click(importButton("Import 2 lists and 1 template"));

    expect(
      await screen.findByText("4 lists and templates imported"),
    ).toBeInTheDocument();
    expect(body).toEqual({ listIds: [weekly, party], templateIds: [tWeekly] });
  });

  it("ACC-4.7: a guest with templates only: headline, toasts and dialog name templates", async () => {
    const user = userEvent.setup();
    await open({ ...withTemplates, lists: [] });
    expect(
      await screen.findByText(
        "This browser has 2 templates from before you logged in.",
      ),
    ).toBeInTheDocument();
    server.use(
      http.post("/api/import", () => HttpResponse.json({ imported: 2 })),
      http.post("/api/import/discard", () =>
        HttpResponse.json({ discarded: 2 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    expect(
      screen.getByRole("alertdialog", { name: "Discard 2 templates?" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(
      await screen.findByText("2 templates discarded"),
    ).toBeInTheDocument();
  });

  it("ACC-4.7: a template-only import says templates", async () => {
    const user = userEvent.setup();
    await open({ ...withTemplates, lists: [] });
    server.use(
      http.post("/api/import", () => HttpResponse.json({ imported: 2 })),
    );
    await screen.findByText("2 of 2 ticked");
    await user.click(importButton("Import 2 templates"));
    expect(await screen.findByText("2 templates imported")).toBeInTheDocument();
  });

  it("ACC-4.11: own products alone: the headline says data, the button names the products, Discard names them", async () => {
    const user = userEvent.setup();
    await open({ ...summary, lists: [], ownProductCount: 3 });
    expect(
      await screen.findByText(
        "This browser has data from before you logged in.",
      ),
    ).toBeInTheDocument();
    expect(importButton("Import 3 products")).toBeEnabled();
    server.use(
      http.post("/api/import/discard", () =>
        HttpResponse.json({ discarded: 0 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    expect(
      screen.getByRole("alertdialog", { name: "Discard your own products?" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("Products discarded")).toBeInTheDocument();
  });

  it("ACC-4.7: a mix of lists and templates discarded says lists and templates", async () => {
    const user = userEvent.setup();
    await open(withTemplates);
    server.use(
      http.post("/api/import/discard", () =>
        HttpResponse.json({ discarded: 5 }),
      ),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    expect(
      screen.getByRole("alertdialog", {
        name: "Discard 3 lists and 2 templates?",
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(
      await screen.findByText("5 lists and templates discarded"),
    ).toBeInTheDocument();
  });

  it("ACC-4.11: a guest with only own products sees no groups and can import", async () => {
    const user = userEvent.setup();
    await open({ ...summary, lists: [], ownProductCount: 3 });
    await screen.findByText("Your 3 own products come along.");
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByText(/ticked/)).toBeNull();
    let body: unknown;
    server.use(
      http.post("/api/import", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ imported: 0 });
      }),
    );

    await user.click(importButton("Import 3 products"));

    expect(await screen.findByText("Products imported")).toBeInTheDocument();
    expect(body).toEqual({ listIds: [], templateIds: [] });
  });

  it("ACC-4.10: says nothing when the guest has nothing of its own", async () => {
    await open();
    await screen.findByText("3 of 3 ticked");
    expect(screen.queryByText(/in this browser will be lost/)).toBeNull();
  });

  it("ACC-4.7: words the sentence for an account with no lists", async () => {
    await open({ ...summary, accountListCount: 0 });
    await screen.findByText("3 of 3 ticked");
    expect(current()[0]).toHaveTextContent(
      "Your account has no lists yet. Importing adds these 3 to it; names stay as they are.",
    );
  });

  it("ACC-4.7: keeps all three wordings in the DOM, the other two hidden from assistive technology", async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText("3 of 3 ticked");

    expect(wordings()).toHaveLength(3);
    expect(wordings().filter((w) => w.ariaHidden === "true")).toHaveLength(2);
    // Hidden ones keep their place in the cell, and only invisible.
    for (const w of wordings()) {
      expect(w).toHaveClass("col-start-1", "row-start-1");
      expect(w.classList.contains("invisible")).toBe(w.ariaHidden === "true");
    }

    await user.click(box("Party"));
    expect(wordings()).toHaveLength(3);
    expect(current()).toHaveLength(1);
    expect(current()[0]).toHaveTextContent("The unticked list is deleted.");
  });

  it("ACC-4.7: while importing, the button is busy with its label kept, ignores clicks, and the controls are off", async () => {
    const user = userEvent.setup();
    await open();
    let imports = 0;
    server.use(
      http.post("/api/import", async () => {
        imports++;
        await delay("infinite");
        return HttpResponse.json({ imported: 3 });
      }),
    );
    await screen.findByText("3 of 3 ticked");

    await user.click(importButton("Import 3 lists"));
    await user.click(importButton("Import 3 lists"));

    expect(importButton("Import 3 lists")).toHaveAttribute("aria-busy", "true");
    expect(imports).toBe(1);
    expect(box("Party")).toBeDisabled();
    expect(box("Party").closest("label")).toHaveClass("opacity-60");
    expect(screen.getByRole("button", { name: "Deselect all" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Discard them" })).toBeDisabled();
  });

  it("ACC-4.7: imports only the ticked lists, then goes to Lists with a toast", async () => {
    const user = userEvent.setup();
    const router = await open();
    let body: unknown;
    server.use(
      http.post("/api/import", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ imported: 2 });
      }),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(box("Hardware store"));

    server.use(
      http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
    );
    await user.click(importButton("Import 2 lists"));

    expect(await screen.findByText("2 lists imported")).toBeInTheDocument();
    expect(body).toEqual({ listIds: [weekly, party], templateIds: [] });
    expect(router.state.location.pathname).toBe("/");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Lists" }),
    ).toBeInTheDocument();
  });

  it("ACC-4.7: says 1 list in the toast for one", async () => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import", () => HttpResponse.json({ imported: 1 })),
    );
    await screen.findByText("3 of 3 ticked");

    await user.click(importButton("Import 3 lists"));

    expect(await screen.findByText("1 list imported")).toBeInTheDocument();
  });

  it("ACC-4.7: says 1 list for a single list, in the heading, the count and the button", async () => {
    await open({
      lists: [{ id: weekly, name: "Weekly shop", itemCount: 3 }],
      accountListCount: 0,
      ownProductCount: 0,
      ownCategoryCount: 0,
      ownUnitCount: 0,
      templates: [],
      ownOrderCount: 0,
    });

    expect(
      await screen.findByText(
        "This browser has 1 list from before you logged in.",
      ),
    ).toBeInTheDocument();
    expect(importButton("Import 1 list")).toBeEnabled();
  });

  it("ACC-4.7: a list unticked and ticked again is ticked", async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText("3 of 3 ticked");

    await user.click(box("Party"));
    await user.click(box("Party"));

    expect(box("Party")).toBeChecked();
    expect(screen.getByText("3 of 3 ticked")).toBeInTheDocument();
    expect(box("Party").closest("label")).not.toHaveClass("opacity-60");
  });

  it("ACC-4.5: a quota_exceeded 409 shows the server's text, keeps the ticks, and Import can be pressed again", async () => {
    const user = userEvent.setup();
    await open();
    let tries = 0;
    server.use(
      http.post("/api/import", () => {
        tries += 1;
        return HttpResponse.json(
          {
            error: {
              code: "quota_exceeded",
              message: "Nothing was imported. Untick some.",
            },
          },
          { status: 409 },
        );
      }),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(box("Hardware store"));

    await user.click(importButton("Import 2 lists"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nothing was imported. Untick some.",
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent(failureBanner);
    expect(screen.getByText("2 of 3 ticked")).toBeInTheDocument();
    expect(box("Hardware store")).not.toBeChecked();
    expect(importButton("Import 2 lists")).toBeEnabled();
    await user.click(importButton("Import 2 lists"));
    await waitFor(() => {
      expect(tries).toBe(2);
    });
  });

  it.each([
    ["a 429", 429, "too_many_requests", "Server text."],
    [
      "a 503 (no text of its own)",
      503,
      "service_unavailable",
      "The import failed. Nothing has changed. Check your connection and try again.",
    ],
  ])("LIM-4.8: %s on Import shows its text", async (_, status, code, shown) => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import", () =>
        HttpResponse.json(
          {
            error: {
              code,
              message: "Server text.",
            },
          },
          { status },
        ),
      ),
    );
    await user.click(
      await screen.findByRole("button", { name: "Import 3 lists" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(shown);
  });

  it("ACC-4.7: a failed import shows an alert, keeps the ticks, and the next try removes it", async () => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import", () => new HttpResponse(null, { status: 500 })),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(box("Hardware store"));

    await user.click(importButton("Import 2 lists"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "The import failed. Nothing has changed. Check your connection and try again.",
    );
    expect(alert).toHaveFocus();
    expect(alert).toHaveAttribute("tabindex", "-1");
    // A failure is not an answer: the question is not asked again.
    await settle();
    expect(asked).toBe(1);
    expect(
      alert.compareDocumentPosition(importButton("Import 2 lists")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText("2 of 3 ticked")).toBeInTheDocument();
    expect(box("Hardware store")).not.toBeChecked();
    expect(importButton("Import 2 lists")).toBeEnabled();

    server.use(
      http.post("/api/import", async () => {
        await delay("infinite");
        return HttpResponse.json({ imported: 2 });
      }),
    );
    await user.click(importButton("Import 2 lists"));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  it("ACC-4.9: Decide later goes to Lists without a request", async () => {
    const user = userEvent.setup();
    let writes = 0;
    const router = await open();
    server.use(
      http.post("/api/import", () => {
        writes += 1;
        return HttpResponse.json({ imported: 0 });
      }),
      http.delete("/api/import", () => {
        writes += 1;
        return HttpResponse.json({ discarded: 0 });
      }),
    );
    await screen.findByText("3 of 3 ticked");
    expect(screen.getByText(/We'll ask again next time/)).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Decide later" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Lists" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(writes).toBe(0);
  });

  it("ACC-4.9: Decide later is disabled while Import runs", async () => {
    const user = userEvent.setup();
    const router = await open();
    server.use(
      http.post("/api/import", async () => {
        await delay("infinite");
        return HttpResponse.json({ imported: 3 });
      }),
    );
    await screen.findByText("3 of 3 ticked");
    expect(
      screen.getByRole("link", { name: "Decide later" }),
    ).not.toHaveAttribute("aria-disabled");

    await user.click(importButton("Import 3 lists"));

    const later = await screen.findByRole("link", { name: "Decide later" });
    expect(later).toHaveAttribute("aria-disabled", "true");
    // Assistive technology fires the click CSS cannot stop.
    fireEvent.click(later);
    await settle();
    expect(router.state.location.pathname).toBe("/import");
  });

  it("ACC-4.9: Decide later shows busy while Lists loads", async () => {
    const user = userEvent.setup();
    const router = await open();
    server.use(http.get("/api/lists", () => delay("infinite")));
    await screen.findByText("3 of 3 ticked");

    await user.click(screen.getByRole("link", { name: "Decide later" }));

    const later = await screen.findByRole("link", { name: "Decide later" });
    await waitFor(() => {
      expect(later).toHaveAttribute("aria-busy", "true");
    });
    fireEvent.click(later);
    await settle();
    expect(router.state.location.pathname).toBe("/import");
  });

  it("ACC-4.9: after a failure Decide later stays under the red box", async () => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import", () => new HttpResponse(null, { status: 500 })),
    );
    await screen.findByText("3 of 3 ticked");

    await user.click(importButton("Import 3 lists"));

    const alert = await screen.findByRole("alert");
    const later = screen.getByRole("link", { name: "Decide later" });
    expect(later).not.toHaveAttribute("aria-disabled");
    expect(
      alert.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("ACC-4.7: a 409 goes to Lists with no toast and no error", async () => {
    const user = userEvent.setup();
    const router = await open();
    let gone = false;
    server.use(
      http.post("/api/import", () => {
        gone = true;
        return refuse(409, "nothing_to_import");
      }),
      http.get("/api/import", () =>
        gone
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(summary),
      ),
    );
    await screen.findByText("3 of 3 ticked");

    await user.click(importButton("Import 3 lists"));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/imported/)).not.toBeInTheDocument();
  });

  it("ACC-4.7: a failed import that is not a lost connection leaves out that sentence", async () => {
    const user = userEvent.setup();
    await open();
    server.use(http.post("/api/import", () => refuse(400, "bad")));
    await screen.findByText("3 of 3 ticked");

    await user.click(importButton("Import 3 lists"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      /^The import failed\. Nothing has changed\.$/,
    );
  });

  it.each([
    [
      "Import",
      "/api/import",
      "Import 3 lists",
      refuse(409, "nothing_to_import"),
    ],
    [
      "Discard",
      "/api/import/discard",
      "Discard them",
      refuse(409, "nothing_to_import"),
    ],
    [
      "Import",
      "/api/import",
      "Import 3 lists",
      HttpResponse.json({ imported: 3 }),
    ],
    [
      "Discard",
      "/api/import/discard",
      "Discard them",
      HttpResponse.json({ discarded: 3 }),
    ],
  ])(
    "ACC-4.7: after a %s answered (%#), opening /import again does not show the old lists",
    async (_name, url, button, answer) => {
      const user = userEvent.setup();
      const router = await open();
      // The server answers the question until the guest is gone, then takes
      // its time to answer again.
      let gone = false;
      let asked = 0;
      server.use(
        http.post(url, () => {
          gone = true;
          return answer.clone();
        }),
        http.get("/api/import", async () => {
          asked += 1;
          if (!gone) return HttpResponse.json(summary);
          await delay("infinite");
          return new HttpResponse(null, { status: 204 });
        }),
      );
      await screen.findByText("3 of 3 ticked");
      await user.click(screen.getByRole("button", { name: button }));
      if (url.endsWith("discard")) {
        await user.click(
          within(await screen.findByRole("alertdialog")).getByRole("button", {
            name: "Discard",
          }),
        );
      }
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/");
      });
      expect(router.state.historyAction).toBe("REPLACE");
      // The answer is asked again, for the cache to hold the server's.
      await waitFor(() => {
        expect(asked).toBeGreaterThanOrEqual(1);
      });
      // The move waits for the new answer, which is held: Lists stays on
      // screen, so the old lists cannot show.
      void router.navigate("/import");
      await waitFor(() => {
        expect(router.state.navigation.state).not.toBe("idle");
      });

      // Before any new answer: the cache holds none.
      expect(screen.queryByText("Weekly shop")).not.toBeInTheDocument();
    },
  );

  it("ACC-4.7: Discard asks first, for every list, ticked or not; Cancel keeps the ticks", async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText("3 of 3 ticked");
    await user.click(box("Hardware store"));

    await user.click(screen.getByRole("button", { name: "Discard them" }));

    const dialog = await screen.findByRole("alertdialog", {
      name: "Discard 3 lists?",
    });
    expect(dialog).toHaveTextContent(
      "They and their items are deleted for good.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.getByText("2 of 3 ticked")).toBeInTheDocument();
    expect(box("Hardware store")).not.toBeChecked();
  });

  it("ACC-4.7: says 1 list in the toast for one discarded", async () => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import/discard", () =>
        HttpResponse.json({ discarded: 1 }),
      ),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));

    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Discard",
      }),
    );

    expect(await screen.findByText("1 list discarded")).toBeInTheDocument();
  });

  it("ACC-4.7: while discarding, Discard is busy with its label and Cancel is disabled", async () => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import/discard", async () => {
        await new Promise(() => undefined);
      }),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));

    await waitFor(() => {
      expect(
        within(dialog).getByRole("button", { name: "Discard" }),
      ).toHaveAttribute("aria-busy", "true");
    });
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
  });

  it("ACC-4.7: Escape and a tap on the backdrop do not close the dialog while it waits", async () => {
    const user = userEvent.setup();
    await open();
    server.use(
      http.post("/api/import/discard", async () => {
        await new Promise(() => undefined);
      }),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));
    await waitFor(() => {
      expect(
        within(dialog).getByRole("button", { name: "Discard" }),
      ).toHaveAttribute("aria-busy", "true");
    });

    await user.keyboard("{Escape}");
    await user.click(backdrop());

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("ACC-4.7: after a failure the red box shows, a tap on the backdrop keeps the dialog and Escape closes it", async () => {
    const user = userEvent.setup();
    await open();
    server.use(http.post("/api/import/discard", () => refuse(500)));
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));
    await within(dialog).findByRole("alert");

    await user.click(backdrop());
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("ACC-4.7: confirming makes Discard busy, then goes to Lists with a toast", async () => {
    const user = userEvent.setup();
    const router = await open();
    server.use(
      http.post("/api/import/discard", async () => {
        await delay(50);
        return HttpResponse.json({ discarded: 3 });
      }),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");

    server.use(
      http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
    );
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));

    expect(
      await within(dialog).findByRole("button", { name: "Discard" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(await screen.findByText("3 lists discarded")).toBeInTheDocument();
    // The move to Lists waits for its data.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("ACC-4.7: closing the dialog after a failed discard forgets the failure", async () => {
    const user = userEvent.setup();
    await open();
    server.use(http.post("/api/import/discard", () => refuse(500)));
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));
    await within(dialog).findByRole("alert");

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Discard them" }));

    const again = await screen.findByRole("alertdialog");
    expect(within(again).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ACC-4.7: a failed discard keeps the dialog open with the alert, and Discard tries again", async () => {
    const user = userEvent.setup();
    const router = await open();
    server.use(
      http.post(
        "/api/import/discard",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");

    await user.click(within(dialog).getByRole("button", { name: "Discard" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "The lists weren't discarded. Check your connection and try again.",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    // A failure is not an answer: the question is not asked again.
    await settle();
    expect(asked).toBe(1);
    expect(screen.queryByText(failureBanner)).not.toBeInTheDocument();

    server.use(
      http.post("/api/import/discard", () =>
        HttpResponse.json({ discarded: 3 }),
      ),
      http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
    );
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));

    expect(await screen.findByText("3 lists discarded")).toBeInTheDocument();
    // The move to Lists waits for its data.
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("ACC-4.7: a failed discard of one list says so in the singular", async () => {
    const user = userEvent.setup();
    await open({
      lists: [{ id: weekly, name: "Weekly shop", itemCount: 3 }],
      accountListCount: 0,
      ownProductCount: 0,
      ownCategoryCount: 0,
      ownUnitCount: 0,
      templates: [],
      ownOrderCount: 0,
    });
    server.use(http.post("/api/import/discard", () => refuse(500)));
    await screen.findByText("1 of 1 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");

    await user.click(within(dialog).getByRole("button", { name: "Discard" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "The list wasn't discarded. Check your connection and try again.",
    );
  });

  it("ACC-4.7: a failed discard that is not a lost connection leaves out that sentence", async () => {
    const user = userEvent.setup();
    await open();
    server.use(http.post("/api/import/discard", () => refuse(400, "bad")));
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));
    const dialog = await screen.findByRole("alertdialog");

    await user.click(within(dialog).getByRole("button", { name: "Discard" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent(/^The lists weren't discarded\.$/);
  });

  it("ACC-4.7: a 409 on Discard goes to Lists with no toast", async () => {
    const user = userEvent.setup();
    const router = await open();
    let gone = false;
    server.use(
      http.post("/api/import/discard", () => {
        gone = true;
        return refuse(409, "nothing_to_import");
      }),
      http.get("/api/import", () =>
        gone
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(summary),
      ),
    );
    await screen.findByText("3 of 3 ticked");
    await user.click(screen.getByRole("button", { name: "Discard them" }));

    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Discard",
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(screen.queryByText(/discarded/)).not.toBeInTheDocument();
  });

  it("ACC-4.7: goes to Lists for a guest's session, which the page asks by itself", async () => {
    server.use(
      session(true),
      http.get("/api/import", () => refuse(404, "not_found")),
    );
    const router = await renderApp("/import");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it.each([
    ["204 [No Content]", () => new HttpResponse(null, { status: 204 })],
    ["404 [Not found]", () => refuse(404, "not_found")],
    ["500 [Internal server error]", () => refuse(500)],
  ])(
    "ACC-4.7: goes to Lists when the question answers %s",
    async (_name, answer) => {
      server.use(session(), http.get("/api/import", answer));
      const router = await renderApp("/import");

      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/");
      });
    },
  );
});
