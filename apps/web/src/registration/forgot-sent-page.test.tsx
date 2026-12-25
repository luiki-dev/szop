// What is tested: the Check your inbox page of a forgotten password, through
// the real routes with the API's answers replaced.
//
// Cases:
// - ForgotSentPage:
//   - ACC-3.3: opened by itself it goes to /forgot-password
//   - ACC-3.3: Send the link again sends to the same address and says so
//   - ACC-3.3: a 429 [Too many requests] or a 503 [Service unavailable] shows
//     its text (each status)
//   - another failure of Send the link again shows a toast
//   - Back to log in opens the login page

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const sent = {
  pathname: "/forgot-password/sent",
  state: { email: "ala@example.com" },
};
const again = () =>
  screen.findByRole("button", { name: "Send the link again" });

describe("ForgotSentPage", () => {
  it("ACC-3.3: opened by itself it goes to /forgot-password", async () => {
    const router = await renderApp("/forgot-password/sent");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/forgot-password");
    });
  });

  it("ACC-3.3: Send the link again sends to the same address and says so", async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/password/forgot", async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp(sent);
    await user.click(await again());

    expect(
      await screen.findByText(
        "If this address has an account, a new link is on its way.",
      ),
    ).toBeVisible();
    expect(bodies).toEqual([{ email: "ala@example.com" }]);
  });

  it.each([
    [429, "too_many_requests", "Try again in 5 minutes."],
    [
      503,
      "service_unavailable",
      "The link wasn't sent. Try again in a few minutes.",
    ],
  ])("ACC-3.3: a %i shows its text", async (status, code, shown) => {
    const user = userEvent.setup();
    server.use(
      http.post("/api/password/forgot", () =>
        HttpResponse.json(
          {
            error: { code, message: status === 429 ? shown : "Server text." },
          },
          { status },
        ),
      ),
    );
    await renderApp(sent);
    await user.click(await again());
    expect(await screen.findByRole("alert")).toHaveTextContent(shown);
  });

  it("another failure of Send the link again shows a toast", async () => {
    const user = userEvent.setup();
    server.use(http.post("/api/password/forgot", () => HttpResponse.error()));
    await renderApp(sent);
    await user.click(await again());
    expect(
      await screen.findAllByText(
        "The link wasn't sent. Check your connection and try again.",
      ),
    ).not.toHaveLength(0);
  });

  it("Back to log in opens the login page", async () => {
    const user = userEvent.setup();
    const router = await renderApp(sent);
    await user.click(
      await screen.findByRole("link", { name: "Back to log in" }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/login");
    });
  });
});
