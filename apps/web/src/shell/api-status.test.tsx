// What is tested: the menu's lines about the API, the database and the version.
//
// Cases:
// - APP-1.4: ApiStatus:
//   - shows the schema version once the API and the database answer
//   - says the database is down when the API reports it
//   - says the database is up when only Redis is down
//   - shows the version, with the commit's first 7 characters when it is known,
//     with the database up or down
//   - says it cannot reach the API when the request fails
//   - says it cannot reach the API for another status than 200 or 503 [Service
//     unavailable], a body that does not match the schema, or one that is not
//     JSON
//   - recovers when the API comes back

import type { Health } from "@szop/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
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

// The decoration before a line's words: green when up, red when down.
const dot = (words: string) => screen.getByText(words).firstElementChild;

describe("APP-1.4: ApiStatus", () => {
  it("shows the schema version once the API and the database answer", async () => {
    renderStatus();

    expect(screen.getByRole("status")).toHaveTextContent("Checking the API…");
    expect(await screen.findByText("API: ok")).toBeInTheDocument();
    expect(screen.getByText("Database: up")).toBeInTheDocument();
    expect(dot("API: ok")).toHaveClass("bg-primary");
    expect(dot("Database: up")).toHaveClass("bg-primary");
    expect(
      screen.getByText(`Schema version: ${healthyBody.database.schemaVersion}`),
    ).toBeInTheDocument();
  });

  it("says the database is down when the API reports it", async () => {
    const databaseDown = {
      status: "error",
      commit: "unknown",
      version: "0.2.0",
      instance: "00000000",
      database: { status: "down" },
      redis: { status: "up" },
    } satisfies Health;
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json(databaseDown, { status: 503 }),
      ),
    );

    renderStatus();

    expect(await screen.findByText("API: reachable")).toBeInTheDocument();
    expect(screen.getByText("Database: down")).toBeInTheDocument();
    expect(dot("API: reachable")).toHaveClass("bg-primary");
    expect(dot("Database: down")).toHaveClass("bg-destructive");
  });

  it("says the database is up when only Redis is down", async () => {
    server.use(
      http.get("/api/health", () =>
        HttpResponse.json(
          { ...healthyBody, status: "error", redis: { status: "down" } },
          { status: 503 },
        ),
      ),
    );

    renderStatus();

    expect(await screen.findByText("API: reachable")).toBeInTheDocument();
    expect(dot("Database: up")).toHaveClass("bg-primary");
    expect(screen.queryByText("Database: down")).not.toBeInTheDocument();
    expect(
      screen.getByText(`Schema version: ${healthyBody.database.schemaVersion}`),
    ).toBeInTheDocument();
  });

  const commit = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678";
  const downBody = {
    status: "error",
    commit,
    version: "0.2.0",
    instance: "00000000",
    database: { status: "down" },
    redis: { status: "up" },
  } satisfies Health;

  it.each([
    [
      "up",
      "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
      "Version 0.2.0 · a1b2c3d",
    ],
    ["up", "unknown", "Version 0.2.0"],
    [
      "down",
      "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678",
      "Version 0.2.0 · a1b2c3d",
    ],
    ["down", "unknown", "Version 0.2.0"],
  ])(
    "with the database %s and commit %s, shows %s",
    async (database, c, text) => {
      server.use(
        http.get("/api/health", () =>
          database === "up"
            ? HttpResponse.json({ ...healthyBody, commit: c, version: "0.2.0" })
            : HttpResponse.json({ ...downBody, commit: c }, { status: 503 }),
        ),
      );

      renderStatus();

      const line = await screen.findByText(text);
      expect(line).toHaveClass(
        "text-xs",
        "text-muted-foreground",
        "tabular-nums",
      );
    },
  );

  it("says it cannot reach the API when the request fails", async () => {
    server.use(http.get("/api/health", () => HttpResponse.error()));

    renderStatus();

    expect(await screen.findByText("Can't reach the API")).toBeInTheDocument();
    expect(dot("Can't reach the API")).toHaveClass("bg-destructive");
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
  ])("says it cannot reach the API for %s", async (_name, respond) => {
    server.use(http.get("/api/health", respond));

    renderStatus();

    expect(await screen.findByText("Can't reach the API")).toBeInTheDocument();
  });

  it("recovers when the API comes back", async () => {
    server.use(http.get("/api/health", () => HttpResponse.error()));
    const { queryClient } = renderStatus();
    expect(await screen.findByText("Can't reach the API")).toBeInTheDocument();

    // Handlers added later win, so the next request gets the healthy answer;
    // refetching is what the tab regaining focus does.
    server.use(http.get("/api/health", () => HttpResponse.json(healthyBody)));
    await queryClient.refetchQueries({ queryKey: ["health"] });

    expect(await screen.findByText("API: ok")).toBeInTheDocument();
  });
});
