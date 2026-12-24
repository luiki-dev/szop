// What is tested: the window that changes the account's password.
//
// Cases:
// - ChangePassword:
//   - ACC-3.6: the current password is judged only for being empty, the new one
//     and its repeat as at the registration, each at its field; a click while
//     an error shows sends nothing
//   - a shown mismatch goes when the new password is corrected, and a change of
//     it shows none that was not there
//   - ACC-3.6: a wrong current password and a breached new one stand at their
//     fields and go when the value changes
//   - ACC-3.6: 429 and a failed connection show in the red box
//   - ACC-3.6: the change closes the window with a toast; it opens empty again
//   - the window stays open while the change is on its way

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const account = () =>
  http.get("/api/auth/get-session", () =>
    HttpResponse.json({
      user: { name: "Ala", email: "ala@example.com", isAnonymous: false },
    }),
  );

const password = "correct horse battery";

async function open(
  answer: () => Response | Promise<Response> = () =>
    new HttpResponse(null, { status: 204 }),
) {
  const sent: unknown[] = [];
  server.use(
    account(),
    http.post("/api/account/password", async ({ request }) => {
      sent.push(await request.json());
      return answer();
    }),
  );
  await renderApp("/settings");
  await userEvent.click(
    await screen.findByRole("button", { name: "Change password" }),
  );
  return sent;
}

const window_ = async () =>
  within(await screen.findByRole("dialog", { name: "Change password" }));
const field = async (label: string) =>
  (await window_()).getByLabelText(label, { selector: "input" });
const submit = async () =>
  userEvent.click(
    (await window_()).getByRole("button", { name: "Change password" }),
  );

async function fill(current: string, next: string, repeat = next) {
  await userEvent.type(await field("Current password"), current);
  await userEvent.type(await field("New password"), next);
  await userEvent.type(await field("Repeat new password"), repeat);
}

const refusal = (status: number, code: string, message: string) => () =>
  HttpResponse.json({ error: { code, message } }, { status });

describe("ChangePassword", () => {
  it("ACC-3.6: each error stands at its field, and a blocked click sends nothing", async () => {
    const sent = await open();
    await submit();
    const own = await window_();
    expect(own.getByText("Enter your password.")).toBeInTheDocument();
    expect(own.getByText("Use at least 15 characters.")).toBeInTheDocument();
    expect(await field("Current password")).toHaveFocus();

    await userEvent.type(await field("Current password"), "a");
    await userEvent.type(await field("New password"), password);
    await userEvent.type(await field("Repeat new password"), "other");
    await submit();

    expect(own.queryByText("Enter your password.")).toBeNull();
    expect(own.queryByText("Use at least 15 characters.")).toBeNull();
    expect(own.getByText("The passwords don't match.")).toBeInTheDocument();
    expect(await field("Repeat new password")).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it("a shown mismatch goes when the new password is corrected, and none appears there", async () => {
    await open();
    const own = await window_();
    const mismatch = () => own.queryByText("The passwords don't match.");
    await fill("old", `${password}x`, password);
    expect(mismatch()).toBeNull();
    await submit();
    expect(mismatch()).toBeInTheDocument();

    await userEvent.type(await field("New password"), "{Backspace}");
    expect(mismatch()).toBeNull();

    await userEvent.type(await field("New password"), "y");
    await userEvent.tab();
    expect(mismatch()).toBeNull();
  });

  it.each([
    ["wrong_password", "Wrong password.", "Current password"],
    [
      "password_breached",
      "This password appears in known data leaks. Choose another.",
      "New password",
    ],
  ])("ACC-3.6: %s stands at its field", async (code, message, label) => {
    const sent = await open(refusal(400, code, message));
    await fill("old", password);
    await submit();

    expect(await (await window_()).findByText(message)).toBeInTheDocument();
    expect(await field(label)).toHaveFocus();
    expect(await field(label)).toHaveAttribute("aria-invalid", "true");
    // Sending the same again would only spend a try.
    await submit();
    expect(sent).toHaveLength(1);

    await userEvent.type(await field(label), "x");
    expect((await window_()).queryByText(message)).toBeNull();
  });

  it.each([
    [
      "429",
      refusal(
        429,
        "too_many_requests",
        "Too many tries. Try again in 12 minutes.",
      ),
      "Too many tries. Try again in 12 minutes.",
    ],
    [
      "a failed connection",
      () => HttpResponse.error(),
      "Couldn't change the password. Check your connection and try again.",
    ],
  ])("ACC-3.6: %s shows in the red box", async (_, answer, text) => {
    await open(answer);
    await fill("old", password);
    await submit();

    expect(await (await window_()).findByRole("alert")).toHaveTextContent(text);
  });

  it("ACC-3.6: the change closes the window with a toast, and it opens empty again", async () => {
    const sent = await open();
    await fill("old", password);
    await submit();

    expect(
      await screen.findAllByText(
        "Password changed. Your other devices are logged out.",
      ),
    ).not.toHaveLength(0);
    expect(sent).toEqual([{ currentPassword: "old", newPassword: password }]);
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Change password" }),
      ).toBeNull();
    });

    await userEvent.click(
      screen.getByRole("button", { name: "Change password" }),
    );
    for (const label of [
      "Current password",
      "New password",
      "Repeat new password",
    ])
      expect(await field(label)).toHaveValue("");
  });

  it("the window stays open while the change is on its way", async () => {
    await open(async () => {
      await delay("infinite");
      return new HttpResponse(null, { status: 204 });
    });
    await fill("old", password);
    await submit();

    await userEvent.keyboard("{Escape}");

    const own = await window_();
    expect(
      own.getByRole("button", { name: "Change password" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(own.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
