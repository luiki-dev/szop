// What is tested: the Forgot password page, reached from the login, through the
// real routes with the API's answers replaced.
//
// Cases:
// - ForgotPasswordPage:
//   - ACC-3.3: the login's typed email is filled in, and Send the link goes to
//     Check your inbox with it
//   - ACC-3.3: opened by itself the field is empty, and a bad address makes no
//     call
//   - ACC-3.3: a 429 [Too many requests], a 503 [Service unavailable] or
//     another failure keeps the form and says so (each status)
//   - OP-166: a cleared field loses its error, and leaving it empty shows none
//   - someone logged in can open it
//   - Cancel leaves the journey, its new pages not counted as a way back

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

function captureForgot(status = 204, code?: string, message = "") {
  const bodies: unknown[] = [];
  server.use(
    http.post("/api/password/forgot", async ({ request }) => {
      bodies.push(await request.json());
      return code
        ? HttpResponse.json({ error: { code, message } }, { status })
        : new HttpResponse(null, { status });
    }),
  );
  return bodies;
}

const send = () => screen.getByRole("button", { name: "Send the link" });

describe("ForgotPasswordPage", () => {
  it("ACC-3.3: the login's typed email is filled in, and Send the link goes to Check your inbox with it", async () => {
    const user = userEvent.setup();
    const bodies = captureForgot();
    const router = await renderApp("/login");
    await user.type(await screen.findByLabelText("Email"), "ala@example.com");
    await user.click(screen.getByRole("link", { name: "Forgot password?" }));

    expect(
      await screen.findByRole("button", { name: "Send the link" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveValue("ala@example.com");
    await user.click(send());

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/forgot-password/sent");
    });
    expect(await screen.findByText("ala@example.com")).toBeVisible();
    expect(bodies).toEqual([{ email: "ala@example.com" }]);
    expect(router.state.location.search).toBe("");
  });

  it("ACC-3.3: opened by itself the field is empty, and a bad address makes no call", async () => {
    const user = userEvent.setup();
    const bodies = captureForgot();
    await renderApp("/forgot-password");
    const email = await screen.findByLabelText("Email");
    expect(email).toHaveValue("");

    await user.click(send());
    expect(screen.getByText("Enter an email address.")).toBeVisible();
    expect(email).toHaveFocus();
    expect(bodies).toEqual([]);
  });

  it.each([
    [429, "too_many_requests", "Try again in 5 minutes."],
    [
      503,
      "service_unavailable",
      "The link wasn't sent. Try again in a few minutes.",
    ],
    [
      500,
      "internal",
      "The link wasn't sent. Check your connection and try again.",
    ],
  ])(
    "ACC-3.3: a %i keeps the form and says so",
    async (status, code, shown) => {
      const user = userEvent.setup();
      captureForgot(status, code, status === 429 ? shown : "Server text.");
      const router = await renderApp("/forgot-password");
      const email = await screen.findByLabelText("Email");
      await user.type(email, "ala@example.com");
      await user.click(send());

      expect(await screen.findByRole("alert")).toHaveTextContent(shown);
      expect(email).toHaveValue("ala@example.com");
      expect(router.state.location.pathname).toBe("/forgot-password");
    },
  );

  it("OP-166: a cleared field loses its error, and leaving it empty shows none", async () => {
    const user = userEvent.setup();
    await renderApp("/forgot-password");
    const email = await screen.findByLabelText("Email");

    await user.type(email, "ala");
    await user.tab();
    expect(email).toHaveAttribute("aria-invalid", "true");
    await user.clear(email);
    expect(email).not.toHaveAttribute("aria-invalid");
    await user.tab();
    expect(email).not.toHaveAttribute("aria-invalid");
  });

  it("someone logged in can open it", async () => {
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "Ala", email: "ala@example.com", isAnonymous: false },
        }),
      ),
    );
    const router = await renderApp("/forgot-password");
    expect(await screen.findByLabelText("Email")).toBeVisible();
    expect(router.state.location.pathname).toBe("/forgot-password");
  });

  it("Cancel leaves the journey, its new pages not counted as a way back", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/catalog");
    for (const path of ["/reset-password", "/forgot-password/sent"]) {
      await act(() => router.navigate(path, { state: { email: "a@b.co" } }));
    }
    await act(() => router.navigate("/forgot-password"));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/catalog");
    });
  });
});
