// What is tested: the Add unit and Edit unit form, drawn alone over a catalog
// already in the cache, with the units API's answers replaced.
//
// Cases:
// - UnitForm:
//   - UNT-1.2: Add unit opens with the focus in Name and Step at 1, and sends
//     the name trimmed with the step in thousandths
//   - UNT-1.5: a step is read with a point or a comma
//   - UNT-1.5: a step of 0, below 0, not a number or empty is refused under
//     Step before sending, on leaving the field and on Save
//   - UNT-1.5: a step above the largest quantity is refused naming the maximum
//   - UNT-1.5: leaving Step as it opened shows no error, a cleared Step does
//     once changed
//   - UNT-1.7: a name another unit has is refused under Name before sending,
//     in any letter case, naming the stored one
//   - UNT-1.7: a unit may change the letter case of its own name
//   - UNT-1.7: the server's name_taken shows under Name
//   - LIM-1.6: the quota's message stands in a box above Save
//   - UNT-1.2: Edit unit sends only what changed
//   - UNT-1.2: Edit unit with no change closes without a request
//   - an empty name is refused before sending
//   - LIM-2.2: Name takes no character past 100
//   - shows the connection message offline and keeps what was typed
//   - UNT-1.6: Delete unit is beside Save only when editing, asks the page
//     for the delete, and is off offline
//   - OP-177: while an error blocks Save it is aria-disabled, and a click
//     moves the focus to the field with the error

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatalogUnit } from "@szop/shared";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { UnitForm } from "./unit-form.tsx";

const kg = smallCatalog.units.find((u) => u.name === "kg") as CatalogUnit;

function setup(props: Partial<Parameters<typeof UnitForm>[0]> = {}) {
  const client = new QueryClient();
  client.setQueryData(["catalog"], smallCatalog);
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  const onDelete = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <main tabIndex={-1}>
        <UnitForm
          onSaved={onSaved}
          onOpenChange={onOpenChange}
          onDelete={onDelete}
          {...props}
        />
      </main>
    </QueryClientProvider>,
  );
  return { onSaved, onOpenChange, onDelete };
}

const nameInput = () => screen.getByLabelText(/^Name/);
const stepInput = () => screen.getByLabelText(/^Step/);
const save = () => screen.getByRole("button", { name: "Save" });

function serve() {
  const sent: { method: string; body: Record<string, unknown> }[] = [];
  server.use(
    http.post("/api/catalog/units", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({ method: "POST", body });
      return HttpResponse.json(body, { status: 201 });
    }),
    http.patch("/api/catalog/units/:id", async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push({ method: "PATCH", body });
      return HttpResponse.json({ ...kg, ...body, id: params["id"] });
    }),
  );
  return sent;
}

const refuse = (code: string, message: string) =>
  http.post("/api/catalog/units", () =>
    HttpResponse.json({ error: { code, message } }, { status: 409 }),
  );

