// What is tested: the Settings page at /settings.
//
// Cases:
// - SettingsPage:
//   - APR-1.1, APR-2.1, ACC-5.5: "This device" offers a guest and an account
//     the color scheme and Handedness, each saved at once

import { fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { storageKey, storeColorScheme } from "../shell/color-scheme.ts";
import { handednessKey, storeHandedness } from "../shell/handedness.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

afterEach(() => {
  storeColorScheme("system");
  storeHandedness("right");
  document.documentElement.classList.remove("dark");
});

describe("SettingsPage", () => {
  it.each([
    ["a guest", null],
    ["an account", { user: { name: "Ania", email: "ania@example.com" } }],
  ])(
    "APR-1.1, APR-2.1, ACC-5.5: This device offers %s both settings, saved at once",
    async (_, session) => {
      server.use(
        http.get("/api/auth/get-session", () => HttpResponse.json(session)),
      );
      await renderApp("/settings");

      expect(
        await screen.findByRole("heading", { level: 1, name: "Settings" }),
      ).toBeInTheDocument();
      const card = within(
        await screen.findByRole("region", { name: "This device" }),
      );
      expect(
        card.getByRole("radiogroup", { name: "Color scheme" }),
      ).toBeInTheDocument();
      expect(
        card.getByRole("radiogroup", { name: "Handedness" }),
      ).toBeInTheDocument();

      fireEvent.click(card.getByRole("radio", { name: "Dark" }));
      fireEvent.click(card.getByRole("radio", { name: "Left" }));

      expect(localStorage.getItem(storageKey)).toBe("dark");
      expect(document.documentElement).toHaveClass("dark");
      expect(localStorage.getItem(handednessKey)).toBe("left");
    },
  );
});
