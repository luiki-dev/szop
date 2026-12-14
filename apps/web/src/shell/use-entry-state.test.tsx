// What is tested: the state kept per history entry (use-entry-state.ts), in a
// memory router.
//
// Cases:
// - useEntryState:
//   - starts with the initial value
//   - restores the value when Back returns to the entry
//   - starts empty on a new entry of the same page
//   - still works as plain state when the storage throws

import { act, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, Link } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it, vi } from "vitest";
import { useEntryState } from "./use-entry-state.ts";

function Page() {
  const [text, setText] = useEntryState("text", "");
  return (
    <>
      <input
        aria-label="text"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <Link to="/other">other</Link>
      <Link to="/page">again</Link>
    </>
  );
}

function setup() {
  const router = createMemoryRouter(
    [
      { path: "/page", element: <Page /> },
      { path: "/other", element: <Page /> },
    ],
    { initialEntries: ["/page"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const field = () => screen.getByLabelText<HTMLInputElement>("text");
const type = (value: string) => {
  fireEvent.change(field(), { target: { value } });
};

describe("useEntryState", () => {
  it("starts with the initial value", () => {
    setup();
    expect(field().value).toBe("");
  });

  it("restores the value when Back returns to the entry", async () => {
    const router = setup();
    type("milk");

    await act(() => router.navigate("/other"));
    await act(() => router.navigate(-1));

    expect(field().value).toBe("milk");
  });

  it("starts empty on a new entry of the same page", async () => {
    const router = setup();
    type("milk");

    await act(() => router.navigate("/page"));

    expect(field().value).toBe("");
  });

  it("still works as plain state when the storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    setup();

    type("milk");

    expect(field().value).toBe("milk");
    vi.restoreAllMocks();
  });
});
