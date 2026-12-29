// What is tested: `nextColorScheme`, what a press of T does.
// Cases:
// - KEY-2.10: on a light and on a dark system it goes through the three
//   choices, the one that looks different first
// - KEY-2.10: the message of the next press takes the place of the one before

import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { stubMatchMedia } from "../test/match-media.ts";
import {
  darkQuery,
  readColorScheme,
  storeColorScheme,
} from "./color-scheme.ts";
import { nextColorScheme } from "./next-color-scheme.ts";
import { Toasts } from "./toasts.tsx";

afterEach(() => {
  storeColorScheme("system");
  document.documentElement.classList.remove("dark");
});

it.each([
  ["light", false, ["dark", "light", "system"]],
  ["dark", true, ["light", "dark", "system"]],
])(
  "KEY-2.10: on a %s system it goes through the three choices",
  (_name, dark, choices) => {
    stubMatchMedia({ [darkQuery]: dark });
    const passed = choices.map(() => {
      nextColorScheme();
      return [
        readColorScheme(),
        document.documentElement.classList.contains("dark"),
      ];
    });
    expect(passed).toEqual(
      choices.map((one) => [one, one === "system" ? dark : one === "dark"]),
    );
  },
);

it("KEY-2.10: the next message takes the place of the one before", async () => {
  stubMatchMedia();
  render(<Toasts />);
  act(nextColorScheme);
  expect(await screen.findByText("Color scheme: dark")).toBeInTheDocument();
  act(nextColorScheme);
  expect(await screen.findByText("Color scheme: light")).toBeInTheDocument();
  expect(screen.queryByText("Color scheme: dark")).not.toBeInTheDocument();
});
