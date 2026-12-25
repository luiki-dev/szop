// What is tested: the page that sets a new password from the email's link,
// through the real routes with the API's answers replaced.
//
// Cases:
// - ResetPasswordPage:
//   - ACC-3.3, NFR-4.8: the token leaves the address after the first draw
//   - ACC-3.7: the errors stand at their fields and make no call
//   - ACC-3.7: a breached password is refused at the first field
//   - ACC-3.7: a corrected password takes the mismatch away from the repeat
//   - OP-166: a cleared field loses its error, and leaving it empty shows none
//   - ACC-3.3: after the reset the login page says so, with an empty email
//   - ACC-3.3: after the reset of a logged-in browser nothing of the account
//     stays, and the login page does not say ?ended
//   - ACC-3.9: a missing token shows Link not valid with no call
//   - ACC-3.9: a dead link shows Link not valid as soon as it is opened, with
//     the focus on its heading
//   - ACC-3.9: a check that fails leaves the form
//   - ACC-3.9: a link that dies after it was opened shows Link not valid on
//     submit, with the focus on its heading
//   - ACC-3.9: a failed connection keeps the form and what was typed

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { beforeEach, describe, expect, it } from "vitest";
import { createRoutes } from "../routes.tsx";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

const password = "a long enough phrase";

function captureReset(answer = () => new HttpResponse(null, { status: 204 })) {
  const bodies: unknown[] = [];
  server.use(
    http.post("/api/password/reset", async ({ request }) => {
      bodies.push(await request.json());
      return answer();
    }),
  );
  return bodies;
}

const refusal = (code: string) => () =>
  HttpResponse.json({ error: { code, message: "no" } }, { status: 400 });

const first = () => screen.findByLabelText("New password");
const repeat = () => screen.getByLabelText("Repeat new password");
const submit = () => screen.getByRole("button", { name: "Set the password" });

async function open(path = "/reset-password?token=abc") {
  window.history.replaceState(null, "", path);
  return renderApp(path);
}

async function fillAndSend(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await first(), password);
  await user.type(repeat(), password);
  await user.click(submit());
}

