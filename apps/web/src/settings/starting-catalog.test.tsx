// What is tested: the starting catalog's language in the "Language" card of
// the settings page.
//
// Cases:
// - LNG-4.2: says which language and how many names would change, and asks
//   anew after a change of the app's language; nothing when none would change,
//   or when the question fails
// - LNG-4.3, LNG-4.6: the button changes the names, then says how many, goes
//   away, and leaves the focus in the page; the names are asked for anew
// - LNG-4.6: one name is "1 starting name"
// - a second press while it runs sends nothing
// - a failure says so and leaves the setting
// - LNG-4.7: off while there is no connection

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import type { StartingLanguage } from "@szop/shared";
import { switchLanguage } from "../i18n/language.ts";
import { smallCatalog } from "../test/catalog.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const url = "/api/catalog/starting-language";

afterEach(async () => {
  onlineManager.setOnline(true);
  await switchLanguage("en");
});

// The answer per language asked about, and what was sent.
function serve(
  answers: Partial<Record<string, StartingLanguage>>,
  change = () => Promise.resolve<Response>(HttpResponse.json({ changed: 214 })),
) {
  const api = { sent: [] as unknown[], catalogs: 0 };
  server.use(
    http.get(url, ({ request }) => {
      const language = new URL(request.url).searchParams.get("language") ?? "";
      const answer = answers[language];
      return answer
        ? HttpResponse.json(answer)
        : new HttpResponse(null, { status: 204 });
    }),
    http.post(url, async ({ request }) => {
      api.sent.push(await request.json());
      return change();
    }),
    http.get("/api/catalog", () => {
      api.catalogs += 1;
      return HttpResponse.json(smallCatalog);
    }),
  );
  return api;
}

const button = () => screen.findByRole("button", { name: "Change to English" });
const noButton = () => {
  expect(
    screen.queryByRole("button", { name: /^Change to/ }),
  ).not.toBeInTheDocument();
};

describe("the starting catalog in Settings", () => {
  it("LNG-4.2: says which language the starting names are in and how many would change", async () => {
    serve({ en: { from: "pl", count: 214 } });
    await renderApp("/settings");
    expect(
      await screen.findByRole("group", { name: "Starting catalog: Polish" }),
    ).toHaveTextContent(
      "Changes 214 starting names, also on lists and in templates. Names you renamed or added stay as they are.",
    );
    expect(await button()).toBeEnabled();
  });

  it("LNG-4.2: asks anew after a change of the app's language", async () => {
    serve({ uk: { from: "en", count: 1 } });
    await renderApp("/settings");
    await screen.findByRole("combobox", { name: "Currency" });
    noButton();
    await act(() => switchLanguage("uk"));
    expect(
      await screen.findByRole("button", { name: /українськ/ }),
    ).toBeEnabled();
  });

  it("LNG-4.2: nothing shows when the question fails", async () => {
    let asked = 0;
    server.use(
      http.get(url, () => {
        asked += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await renderApp("/settings");
    await screen.findByRole("combobox", { name: "Currency" });
    await waitFor(() => {
      expect(asked).toBeGreaterThan(0);
    });
    noButton();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("LNG-4.3, LNG-4.6: the button changes the names, says how many and goes away; the names are asked for anew", async () => {
    const arrived = Promise.withResolvers<Response>();
    const api = serve(
      { en: { from: "uk", count: 214 } },
      () => arrived.promise,
    );
    await renderApp("/settings");
    await screen.findByRole("combobox", { name: "Currency" });
    const before = api.catalogs;

    await userEvent.click(await button());
    expect(await button()).toHaveAttribute("aria-busy", "true");
    // A second press while it runs.
    await userEvent.click(await button());
    arrived.resolve(HttpResponse.json({ changed: 214 }));

    expect(
      await screen.findAllByText("Changed 214 starting names"),
    ).not.toHaveLength(0);
    noButton();
    expect(document.activeElement).toBe(screen.getByRole("main"));
    expect(api.sent).toEqual([{ language: "en" }]);
    await waitFor(() => {
      expect(api.catalogs).toBe(before + 1);
    });
  });

  it("LNG-4.6: one changed name", async () => {
    serve({ en: { from: "pl", count: 1 } }, () =>
      Promise.resolve(HttpResponse.json({ changed: 1 })),
    );
    await renderApp("/settings");
    await userEvent.click(await button());
    expect(
      await screen.findAllByText("Changed 1 starting name"),
    ).not.toHaveLength(0);
  });

  it("a failure says so and leaves the setting", async () => {
    serve({ en: { from: "pl", count: 2 } }, () =>
      Promise.resolve(new HttpResponse(null, { status: 500 })),
    );
    await renderApp("/settings");
    await userEvent.click(await button());
    expect(
      await screen.findAllByText(/The starting catalog wasn't changed\./),
    ).not.toHaveLength(0);
    expect(await button()).toBeEnabled();
  });

  it("LNG-4.7: off while there is no connection", async () => {
    serve({ en: { from: "pl", count: 2 } });
    await renderApp("/settings");
    expect(await button()).toBeEnabled();
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(await button()).toBeDisabled();
  });
});
