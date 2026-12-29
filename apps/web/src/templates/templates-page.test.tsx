// What is tested: the Templates page at /templates and its New template
// dialog, through the real routes with MSW answering.
//
// Cases:
// - TPL-1.3: rows sorted by name, with the item count and the categories
//   order; a "New list" link per row opens New list with the template picked
// - TPL-1.3: Select and Delete ask first, say lists stay as they are, and send
//   the chosen templates; Cancel sends nothing
// - TPL-1.3: the empty page says there are no templates
// - TPL-1.1: New template asks for a name, creates the template and opens its
//   editor; a taken name shows under the field
// - the New template button: in the header's row on a desktop (with rows,
//   while selecting and after a failed load), in the bottom bar on a phone;
//   once each
// - the New template window stays open with its text when a failed list loads
//   after all, on a desktop and on a phone

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Template } from "@szop/shared";
import { desktopQuery } from "../shell/use-media-query.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const orderId = "0198c000-0000-7000-8000-0000000000a1";
const make = (n: number, name: string, extra: Partial<Template> = {}) => ({
  id: `0198c000-0000-7000-8000-00000000000${String(n)}`,
  name,
  sortByCategory: true,
  categoryOrderId: null,
  currency: "EUR" as const,
  itemCount: 3,
  createdAt: "2026-12-18T12:00:00.000Z",
  ...extra,
});
const weekly = make(1, "Weekly", { itemCount: 18, categoryOrderId: orderId });
const party = make(2, "Party", { itemCount: 1 });
const monthly = make(3, "monthly stock-up", { itemCount: 42 });

