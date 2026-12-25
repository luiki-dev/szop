// What is tested: the page that asks for a new confirmation link.
//
// Cases:
// - ResendPage:
//   - asks for an address, refuses an invalid one without a call
//   - Send link goes to /register/sent with that address
//   - LIM-4.8: a 429 [Too many requests] or a 503 [Service unavailable] stays
//     on the page with its text, the address kept and Send link active
//   - goes to /register/sent on any other answer
//   - Cancel goes to the page before the journey, or to Lists
//   - Cancel returns to the recorded origin
//   - sends the address trimmed and stops the browser's own submission
//   - makes Send link busy while the call runs, and ignores a second click
//   - checks the address on leaving the field, and rechecks it on each key once
//     it is refused
//   - OP-166: a cleared field loses its error, leaving it empty shows none,
//     and Send link shows it

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { registeredAddress } from "./registered-address.ts";

beforeEach(() => {
  localStorage.clear();
});

describe("ResendPage", () => {
  it("asks for an address, refuses an invalid one without a call", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/register/resend");

    await user.click(await screen.findByRole("button", { name: "Send link" }));

    expect(screen.getByText("Enter an email address.")).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveFocus();
    expect(router.state.location.pathname).toBe("/register/resend");
  });

  it("Send link goes to /register/sent with that address", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/registration/resend", async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const router = await renderApp("/register/resend");

    await user.type(await screen.findByLabelText("Email"), "ania@example.com");
    await user.click(screen.getByRole("button", { name: "Send link" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
    expect(bodies).toEqual([{ email: "ania@example.com" }]);
    expect(registeredAddress()).toBe("ania@example.com");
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
    "LIM-4.8: a %i stays on the page with its text, the address kept and Send link active",
    async (status, code, message, shown) => {
      server.use(
        http.post("/api/registration/resend", () =>
          HttpResponse.json({ error: { code, message } }, { status }),
        ),
      );
      const user = userEvent.setup();
      const router = await renderApp("/register/resend");

      await user.type(
        await screen.findByLabelText("Email"),
        "ania@example.com",
      );
      await user.click(screen.getByRole("button", { name: "Send link" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(shown);
      expect(router.state.location.pathname).toBe("/register/resend");
      expect(screen.getByLabelText("Email")).toHaveValue("ania@example.com");
      expect(screen.getByRole("button", { name: "Send link" })).toBeEnabled();
    },
  );

  it("goes to /register/sent on any other answer", async () => {
    server.use(
      http.post("/api/registration/resend", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Boom." } },
          { status: 500 },
        ),
      ),
    );
    const user = userEvent.setup();
    const router = await renderApp("/register/resend");

    await user.type(await screen.findByLabelText("Email"), "ania@example.com");
    await user.click(screen.getByRole("button", { name: "Send link" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
  });

  it("Cancel goes to the page before the journey, or to Lists", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/register/resend");
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(router.state.location.pathname).toBe("/");
  });

  it("Cancel returns to the recorded origin", async () => {
    const user = userEvent.setup();
    const router = await renderApp("/catalog");
    await screen.findByRole("heading", { name: "Catalog" });
    await router.navigate("/register/resend");

    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("sends the address trimmed and stops the browser's own submission", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/registration/resend", async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const router = await renderApp("/register/resend");
    const email = await screen.findByLabelText("Email");

    await user.type(email, "  ania@example.com  ");
    expect(fireEvent.submit(email.closest("form") as HTMLFormElement)).toBe(
      false,
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/register/sent");
    });
    expect(bodies).toEqual([{ email: "ania@example.com" }]);
    expect(registeredAddress()).toBe("ania@example.com");
  });

  it("makes Send link busy while the call runs, and ignores a second click", async () => {
    let calls = 0;
    server.use(
      http.post("/api/registration/resend", () => {
        calls++;
        return delay("infinite");
      }),
    );
    const user = userEvent.setup();
    await renderApp("/register/resend");

    await user.type(await screen.findByLabelText("Email"), "ania@example.com");
    expect(screen.getByRole("button", { name: "Send link" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Send link" }));

    expect(screen.getByRole("button", { name: "Send link" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Send link" }));
    expect(calls).toBe(1);
  });

  it("checks the address on leaving the field, and rechecks it on each key once it is refused", async () => {
    const user = userEvent.setup();
    await renderApp("/register/resend");
    const email = await screen.findByLabelText("Email");

    // No error yet: typing alone shows none.
    await user.type(email, "ania");
    expect(email).not.toHaveAttribute("aria-invalid");

    // Leaving the field with a bad address refuses it.
    await user.tab();
    expect(email).toHaveAttribute("aria-invalid", "true");

    // A refused field is checked as it is typed, and the error goes away.
    await user.type(email, "@example.com");
    expect(email).not.toHaveAttribute("aria-invalid");
  });

  it("OP-166: a cleared field loses its error, leaving it empty shows none, and Send link shows it", async () => {
    const user = userEvent.setup();
    await renderApp("/register/resend");
    const field = await screen.findByLabelText("Email");
    await user.type(field, "ania");
    await user.tab();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await user.clear(field);
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.tab();
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.click(screen.getByRole("button", { name: "Send link" }));
    expect(field).toHaveAttribute("aria-invalid", "true");
  });
});
