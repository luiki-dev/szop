// What is tested: the "from: …" line of a list made from a template.
//
// Cases:
// - TPL-3.4: an active list's header shows "from: <template>" and its row on
//   the lists page does too, also when the template was deleted since (the
//   name is kept as text)

import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { listWith, listId } from "../test/items.ts";
import { threeLists } from "../test/lists.ts";
import { server } from "../test/server.ts";

describe("from: …", () => {
  // The template is gone (the Templates page lists none) and the name stays.
  const serve = () => {
    const [party] = threeLists;
    server.use(
      http.get("/api/templates", () => HttpResponse.json({ templates: [] })),
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: [{ ...party, name: "Party", templateName: "Weekly" }],
        }),
      ),
      http.get(`/api/lists/${listId}`, () =>
        HttpResponse.json({
          ...listWith(),
          name: "Party",
          templateName: "Weekly",
        }),
      ),
    );
  };

  it("TPL-3.4: shows on the list's row after the template is deleted", async () => {
    serve();
    await renderApp("/");
    expect(
      await screen.findByRole("link", { name: /Party/ }),
    ).toHaveTextContent("from: Weekly");
  });

  it("TPL-3.4: shows on the list's header after the template is deleted", async () => {
    serve();
    await renderApp(`/lists/${listId}`);
    expect(await screen.findByText("from: Weekly")).toBeInTheDocument();
  });
});
