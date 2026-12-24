// What is tested: the Settings page's "Account" card and who sees which card.
//
// Cases:
// - AccountCard:
//   - ACC-5.1: the new name is in the menu's account box without a reload
//   - ACC-5.1: an empty name shows "Enter your name." on Save, not before
//   - a failed save says so and keeps what was typed
// - the cards of the page:
//   - a guest sees no Account and no Delete account card
//   - an account sees no guest data card
//   - neither shows while the session loads

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { SettingsPage } from "./settings-page.tsx";

const account = (name = () => "Ala") =>
  http.get("/api/auth/get-session", () =>
    HttpResponse.json({
      user: { name: name(), email: "ala@example.com", isAnonymous: false },
    }),
  );

const card = async (name: string) =>
  within(await screen.findByRole("region", { name }));

describe("AccountCard", () => {
  it("ACC-5.1: the new name is in the menu's account box without a reload", async () => {
    const sent: unknown[] = [];
    let stored = "Ala";
    server.use(
      account(() => stored),
      http.patch("/api/account", async ({ request }) => {
        sent.push(await request.json());
        stored = "Ola";
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp("/settings");
    const own = await card("Account");
    expect(own.getByText("ala@example.com")).toBeInTheDocument();
    const name = own.getByRole("textbox", { name: "Your name" });
    expect(name).toHaveValue("Ala");

    await userEvent.clear(name);
    await userEvent.type(name, " Ola ");
    await userEvent.click(own.getByRole("button", { name: "Save" }));
    expect(await screen.findAllByText("Name saved.")).not.toHaveLength(0);
    expect(sent).toEqual([{ displayName: "Ola" }]);
    expect(name).toHaveValue("Ola");

    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(
      within(await screen.findByRole("dialog", { name: "Menu" })).getByText(
        "Ola",
      ),
    ).toBeInTheDocument();
  });

  it('ACC-5.1: an empty name shows "Enter your name." on Save, not before', async () => {
    server.use(account());
    await renderApp("/settings");
    const own = await card("Account");
    const name = own.getByRole("textbox", { name: "Your name" });

    await userEvent.clear(name);
    await userEvent.tab();
    expect(own.queryByText("Enter your name.")).toBeNull();
    await userEvent.click(own.getByRole("button", { name: "Save" }));

    expect(own.getByText("Enter your name.")).toBeInTheDocument();
    expect(name).toHaveFocus();
  });

  it("a failed save says so and keeps what was typed", async () => {
    server.use(
      account(),
      http.patch("/api/account", () => new HttpResponse(null, { status: 500 })),
    );
    await renderApp("/settings");
    const own = await card("Account");
    const name = own.getByRole("textbox", { name: "Your name" });

    await userEvent.type(name, "n");
    await userEvent.click(own.getByRole("button", { name: "Save" }));

    expect(
      await screen.findAllByText(/The name wasn't saved/),
    ).not.toHaveLength(0);
    expect(name).toHaveValue("Alan");
  });
});

describe("the cards of the page", () => {
  const region = (name: string) => screen.queryByRole("region", { name });

  it("a guest sees no Account and no Delete account card", async () => {
    await renderApp("/settings");

    expect(
      await screen.findByRole("region", { name: "Your data as a guest" }),
    ).toBeInTheDocument();
    expect(region("Account")).toBeNull();
    expect(region("Delete account")).toBeNull();
  });

  it("an account sees no guest data card", async () => {
    server.use(account());
    await renderApp("/settings");

    expect(
      await screen.findByRole("region", { name: "Delete account" }),
    ).toBeInTheDocument();
    expect(region("Account")).toBeInTheDocument();
    expect(region("Your data as a guest")).toBeNull();
  });

  // The route's loader holds the page until the session is in, so the page is
  // drawn on its own.
  it("neither shows while the session loads", async () => {
    server.use(
      http.get("/api/auth/get-session", async () => {
        await delay("infinite");
        return HttpResponse.json(null);
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <SettingsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("region", { name: "This device" }),
    ).toBeInTheDocument();
    expect(region("Account")).toBeNull();
    expect(region("Delete account")).toBeNull();
    expect(region("Your data as a guest")).toBeNull();
  });
});
