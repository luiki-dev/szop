// What is tested: the state kept per history entry (use-entry-state.ts), in a
// memory router.
//
// Cases:
// - useEntryState:
//   - starts with the initial value
//   - restores the value when Back returns to the entry
//   - starts empty on a new entry of the same page
//   - starts empty on another path with the same entry key
//   - takes a function update
//   - a late function update of an entry already left stays with that entry
//   - gives the initial value for a stored value of a wrong shape
//   - gives the initial value for a stored value that is not JSON
//   - still works as plain state when the storage throws

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { createMemoryRouter, Link } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it, vi } from "vitest";
import { useEntryState } from "./use-entry-state.ts";

function Page() {
  const [text, setText] = useEntryState(
    "text",
    "",
    (value) => typeof value === "string",
  );
  return (
    <>
      <input
        aria-label="text"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <button
        onClick={() => {
          setText((previous) => previous + "!");
        }}
      >
        bang
      </button>
      <button
        onClick={() => {
          setTimeout(() => {
            setText((previous) => previous + "!");
          }, 20);
        }}
      >
        late bang
      </button>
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

  it("starts empty on another path with the same entry key", () => {
    setup();
    type("milk");
    cleanup();
    // A tab's first entry is always "default": a typed address keeps the key.
    const router = createMemoryRouter([{ path: "/other", element: <Page /> }], {
      initialEntries: ["/other"],
    });
    render(<RouterProvider router={router} />);

    expect(field().value).toBe("");
  });

  it("takes a function update", () => {
    setup();
    type("milk");

    fireEvent.click(screen.getByRole("button", { name: "bang" }));
    fireEvent.click(screen.getByRole("button", { name: "bang" }));

    expect(field().value).toBe("milk!!");
  });

  it("a late function update of an entry already left stays with that entry", async () => {
    const router = setup();
    type("milk");

    fireEvent.click(screen.getByRole("button", { name: "late bang" }));
    await act(() => router.navigate("/page"));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(field().value).toBe("");
    await act(() => router.navigate(-1));

    expect(field().value).toBe("milk!");
  });

  it("gives the initial value for a stored value that is not JSON", async () => {
    const router = setup();
    type("milk");
    for (const key of Object.keys(sessionStorage))
      sessionStorage.setItem(key, "{");

    await act(() => router.navigate("/other"));
    await act(() => router.navigate(-1));
    fireEvent.click(screen.getByRole("button", { name: "bang" }));

    expect(field().value).toBe("!");
  });

  it("gives the initial value for a stored value of a wrong shape", async () => {
    const router = setup();
    type("milk");
    for (const key of Object.keys(sessionStorage))
      sessionStorage.setItem(key, "[1]");

    await act(() => router.navigate("/other"));
    await act(() => router.navigate(-1));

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
    fireEvent.click(screen.getByRole("button", { name: "bang" }));

    expect(field().value).toBe("milk!");
    vi.restoreAllMocks();
  });
});