describe("ResetPasswordPage", () => {
  it("ACC-3.3, NFR-4.8: the token leaves the address after the first draw", async () => {
    await open();
    await first();
    expect(window.location.pathname).toBe("/reset-password");
    expect(window.location.search).toBe("");
  });

  it("ACC-3.7: the errors stand at their fields and make no call", async () => {
    const user = userEvent.setup();
    const bodies = captureReset();
    await open();
    const field = await first();
    await user.click(submit());
    expect(screen.getByText("Use at least 15 characters.")).toBeVisible();
    expect(field).toHaveFocus();

    await user.type(field, password);
    await user.type(repeat(), "another");
    await user.click(submit());
    expect(screen.getByText("The passwords don't match.")).toBeVisible();
    expect(repeat()).toHaveFocus();
    expect(bodies).toEqual([]);
  });

  it("ACC-3.7: a breached password is refused at the first field", async () => {
    const user = userEvent.setup();
    captureReset(refusal("password_breached"));
    await open();
    await fillAndSend(user);
    expect(
      await screen.findByText(
        "This password appears in known data leaks. Choose another.",
      ),
    ).toBeVisible();
    expect(await first()).toHaveFocus();

    // Kept until the value changes.
    await user.tab();
    expect(
      screen.getByText(
        "This password appears in known data leaks. Choose another.",
      ),
    ).toBeVisible();
    await user.type(await first(), "x");
    expect(screen.queryByText(/known data leaks/)).toBeNull();
  });

  it("ACC-3.7: a corrected password takes the mismatch away from the repeat", async () => {
    const user = userEvent.setup();
    await open();
    await user.type(await first(), `${password}x`);
    await user.type(repeat(), password);
    await user.tab();
    expect(screen.getByText("The passwords don't match.")).toBeVisible();

    await user.type(await first(), "{Backspace}");
    expect(screen.queryByText("The passwords don't match.")).toBeNull();
  });

  it("OP-166: a cleared field loses its error, and leaving it empty shows none", async () => {
    const user = userEvent.setup();
    await open();
    const field = await first();
    await user.type(field, "short");
    await user.tab();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await user.clear(field);
    expect(field).not.toHaveAttribute("aria-invalid");
    await user.tab();
    expect(field).not.toHaveAttribute("aria-invalid");
  });

  it("ACC-3.3: after the reset the login page says so, with an empty email", async () => {
    const user = userEvent.setup();
    const bodies = captureReset();
    const router = await open();
    await fillAndSend(user);

    expect(
      await screen.findByText(
        "Your password was changed. Log in with the new one.",
      ),
    ).toBeVisible();
    expect(router.state.location.search).toBe("?reset");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(bodies).toEqual([{ token: "abc", password }]);
  });

  it("ACC-3.3: after the reset of a logged-in browser nothing of the account stays, and the login page does not say ?ended", async () => {
    const user = userEvent.setup();
    let ended = false;
    // Held after the reset: a read of the session would remove the marker too.
    const answered = Promise.withResolvers<undefined>();
    server.use(
      http.get("/api/auth/get-session", async () => {
        if (ended) await answered.promise;
        return ended
          ? HttpResponse.json(
              { error: { code: "session_ended", message: "ended" } },
              { status: 401 },
            )
          : HttpResponse.json({
              user: {
                name: "Ala",
                email: "ala@example.com",
                isAnonymous: false,
              },
            });
      }),
    );
    captureReset(() => {
      ended = true;
      return new HttpResponse(null, { status: 204 });
    });
    localStorage.setItem("szop-account", "1");
    const client = new QueryClient();
    client.setQueryData(["session"], { user: { name: "Ala" } });
    client.setQueryData(["lists"], { lists: ["the account's"] });
    window.history.replaceState(null, "", "/reset-password?token=abc");
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: ["/reset-password?token=abc"],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await fillAndSend(user);
    await waitFor(() => {
      expect(localStorage.getItem("szop-account")).toBeNull();
    });
    answered.resolve(undefined);

    expect(
      await screen.findByText(
        "Your password was changed. Log in with the new one.",
      ),
    ).toBeVisible();
    expect(client.getQueryData(["lists"])).toBeUndefined();
    expect(localStorage.getItem("szop-account")).toBeNull();
    expect(screen.queryByText("You were logged out. Log in again.")).toBeNull();
  });

  it("ACC-3.9: a missing token shows Link not valid with no call", async () => {
    const user = userEvent.setup();
    const bodies = captureReset();
    const router = await open("/reset-password");
    expect(
      await screen.findByRole("heading", { name: "Link not valid" }),
    ).toBeVisible();
    expect(bodies).toEqual([]);
    await user.click(screen.getByRole("link", { name: "Send a new link" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/forgot-password");
    });
  });

  it("ACC-3.9: a dead link shows Link not valid as soon as it is opened, with the focus on its heading", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/password/reset/check", async ({ request }) => {
        bodies.push(await request.json());
        return refusal("invalid_token")();
      }),
    );
    const resets = captureReset();
    await open();
    expect(
      await screen.findByRole("heading", { name: "Link not valid" }),
    ).toHaveFocus();
    expect(screen.getByRole("link", { name: "Send a new link" })).toBeVisible();
    expect(bodies[0]).toEqual({ token: "abc" });
    expect(resets).toEqual([]);
  });

  it("ACC-3.9: a check that fails leaves the form", async () => {
    const user = userEvent.setup();
    let checked = false;
    server.use(
      http.post("/api/password/reset/check", () => {
        checked = true;
        return HttpResponse.error();
      }),
    );
    captureReset();
    await open();
    await waitFor(() => {
      expect(checked).toBe(true);
    });
    await fillAndSend(user);
    expect(
      await screen.findByText(
        "Your password was changed. Log in with the new one.",
      ),
    ).toBeVisible();
  });

  it("ACC-3.9: a link that dies after it was opened shows Link not valid on submit, with the focus on its heading", async () => {
    const user = userEvent.setup();
    captureReset(refusal("invalid_token"));
    await open();
    await fillAndSend(user);
    expect(
      await screen.findByRole("heading", { name: "Link not valid" }),
    ).toHaveFocus();
    expect(screen.getByRole("link", { name: "Send a new link" })).toBeVisible();
  });

  it("ACC-3.9: a failed connection keeps the form and what was typed", async () => {
    const user = userEvent.setup();
    captureReset(() => HttpResponse.error());
    await open();
    await fillAndSend(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The password wasn't set. Check your connection and try again.",
    );
    expect(await first()).toHaveValue(password);
    expect(repeat()).toHaveValue(password);
  });
});
