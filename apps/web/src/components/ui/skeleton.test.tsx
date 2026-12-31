// What is tested: when a skeleton shows and hides, with fake timers, and the
// placeholder of a page of sections.
//
// Cases:
// - Skeleton:
//   - NFR-3.4: nothing shows when the data comes at 299 ms
//   - NFR-3.4: data at 301 ms keeps the skeleton until 800 ms
//   - NFR-3.4: data at 350 ms keeps it until 800 ms
//   - NFR-3.4: data after 1 s hides it at once
//   - NFR-3.4: a new load while it is shown keeps it, counted from its first
//     start
// - Skeleton, in the place of another:
//   - NFR-3.4: one drawn in the place of another shows at once, and hides as
//     soon as the data is in
//   - NFR-3.4: one drawn after another is gone waits for its own delay
//   - NFR-3.4: one drawn in the place of another that did not show yet waits
//     for its own delay
//   - NFR-3.4: one with its data in shows nothing in the place of another
// - SectionSkeleton:
//   - a busy block in a Section's look and at the column's width

import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionSkeleton, Skeleton } from "./skeleton.tsx";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const view = (loading: boolean) => (
  <Skeleton loading={loading}>
    <p>placeholder</p>
  </Skeleton>
);
const shown = () => screen.queryByText("placeholder") !== null;

describe("Skeleton", () => {
  it("NFR-3.4: nothing shows when the data comes at 299 ms", () => {
    const { rerender } = render(view(true));
    at(299);
    expect(shown()).toBe(false);
    rerender(view(false));
    at(2000);
    expect(shown()).toBe(false);
  });

  it("NFR-3.4: data at 301 ms keeps the skeleton until 800 ms", () => {
    const { rerender } = render(view(true));
    at(299);
    expect(shown()).toBe(false);
    at(1);
    expect(shown()).toBe(true);
    at(1);
    rerender(view(false));
    at(498);
    expect(shown()).toBe(true);
    at(1);
    expect(shown()).toBe(false);
  });

  it("NFR-3.4: data at 350 ms keeps it until 800 ms", () => {
    const { rerender } = render(view(true));
    at(350);
    rerender(view(false));
    expect(shown()).toBe(true);
    at(449);
    expect(shown()).toBe(true);
    at(1);
    expect(shown()).toBe(false);
  });

  it("NFR-3.4: data after 1 s hides it at once", () => {
    const { rerender } = render(view(true));
    at(1000);
    expect(shown()).toBe(true);
    rerender(view(false));
    at(0);
    expect(shown()).toBe(false);
  });

  it("NFR-3.4: a new load while it is shown keeps it, counted from its first start", () => {
    const { rerender } = render(view(true));
    at(300);
    expect(shown()).toBe(true);
    rerender(view(false));
    at(100);
    rerender(view(true));
    at(550);
    // The 800 ms hide of the first load was cancelled by the new load.
    expect(shown()).toBe(true);
    rerender(view(false));
    at(0);
    // 650 ms since it was first shown: past the 500 ms minimum.
    expect(shown()).toBe(false);
  });
});

// The router's page takes the place of the first load's fallback this way.
const inPlaceOfAnother = (loading: boolean) => {
  const { rerender } = render(<div key="fallback">{view(true)}</div>);
  at(300);
  expect(shown()).toBe(true);
  rerender(<div key="page">{view(loading)}</div>);
  return (next: boolean) => {
    rerender(<div key="page">{view(next)}</div>);
  };
};

describe("Skeleton, in the place of another", () => {
  it("NFR-3.4: one drawn in the place of another shows at once, and hides as soon as the data is in", () => {
    const load = inPlaceOfAnother(true);
    expect(shown()).toBe(true);
    at(1000);
    expect(shown()).toBe(true);
    load(false);
    at(0);
    expect(shown()).toBe(false);
  });

  it("NFR-3.4: one drawn after another is gone waits for its own delay", () => {
    const { rerender } = render(<div key="fallback">{view(true)}</div>);
    at(300);
    rerender(<p>no skeleton</p>);
    rerender(<div key="page">{view(true)}</div>);
    at(299);
    expect(shown()).toBe(false);
    at(1);
    expect(shown()).toBe(true);
  });

  it("NFR-3.4: one drawn in the place of another that did not show yet waits for its own delay", () => {
    const { rerender } = render(<div key="fallback">{view(true)}</div>);
    at(100);
    rerender(<div key="page">{view(true)}</div>);
    at(299);
    expect(shown()).toBe(false);
    at(1);
    expect(shown()).toBe(true);
  });

  it("NFR-3.4: one with its data in shows nothing in the place of another", () => {
    inPlaceOfAnother(false);
    expect(shown()).toBe(false);
  });
});

describe("SectionSkeleton", () => {
  it("a busy block in a Section's look and at the column's width", () => {
    render(<SectionSkeleton />);
    const block = screen.getByTestId("skeleton-card");
    expect(block).toHaveAttribute("aria-busy", "true");
    expect(block).toHaveClass("rounded-surface", "bg-card");
    expect(block).not.toHaveClass("max-w-100");
  });
});