describe("UnitForm", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("UNT-1.2: Add unit opens with the focus in Name and Step at 1, and sends the name trimmed with the step in thousandths", async () => {
    const sent = serve();
    const { onSaved, onOpenChange } = setup();
    await waitFor(() => {
      expect(nameInput()).toHaveFocus();
    });
    expect(stepInput()).toHaveValue("1");
    expect(stepInput()).toHaveAttribute("inputmode", "decimal");
    await userEvent.type(nameInput(), "  box ");
    await userEvent.click(save());
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toMatchObject({ name: "box", step: 1000 });
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ name: "box" }),
    );
  });

  it("UNT-1.5: a step is read with a point or a comma", async () => {
    const sent = serve();
    setup();
    await userEvent.type(nameInput(), "box");
    await userEvent.clear(stepInput());
    await userEvent.type(stepInput(), "0,25");
    await userEvent.click(save());
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.body["step"]).toBe(250);
  });

  it.each(["0", "abc", "", "-1", "0.0001"])(
    "UNT-1.5: a step of %j is refused under Step before sending, on leaving the field and on Save",
    async (text) => {
      const sent = serve();
      setup();
      await userEvent.type(nameInput(), "box");
      await userEvent.clear(stepInput());
      if (text) await userEvent.type(stepInput(), text);
      await userEvent.tab();
      expect(
        await screen.findByText("Enter a step above 0, such as 0.5."),
      ).toBeInTheDocument();
      await userEvent.click(save());
      expect(
        screen.getByText("Enter a step above 0, such as 0.5."),
      ).toBeInTheDocument();
      expect(sent).toHaveLength(0);
    },
  );

  it("UNT-1.5: a step above the largest quantity is refused naming the maximum", async () => {
    const sent = serve();
    setup();
    await userEvent.type(nameInput(), "box");
    await userEvent.clear(stepInput());
    await userEvent.type(stepInput(), "10000");
    await userEvent.tab();
    expect(
      await screen.findByText("Enter a step of at most 9999."),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it("UNT-1.5: leaving Step as it opened shows no error, a cleared Step does once changed", async () => {
    setup({ unit: kg });
    await userEvent.click(stepInput());
    await userEvent.tab();
    expect(
      screen.queryByText("Enter a step above 0, such as 0.5."),
    ).not.toBeInTheDocument();
    await userEvent.clear(stepInput());
    await userEvent.tab();
    expect(
      await screen.findByText("Enter a step above 0, such as 0.5."),
    ).toBeInTheDocument();
  });

  it("UNT-1.7: a name another unit has is refused under Name before sending, in any letter case, naming the stored one", async () => {
    const sent = serve();
    setup();
    await userEvent.type(nameInput(), "KG");
    await userEvent.click(save());
    expect(
      await screen.findByText("A unit named kg already exists."),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it("UNT-1.7: a unit may change the letter case of its own name", async () => {
    const sent = serve();
    setup({ unit: kg });
    await userEvent.clear(nameInput());
    await userEvent.type(nameInput(), "KG");
    await userEvent.click(save());
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.body).toEqual({ name: "KG" });
  });

  it("UNT-1.7: the server's name_taken shows under Name", async () => {
    server.use(refuse("name_taken", "A unit named box already exists."));
    const { onOpenChange } = setup();
    await userEvent.type(nameInput(), "box");
    await userEvent.click(save());
    expect(
      await screen.findByText("A unit named box already exists."),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(nameInput()).toHaveAccessibleDescription(
      "A unit named box already exists.",
    );
  });

  it("LIM-1.6: the quota's message stands in a box above Save", async () => {
    const message =
      "You have 50 units, the most a workspace can hold. Delete one to add another.";
    server.use(refuse("quota_exceeded", message));
    setup();
    await userEvent.type(nameInput(), "box");
    await userEvent.click(save());
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(nameInput()).toHaveValue("box");
  });

  it("UNT-1.2: Edit unit sends only what changed", async () => {
    const sent = serve();
    setup({ unit: kg });
    expect(nameInput()).toHaveValue("kg");
    expect(stepInput()).toHaveValue("0.5");
    await userEvent.clear(stepInput());
    await userEvent.type(stepInput(), "0.25");
    await userEvent.click(save());
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toEqual({ method: "PATCH", body: { step: 250 } });
  });

  it("UNT-1.2: Edit unit with no change closes without a request", async () => {
    const sent = serve();
    const { onOpenChange } = setup({ unit: kg });
    await userEvent.click(save());
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(sent).toHaveLength(0);
  });

  it("an empty name is refused before sending", async () => {
    const sent = serve();
    setup();
    await userEvent.click(save());
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it("LIM-2.2: Name takes no character past 100", async () => {
    setup();
    await userEvent.type(nameInput(), "a".repeat(101));
    expect(nameInput()).toHaveValue("a".repeat(100));
  });

  it("shows the connection message offline and keeps what was typed", async () => {
    server.use(http.post("/api/catalog/units", () => HttpResponse.error()));
    const { onOpenChange } = setup();
    await userEvent.type(nameInput(), "box");
    await userEvent.click(save());
    expect(
      await screen.findByText(
        "Not saved. Check your connection and try again.",
      ),
    ).toBeInTheDocument();
    expect(nameInput()).toHaveValue("box");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("UNT-1.6: Delete unit is beside Save only when editing, asks the page for the delete, and is off offline", async () => {
    const { onDelete } = setup({ unit: kg });
    await userEvent.click(screen.getByRole("button", { name: "Delete unit" }));
    expect(onDelete).toHaveBeenCalledOnce();
    onlineManager.setOnline(false);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Delete unit" }),
      ).toBeDisabled();
    });
  });

  it("UNT-1.6: Add unit has no Delete unit", () => {
    setup();
    expect(
      screen.queryByRole("button", { name: "Delete unit" }),
    ).not.toBeInTheDocument();
  });

  it("OP-177: while an error blocks Save it is aria-disabled, and a click moves the focus to the field with the error", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Enter a name.");
    const blocked = screen.getByRole("button", { name: "Save" });
    expect(blocked).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(blocked);
    expect(screen.getByLabelText(/^Name/)).toHaveFocus();
  });
});
