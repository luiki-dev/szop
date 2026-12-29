// What is tested: Duplicate and Save as template in a list's ⋮ menu, through
// the real routes with the API's answers replaced.
//
// Cases:
// - LST-4.1: Duplicate opens New list with the list as the source, from an
//   active and from an archived list
// - LST-6.1: Save as template fills in the list's name, wholly selected, and
//   sends the copy
// - TPL-1.5: a taken name shows under the field, and the dialog stays open
// - TPL-1.5: the toast "Template «…» saved" has Open, which goes to the
//   template
// - LIM-1.8: a template the quota refuses shows the server's text in the red
//   box
// - Save is disabled offline

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const id = "0198a000-0000-7000-8000-0000000000aa";
const list = (archivedAt: string | null) => ({
  id,
  name: "Weekly shop 18 Dec",
  sortByCategory: true,
  createdAt: "2026-12-18T12:00:00.000Z",
  archivedAt,
  templateName: null,
  categoryOrderId: null,
  currency: "EUR",
  itemCount: 14,
  checkedCount: 0,
  role: "owner",
  members: [],
  openLinks: false,
  items: [],
  categoryOrder: null,
  people: [],
  catalog: null,
  note: null,
});

function serve(archivedAt: string | null = null) {
  const posts: { id: string; name: string; sourceListId?: string }[] = [];
  server.use(
    http.get(`/api/lists/${id}`, () => HttpResponse.json(list(archivedAt))),
    http.post("/api/templates", async ({ request }) => {
      const body = (await request.json()) as (typeof posts)[number];
      posts.push(body);
      return HttpResponse.json(
        {
          id: body.id,
          name: body.name,
          sortByCategory: true,
          categoryOrderId: null,
          currency: "EUR",
          itemCount: 14,
          createdAt: "2026-12-21T12:00:00.000Z",
        },
        { status: 201 },
      );
    }),
  );
  return posts;
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "List actions" }));
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await openMenu(user);
  await user.click(
    await screen.findByRole("menuitem", { name: "Save as template" }),
  );
  return screen.findByRole("textbox", { name: "Template name" });
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("Duplicate", () => {
  it.each([
    ["an active list", null],
    ["an archived list", "2026-12-19T10:00:00.000Z"],
  ])(
    "LST-4.1: from %s it opens New list with the list as source",
    async (_, archivedAt) => {
      const user = userEvent.setup();
      serve(archivedAt);
      const router = await renderApp(`/lists/${id}`);

      await openMenu(user);
      await user.click(
        await screen.findByRole("menuitem", { name: "Duplicate" }),
      );

      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/lists/new");
      });
      expect(router.state.location.search).toBe(`?from=${id}`);
    },
  );
});

describe("Save as template", () => {
  it("LST-6.1: fills in the list's name, wholly selected, and sends the copy", async () => {
    const user = userEvent.setup();
    const posts = serve();
    await renderApp(`/lists/${id}`);

    const name = await openDialog(user);

    await waitFor(() => {
      expect(name).toHaveFocus();
    });
    expect(name).toHaveValue("Weekly shop 18 Dec");
    expect(name).toHaveProperty("selectionStart", 0);
    expect(name).toHaveProperty("selectionEnd", 18);
    expect(
      screen.getByText(
        "14 items, without their checked state, and the list's categories order.",
      ),
    ).toBeInTheDocument();

    await user.keyboard("Weekly{Enter}");

    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]).toMatchObject({ name: "Weekly", sourceListId: id });
    await waitFor(() => {
      expect(
        screen.queryByRole("textbox", { name: "Template name" }),
      ).not.toBeInTheDocument();
    });
  });

  it("TPL-1.5: the toast has Open, which goes to the template", async () => {
    const user = userEvent.setup();
    const posts = serve();
    server.use(
      http.get("/api/templates/:id", ({ params }) =>
        HttpResponse.json({
          id: String(params.id),
          name: "Weekly",
          sortByCategory: true,
          categoryOrderId: null,
          currency: "EUR",
          itemCount: 0,
          createdAt: "2026-12-18T12:00:00.000Z",
          items: [],
          categoryOrder: null,
        }),
      ),
    );
    const router = await renderApp(`/lists/${id}`);
    await openDialog(user);

    await user.keyboard("Weekly{Enter}");

    expect(await screen.findByText("Template «Weekly» saved")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(
        `/templates/${posts[0]?.id ?? ""}`,
      );
    });
    // The editor's own request ends inside the test.
    await screen.findByRole("textbox", { name: "Template name" });
  });

  it("TPL-1.5: a taken name shows under the field and the dialog stays", async () => {
    const user = userEvent.setup();
    serve();
    server.use(
      http.post("/api/templates", () =>
        HttpResponse.json(
          {
            error: {
              code: "name_taken",
              message: "A template with this name already exists.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    await renderApp(`/lists/${id}`);
    const name = await openDialog(user);

    await user.keyboard("Weekly{Enter}");

    const error = await screen.findByText(
      "A template with this name already exists.",
    );
    expect(name).toHaveAccessibleDescription(
      "A template with this name already exists.",
    );
    expect(error).toBeVisible();
    expect(name).toHaveValue("Weekly");
  });

  it("LIM-1.8: a refusal by the quota shows in the red box", async () => {
    const user = userEvent.setup();
    serve();
    const text = "You've reached the limit of 100 templates.";
    server.use(
      http.post("/api/templates", () =>
        HttpResponse.json(
          { error: { code: "quota_exceeded", message: text } },
          { status: 409 },
        ),
      ),
    );
    await renderApp(`/lists/${id}`);
    await openDialog(user);

    await user.keyboard("{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("Save is disabled offline", async () => {
    const user = userEvent.setup();
    serve();
    await renderApp(`/lists/${id}`);
    await openDialog(user);

    act(() => {
      onlineManager.setOnline(false);
    });

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});
