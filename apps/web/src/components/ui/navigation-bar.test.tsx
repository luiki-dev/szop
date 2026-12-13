// What is tested: when the bar of a waiting page change shows, with fake
// timers.
//
// Cases:
// - NavigationBar:
//   - NFR-3.4: with no move in progress it is never drawn
//   - NFR-3.4: a move that ends before 300 ms never shows it
//   - NFR-3.4: a move still waiting at 300 ms shows it until the move ends

import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationBar } from "./navigation-bar.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const bar = (container: HTMLElement) =>
  container.querySelector('[data-slot="navigation-bar"]');
const at = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

// A move to /slow waits for a loader that the test settles by hand.
function setup() {
  let settle = () => {};
  const router = createMemoryRouter([
    { path: "/", element: <NavigationBar /> },
    {
      path: "/slow",
      loader: () =>
        new Promise<null>((resolve) => {
          settle = () => {
            resolve(null);
          };
        }),
      element: <NavigationBar />,
    },
  ]);
  const view = render(<RouterProvider router={router} />);
  const go = async () => {
    await act(async () => {
      void router.navigate("/slow");
      await Promise.resolve();
    });
  };
  const finish = async () => {
    await act(async () => {
      settle();
      await Promise.resolve();
    });
  };
  return { ...view, go, finish };
}

describe("NavigationBar", () => {
  it("NFR-3.4: with no move in progress it is never drawn", async () => {
    const { container } = setup();
    await at(2000);
    expect(bar(container)).toBeNull();
  });

  it("NFR-3.4: a move that ends before 300 ms never shows it", async () => {
    const { container, go, finish } = setup();
    await go();
    await at(299);
    expect(bar(container)).toBeNull();
    await finish();
    await at(2000);
    expect(bar(container)).toBeNull();
  });

  it("NFR-3.4: a move still waiting at 300 ms shows it until the move ends", async () => {
    const { container, go, finish } = setup();
    await go();
    await at(299);
    expect(bar(container)).toBeNull();
    await at(1);
    expect(bar(container)).toHaveAttribute("aria-hidden", "true");
    await finish();
    expect(bar(container)).toBeNull();
  });
});
