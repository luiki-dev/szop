// What is tested: the "Check your inbox" page.
//
// Cases:
// - SentPage:
//   - shows the saved address, the mailbox and the ways on
//   - goes to /register with no saved address
//   - Wrong address? Start again goes back to /register with the name filled in
//   - Send the link again sends at once, and a toast confirms
//   - LIM-4.8: a resend answered 429 [Too many requests] or 503 [Service
//     unavailable] shows its text in a box
//   - tells when the link could not be sent
//   - a network failure keeps today's toast text
//   - Send the link again is busy while the call runs, and enabled after it
//     (sent or refused)

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { saveRegisteredAddress } from "./registered-address.ts";

beforeEach(() => {
  localStorage.clear();
});

describe("SentPage", () => {
  it("shows the saved address, the mailbox and the ways on", async () => {
    saveRegisteredAddress("ania@example.com");
    await renderApp("/register/sent");

    expect(
      await screen.findByRole("heading", { name: "Check your inbox" }),
    ).toBeVisible();
    expect(await screen.findByText("ania@example.com")).toBeVisible();
    expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
    expect(
      screen.getByRole("link", { name: "Back to my lists" }),
    ).toHaveAttribute("href", "/");
  });

  it("goes to /register with no saved address", async () => {
    const router = await renderApp("/register/sent");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register");
    });
  });

  it("Wrong address? Start again goes back to /register with the name filled in", async () => {
    saveRegisteredAddress("ania@example.com");
    const user = userEvent.setup();
    const router = await renderApp({
      pathname: "/register/sent",
      state: { name: "Ania" },
    });

    await user.click(
      await screen.findByRole("link", { name: "Wrong address? Start again" }),
    );

    expect(router.state.location.pathname).toBe("/register");
    expect(await screen.findByLabelText("Your name")).toHaveValue("Ania");
  });

  it("Send the link again sends at once, and a toast confirms", async () => {
    saveRegisteredAddress("ania@example.com");
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/registration/resend", async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    await renderApp("/register/sent");

    await user.click(
      await screen.findByRole("button", { name: "Send the link again" }),
    );

    expect(
      await screen.findByText("Link sent to ania@example.com."),
    ).toBeVisible();
    expect(bodies).toEqual([{ email: "ania@example.com" }]);
  });

  it.each([
    [
      429,
      "too_many_requests",
      "Too many tries. Try again in 2 minutes.",
      "Too many tries. Try again in 2 minutes.",
    ],
    [
      503,
      "service_unavailable",
      "x",
      "The link wasn't sent. Try again in a few minutes.",
    ],
  ])(
    "LIM-4.8: a resend answered %i shows its text in a box",
    async (status, code, message, shown) => {
      saveRegisteredAddress("ania@example.com");
      server.use(
        http.post("/api/registration/resend", () =>
          HttpResponse.json({ error: { code, message } }, { status }),
        ),
      );
      const user = userEvent.setup();
      await renderApp("/register/sent");

      await user.click(
        await screen.findByRole("button", { name: "Send the link again" }),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(shown);
      expect(
        screen.getByRole("button", { name: "Send the link again" }),
      ).toBeEnabled();
    },
  );

  it("tells when the link could not be sent", async () => {
    saveRegisteredAddress("ania@example.com");
    server.use(
      http.post("/api/registration/resend", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Boom." } },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    await renderApp("/register/sent");

    await user.click(
      await screen.findByRole("button", { name: "Send the link again" }),
    );

    // An error toast is also read out in a role="alert" copy.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The link wasn't sent. Wait a minute and try again.",
    );
  });

  it("a network failure keeps today's toast text", async () => {
    saveRegisteredAddress("ania@example.com");
    server.use(
      http.post("/api/registration/resend", () => HttpResponse.error()),
    );
    const user = userEvent.setup();
    await renderApp("/register/sent");

    await user.click(
      await screen.findByRole("button", { name: "Send the link again" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The link wasn't sent. Wait a minute and try again.",
    );
  });

  it.each([
    ["sent", () => new HttpResponse(null, { status: 204 })],
    ["refused", () => new HttpResponse(null, { status: 429 })],
  ])(
    "Send the link again is busy while the call runs, and enabled after it (%s)",
    async (_, answer) => {
      saveRegisteredAddress("ania@example.com");
      let release = () => {};
      let calls = 0;
      server.use(
        http.post("/api/registration/resend", async () => {
          calls++;
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          return answer();
        }),
      );
      const user = userEvent.setup();
      await renderApp("/register/sent");
      const again = await screen.findByRole("button", {
        name: "Send the link again",
      });
      expect(again).toBeEnabled();

      await user.click(again);
      expect(again).toHaveAttribute("aria-busy", "true");
      await user.click(again);
      expect(calls).toBe(1);

      release();
      await waitFor(() => {
        expect(again).not.toHaveAttribute("aria-busy");
      });
    },
  );
});
