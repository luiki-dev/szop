// What is tested: the menu's Server line and its dialog.
//
// Cases:
// - APP-1.11: ApiStatus:
//   - says "checking…" with a grey dot before the first answer, then "ok" with
//     a green one
//   - says "problem" with an amber dot when the database is down or when only
//     Redis is down
//   - says "down" with a red dot when the request fails, the status is not 200
//     or 503 [Service unavailable], or the body is not the expected one
//   - is a polite live region, so a change of state is announced
//   - opens a dialog with the API, the database, Redis, the version with the
//     commit's first 7 characters and the schema version; the commit is left
//     out when unknown, the schema version when the database is down
//   - OK and Esc close the dialog and return the focus to the line
//   - recovers when the API comes back
//   - says "down" and "can't be reached" when the device is offline

import type { Health } from "@szop/shared";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { healthyBody, server } from "../test/server.ts";
import { ApiStatus } from "./api-status.tsx";

// The real client, hook and schema; only the network is faked (ADR 0007,
// decision 10). A fresh QueryClient per test, so a cached answer cannot leak
// into the next test.
function renderStatus() {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <ApiStatus />
    </QueryClientProvider>,
  );
  return { queryClient };
}

// The decoration before the words: green when ok, amber for a problem, red
// when down, grey while checking.
const line = (words: string) =>
  screen.getByRole("button", { name: `Server: ${words}` });
const dot = (words: string) =>
  line(words).querySelector('span[aria-hidden="true"]');

const commit = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
const databaseDown = {
  status: "error",
  commit,
  version: "0.2.0",
  instance: "00000000",
  database: { status: "down" },
  redis: { status: "up" },
} satisfies Health;
const row = (name: string) =>
  within(screen.getByRole("alertdialog")).getByText(name).nextElementSibling;

describe("APP-1.11: ApiStatus", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("says checking… with a grey dot, then ok with a green one", async () => {
    renderStatus();

    expect(dot("checking…")).toHaveClass("bg-muted-foreground");
    expect(await screen.findByRole("button", { name: "Server: ok" })).toBe(
      line("ok"),
    );
    expect(dot("ok")).toHaveClass("bg-primary");
  });

  it("says problem with an amber dot when the database is down", async () => {
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json(databaseDown, { status: 503 }),
      ),
    );

    renderStatus();

    await screen.findByRole("button", { name: "Server: problem" });
    expect(dot("problem")).toHaveClass("bg-status-warning");
  });

  it("announces the state through a polite live region", async () => {
    renderStatus();

    const button = await screen.findByRole("button", { name: "Server: ok" });
    expect(button.parentElement).toHaveAttribute("aria-live", "polite");
  });

  it("says problem when only Redis is down", async () => {
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json(
          { ...healthyBody, status: "error", redis: { status: "down" } },
          { status: 503 },
        ),
      ),
    );

    renderStatus();

    await userEvent.click(
      await screen.findByRole("button", { name: "Server: problem" }),
    );

    expect(row("Redis")).toHaveTextContent("down");
    expect(row("Database")).toHaveTextContent("up");
  });

  it("says down with a red dot when the request fails", async () => {
    server.use(http.get("/api/health", () => HttpResponse.error()));

    renderStatus();

    await screen.findByRole("button", { name: "Server: down" });
    expect(dot("down")).toHaveClass("bg-destructive");
  });

  it.each([
    [
      "a status other than 200 or 503",
      () => HttpResponse.json(healthyBody, { status: 500 }),
    ],
    [
      "a body that does not match the schema",
      () => HttpResponse.json({ status: "ok", database: { status: "up" } }),
    ],
    [
      "a body that is not JSON",
      () => new HttpResponse("<html>Bad gateway</html>", { status: 200 }),
    ],
  ])("says down for %s", async (_name, respond) => {
    server.use(http.get("/api/health", respond));

    renderStatus();

    await screen.findByRole("button", { name: "Server: down" });
  });

  it("opens a dialog with every detail", async () => {
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json({ ...healthyBody, commit, version: "0.2.0" }),
      ),
    );
    renderStatus();

    await userEvent.click(
      await screen.findByRole("button", { name: "Server: ok" }),
    );

    expect(await screen.findByRole("alertdialog")).toHaveAccessibleName(
      "Server",
    );
    expect(row("API")).toHaveTextContent("ok");
    expect(row("Database")).toHaveTextContent("up");
    expect(row("Redis")).toHaveTextContent("up");
    expect(row("Version")).toHaveTextContent("0.2.0 · a1b2c3d");
    expect(row("Schema version")).toHaveTextContent(
      healthyBody.database.schemaVersion,
    );
  });

  it("leaves the commit out when unknown", async () => {
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json({ ...healthyBody, commit: "unknown" }),
      ),
    );
    renderStatus();

    await userEvent.click(
      await screen.findByRole("button", { name: "Server: ok" }),
    );

    expect(await screen.findByText("Version")).toBeInTheDocument();
    expect(row("Version")).toHaveTextContent(/^\d[^·]*$/);
  });

  it("leaves the schema version out when the database is down", async () => {
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json(databaseDown, { status: 503 }),
      ),
    );
    renderStatus();

    await userEvent.click(
      await screen.findByRole("button", { name: "Server: problem" }),
    );

    expect(row("Database")).toHaveTextContent("down");
    expect(row("API")).toHaveTextContent("reachable");
    expect(screen.queryByText("Schema version")).not.toBeInTheDocument();
  });

  it("says the API cannot be reached when it is down", async () => {
    server.use(http.get("/api/health", () => HttpResponse.error()));
    renderStatus();

    await userEvent.click(
      await screen.findByRole("button", { name: "Server: down" }),
    );

    expect(row("API")).toHaveTextContent("can't be reached");
    expect(screen.queryByText("Version")).not.toBeInTheDocument();
  });

  it.each([
    ["OK", () => userEvent.click(screen.getByRole("button", { name: "OK" }))],
    ["Esc", () => userEvent.keyboard("{Escape}")],
  ])(
    "%s closes the dialog and returns the focus to the line",
    async (_n, close) => {
      renderStatus();
      const trigger = await screen.findByRole("button", { name: "Server: ok" });
      await userEvent.click(trigger);
      await screen.findByRole("alertdialog");

      await close();

      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      expect(trigger).toHaveFocus();
    },
  );

  it("recovers when the API comes back", async () => {
    server.use(http.get("/api/health", () => HttpResponse.error()));
    const { queryClient } = renderStatus();
    await screen.findByRole("button", { name: "Server: down" });

    // Handlers added later win, so the next request gets the healthy answer;
    // refetching is what the tab regaining focus does.
    server.use(http.get("/api/health", () => HttpResponse.json(healthyBody)));
    await queryClient.refetchQueries({ queryKey: ["health"] });

    expect(
      await screen.findByRole("button", { name: "Server: ok" }),
    ).toBeInTheDocument();
  });

  it("says down when the device is offline, though the check is paused", async () => {
    onlineManager.setOnline(false);
    renderStatus();

    await userEvent.click(line("down"));

    expect(dot("down")).toHaveClass("bg-destructive");
    expect(row("API")).toHaveTextContent("can't be reached");
  });
});
