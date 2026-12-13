// What is tested: the card of a failed load.
//
// Cases:
// - LoadError's Try again calls onRetry

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { LoadError } from "./load-error.tsx";

it("LoadError's Try again calls onRetry", async () => {
  const onRetry = vi.fn();
  render(
    <LoadError title="Could not load" message="Check it." onRetry={onRetry} />,
  );
  expect(screen.getByRole("heading", { name: "Could not load" })).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(onRetry).toHaveBeenCalledOnce();
});
