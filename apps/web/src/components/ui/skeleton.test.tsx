import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Skeleton } from "./skeleton.tsx";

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
});
