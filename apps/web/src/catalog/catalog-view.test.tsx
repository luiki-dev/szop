// What is tested: the catalog view's shade on a product just saved, drawn
// alone in a memory router with fake timers.
//
// Cases:
// - CatalogView:
//   - shades a saved product for two seconds, and again for two full seconds
//     each time the same product is saved

import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "@szop/shared";
import { smallCatalog } from "../test/catalog.ts";
import { CatalogView } from "./catalog-view.tsx";

const milk = smallCatalog.products[2] as CatalogProduct;

// A button that "saves" Milk again: the server's answer is a new object each time.
function Harness() {
  const [revealed, setRevealed] = useState<CatalogProduct>();
  return (
    <>
      <button
        onClick={() => {
          setRevealed({ ...milk });
        }}
      >
        Save again
      </button>
      <CatalogView
        catalog={smallCatalog}
        revealed={revealed}
        onOpenProduct={() => undefined}
      />
    </>
  );
}

const shaded = () =>
  screen.getByRole("button", { name: "Milk, l" }).closest("li");

describe("CatalogView", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shades a saved product for two seconds, and again for two full seconds each time the same product is saved", () => {
    vi.useFakeTimers();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    render(
      <RouterProvider
        router={createMemoryRouter([{ path: "/", element: <Harness /> }])}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save again" }));
    expect(shaded()).toHaveClass("bg-accent");
    expect(scroll).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    fireEvent.click(screen.getByRole("button", { name: "Save again" }));
    expect(scroll).toHaveBeenCalledTimes(2);
    // 3 seconds after the first save, 1.5 after the second.
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(shaded()).toHaveClass("bg-accent");

    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(shaded()).not.toHaveClass("bg-accent");
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });
});