function serve(templates: Template[]) {
  const posts: { path: string; body: unknown }[] = [];
  server.use(
    http.get("/api/templates", () => HttpResponse.json({ templates })),
    http.get("/api/catalog/orders", () =>
      HttpResponse.json({
        orders: [
          { id: orderId, name: "Biedronka", listCount: 0, templateCount: 1 },
        ],
      }),
    ),
    http.post("/api/templates/delete", async ({ request }) => {
      posts.push({ path: "delete", body: await request.json() });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return posts;
}

describe("the Templates page", () => {
  it("TPL-1.3: sorts by name and shows the count and the order", async () => {
    serve([weekly, monthly, party]);
    await renderApp("/templates");
    await screen.findByText(/order: Biedronka/);

    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("monthly stock-up"),
      expect.stringContaining("Party"),
      expect.stringContaining("Weekly"),
    ]);
    expect(rows[0]).toHaveTextContent("42 items");
    expect(rows[1]).toHaveTextContent("1 item");
    expect(rows[1]).not.toHaveTextContent("order:");
    expect(rows[2]).toHaveTextContent("18 items · order: Biedronka");
  });

  it("TPL-1.3: a row's New list opens New list with the template picked", async () => {
    const user = userEvent.setup();
    serve([weekly]);
    const router = await renderApp("/templates");

    await user.click(
      screen.getByRole("link", { name: "New list from Weekly" }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/lists/new");
    });
    expect(router.state.location.search).toBe(`?template=${weekly.id}`);
  });

  it("TPL-1.3: a tap on the row opens the editor", async () => {
    const user = userEvent.setup();
    serve([weekly]);
    server.use(
      http.get(`/api/templates/${weekly.id}`, () =>
        HttpResponse.json({ ...weekly, items: [], categoryOrder: null }),
      ),
    );
    const router = await renderApp("/templates");

    await user.click(screen.getByRole("link", { name: /^Weekly/ }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/templates/${weekly.id}`);
    });
    await screen.findByRole("textbox", { name: "Template name" });
  });

  it("TPL-1.3: Delete asks first, then sends the chosen templates", async () => {
    const user = userEvent.setup();
    const posts = serve([weekly, party]);
    await renderApp("/templates");

    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Delete 2 templates?")).toBeInTheDocument();
    expect(
      screen.getByText("Lists made from them stay as they are."),
    ).toBeInTheDocument();
    expect(posts).toEqual([]);

    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete",
      }),
    );

    await waitFor(() => {
      expect(posts).toEqual([
        { path: "delete", body: { ids: [party.id, weekly.id] } },
      ]);
    });
  });

  it("TPL-1.3: Cancel in the question sends nothing", async () => {
    const user = userEvent.setup();
    const posts = serve([weekly]);
    await renderApp("/templates");

    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(posts).toEqual([]);
  });

  it("TPL-1.3: the empty page says there are no templates", async () => {
    serve([]);
    await renderApp("/templates");

    expect(await screen.findByText("No templates yet")).toBeInTheDocument();
    expect(
      screen.getByText("Make one here, or with Save as template on a list."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "New template" }),
    ).toBeInTheDocument();
  });
});

describe("New template", () => {
  function serveCreate(status = 201) {
    const posts: { id: string; name: string }[] = [];
    server.use(
      http.post("/api/templates", async ({ request }) => {
        const body = (await request.json()) as (typeof posts)[number];
        posts.push(body);
        if (status !== 201)
          return HttpResponse.json(
            {
              error: "name_taken",
              message: "A template with this name already exists.",
            },
            { status },
          );
        return HttpResponse.json(
          { ...make(9, body.name), id: body.id, itemCount: 0 },
          { status: 201 },
        );
      }),
      http.get(/\/api\/templates\/[^/]+$/, ({ request }) => {
        const id = new URL(request.url).pathname.split("/").pop();
        return HttpResponse.json({
          ...make(9, "Brunch"),
          id,
          itemCount: 0,
          items: [],
          categoryOrder: null,
        });
      }),
    );
    return posts;
  }

  it("TPL-1.1: asks for a name, creates the template and opens its editor", async () => {
    const user = userEvent.setup();
    serve([]);
    const posts = serveCreate();
    const router = await renderApp("/templates");

    await user.click(screen.getByRole("button", { name: "New template" }));
    await user.type(
      await screen.findByRole("textbox", { name: "Template name" }),
      "Brunch",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/templates/${posts[0]?.id ?? "?"}`,
      );
    });
    expect(posts[0]?.name).toBe("Brunch");
    // The editor opens at once: no "saved" toast.
    expect(screen.queryByText(/saved/)).not.toBeInTheDocument();
  });

  it("TPL-1.5: a taken name shows under the field", async () => {
    const user = userEvent.setup();
    serve([weekly]);
    serveCreate(409);
    const router = await renderApp("/templates");

    await user.click(screen.getByRole("button", { name: "New template" }));
    await user.type(
      await screen.findByRole("textbox", { name: "Template name" }),
      "weekly",
    );
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(
      await screen.findByText("A template with this name already exists."),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/templates");
  });
});

describe("the New template button's place", () => {
  // The title and what stands beside it.
  const headerRow = () =>
    screen.getByRole("heading", { level: 1 }).parentElement as HTMLElement;
  const buttons = () => screen.getAllByRole("button", { name: "New template" });

  it("TPL-1.1: on a desktop it stands in the header's row, once", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    const user = userEvent.setup();
    serve([weekly]);
    await renderApp("/templates");

    expect(buttons()).toHaveLength(1);
    expect(headerRow()).toContainElement(buttons()[0] ?? null);

    await user.click(screen.getByRole("button", { name: "Select" }));
    await screen.findByRole("button", { name: "Stop selecting" });
    expect(buttons()).toHaveLength(1);
    expect(headerRow()).toContainElement(buttons()[0] ?? null);
  });

  it("TPL-1.1: on a desktop it stays in the header's row after a failed load", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    server.use(
      http.get("/api/templates", () =>
        HttpResponse.json({ error: "x", message: "Broken." }, { status: 500 }),
      ),
    );
    await renderApp("/templates");

    await screen.findByText("The templates could not be loaded.");
    expect(buttons()).toHaveLength(1);
    expect(headerRow()).toContainElement(buttons()[0] ?? null);
  });

  it("TPL-1.1: on a phone it stands in the bottom bar, once", async () => {
    serve([weekly]);
    await renderApp("/templates");

    expect(buttons()).toHaveLength(1);
    expect(headerRow()).not.toContainElement(buttons()[0] ?? null);
  });

  it.each([
    { on: "a desktop", desktop: true },
    { on: "a phone", desktop: false },
  ])(
    "TPL-1.1: on $on its window keeps the typed name when a failed list loads after all",
    async ({ desktop }) => {
      stubMatchMedia({ [desktopQuery]: desktop });
      const user = userEvent.setup();
      server.use(
        http.get("/api/templates", () =>
          HttpResponse.json(
            { error: "x", message: "Broken." },
            { status: 500 },
          ),
        ),
      );
      await renderApp("/templates");
      await screen.findByText("The templates could not be loaded.");
      await user.click(screen.getByRole("button", { name: "New template" }));
      await user.type(
        await screen.findByRole("textbox", { name: "Template name" }),
        "Abc",
      );

      serve([weekly]);
      act(() => {
        onlineManager.setOnline(false);
      });
      act(() => {
        onlineManager.setOnline(true);
      });

      await screen.findByText("Weekly");
      expect(
        screen.getByRole("textbox", { name: "Template name" }),
      ).toHaveValue("Abc");
    },
  );
});
