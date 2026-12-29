// What is tested: the keyboard's listener when what a key opens does not load,
// as on the first press without a network.
// Cases:
// - KEY-3.2: labels that did not load do not take the next Esc

import { act, fireEvent, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { Keyboard } from "./keyboard.tsx";

vi.mock("./overlays.ts", () => {
  throw new Error("No network");
});

it("KEY-3.2: labels that did not load do not take the next Esc", async () => {
  const back = vi.fn();
  const queryClient = new QueryClient();
  queryClient.setQueryData(["session"], null);
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <Keyboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.keyDown(document.body, { key: "f", code: "KeyF" });
  await act(() => vi.dynamicImportSettled());
  fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
  expect(back).toHaveBeenCalledOnce();
});
