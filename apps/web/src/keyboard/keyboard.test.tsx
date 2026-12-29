// What is tested: the keyboard's listener on small pages made for it: a page
// with rows and controls, windows and menus of the house.
// Cases:
// - the screens
//   - KEY-1.1: G and a letter open a screen, and the letters show meanwhile
//   - KEY-1.1: someone logged in has no way to the login, nor a line about it
//   - KEY-1.1: something open that is no window or menu does not stop G
//   - KEY-1.1: G gives up on another key and after 3 s, which a second G starts
//     again; the letter of the open screen goes nowhere
//   - KEY-1.1, KEY-1.7: G asks the question about unsaved text
// - moving
//   - KEY-1.2: arrows, J, K, Home and End move between the rows
//   - KEY-1.2: they pass a hidden row, go on while held, and do not move after a
//     key the control used itself
//   - KEY-1.3: back on a page by a key the focus is on the row it was on, unless
//     the page set it itself or the row is gone
//   - KEY-1.9: after the last row come the other controls
//   - KEY-1.5: → and ← open and close a category, with Shift all of them
//   - KEY-1.9: in a window the arrows reach every control, those of a row too
//   - KEY-1.2: without rows Home and End go to the ends of the controls
//   - KEY-1.9: passing a group of choices, or its last one, does not choose
//   - KEY-1.9: passing a list of choices chooses nothing; an open one keeps the
//     arrows
//   - KEY-1.9: a field keeps the arrows it needs and lets the others go; a held
//     one stops at the end of a number
// - KEY-1.6: Esc goes one level back at a time
// - KEY-1.6: Esc closes only the menu over a window, also before the focus
//   reaches it
// - KEY-1.7: Esc asks where a click would
// - a way out pressed while a change is saved
//   - KEY-1.10: Esc, G with a letter and a link's shortcut wait for the end of
//     the save, the last one wins, and one that failed keeps the screen
//   - KEY-1.10: an earlier failure, or a change that lets the screen go, holds
//     nothing
//   - KEY-1.10: a click, an open window, a field being typed in or another page
//     drops it, and so does a change that opens the next page itself
// - shortcuts
//   - KEY-2.1: a shortcut clicks its control, and does nothing while it is off
//   - KEY-2.1: a key that did something is not the browser's too
//   - KEY-1.9: Enter ticks a row that is a checkbox, and Space opens a link
//   - KEY-2.2: letters run the row's actions from any of its controls, and M
//     lists them, if there are any
//   - KEY-1.8: after a check the focus is on the next row, else the previous
//   - KEY-2.4: a letter chooses in an open menu
//   - KEY-2.3, KEY-2.4: a letter reaches into the screen's closed menu
//   - KEY-2.5: a field keeps its letters, and Esc leaves it
//   - KEY-2.6: a letter works on a Ukrainian layout
//   - KEY-2.7: a press with Ctrl, Alt or Meta is the browser's
//   - KEY-1.9: a control with a shortcut and `data-stop` is a stop too
//   - KEY-2.10: T is text in a field, nothing in an open menu, and Templates
//     after G
// - KEY-4.1: F6, the arrows and Esc on a message at the bottom, also over an
//   open window, where Z undoes too
// - the help
//   - KEY-3.1: ? opens a window with the shortcuts the screen has, in sections,
//     unless another window is open
//   - KEY-3.1: the screen's section has the name its route gives, and one with
//     no shortcuts is left out
//   - KEY-3.2: F shows the keys on the controls and the row, until the next key,
//     click or scroll; Esc and F only take them away
//   - KEY-3.2: the labels follow a page that changes under them
//   - KEY-3.2: F in a window without shortcuts takes no key of its own
//   - KEY-3.3, KEY-3.4: turned off, only the keys that are not letters work,
//     and the arrows reach the controls with a shortcut too
//   - KEY-3.3: turned off, a menu's entry names no letter
// - one press, one action
//   - a held key acts once, also when a window opens under it
//   - a letter pressed while a window opens or closes is not the page's
//   - Enter and Space on a button behind a window just opened do nothing
//   - a held Space goes on scrolling the page and typing in a field
//   - Space on a control of its own is that control's only

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import userEvent from "@testing-library/user-event";
import {
  QueryClient,
  QueryClientProvider,
  useIsMutating,
  useMutation,
} from "@tanstack/react-query";
import { StrictMode, useRef, useState, type ReactNode } from "react";
import { createMemoryRouter, Link, useBlocker } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { holdsScreen } from "../shell/holds-screen.ts";
import { toastManager, Toasts } from "../shell/toasts.tsx";
import { Keyboard } from "./keyboard.tsx";
import { storeShortcutsChoice } from "./enabled.ts";
import { useRowActions } from "./row-actions.tsx";
import type { RouteHandle } from "../routes.tsx";
import { shortcuts } from "./shortcuts.ts";

function draw(
  page: ReactNode,
  path = "/lists/1",
  session: unknown = null,
  handle?: RouteHandle,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  queryClient.setQueryData(["session"], session);
  const router = createMemoryRouter(
    [
      {
        path: "*",
        handle,
        element: (
          <>
            <main tabIndex={-1}>{page}</main>
            <Keyboard />
          </>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  // As the app does: its double effects show a listener that was left behind.
  render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
  return { router, user: userEvent.setup() };
}

// user-event does not mark the presses of a held key as repeated.
const hold = (key: string, code: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, {
    key,
    code,
    repeat: true,
  });

// Whether the press is left to the browser: no listener called preventDefault.
const left = (key: string, target: Element | null = document.activeElement) =>
  fireEvent.keyDown(target ?? document.body, { key, code: key });

const button = (name: string) => screen.getByRole("button", { name });

function Rows({
  names = ["Milk", "Bread", "Eggs"],
  ran = () => undefined,
  off = false,
}: {
  names?: string[];
  ran?: (what: string) => void;
  off?: boolean;
}) {
  const [left, setLeft] = useState(names);
  useRowActions((id) =>
    names.includes(id)
      ? [
          {
            id: "check",
            label: "To the cart",
            icon: null,
            leaves: true,
            run: () => {
              ran(`check ${id}`);
              setLeft((all) => all.filter((one) => one !== id));
            },
          },
          {
            id: "delete",
            label: "Remove",
            icon: null,
            off,
            run: (opener) => {
              ran(`delete ${id}, from ${opener.textContent}`);
            },
          },
        ]
      : undefined,
  );
  return (
    <ul>
      {left.map((name) => (
        <li key={name} data-row={name}>
          <button
            data-row-main
            onClick={() => {
              ran(`open ${name}`);
            }}
          >
            {name}
          </button>
          <button
            onClick={() => {
              ran(`tick ${name}`);
            }}
          >{`Tick ${name}`}</button>
        </li>
      ))}
    </ul>
  );
}

function Window({
  children,
  open: first = false,
}: {
  children: ReactNode;
  open?: boolean;
}) {
  const [open, setOpen] = useState(first);
  return (
    <>
      <button
        data-shortcut="create"
        onClick={() => {
          setOpen(true);
        }}
      >
        New
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>The window</AlertDialogTitle>
          {children}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

describe("the screens", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["l", "/"],
    ["a", "/archive"],
    ["c", "/catalog"],
    ["u", "/units"],
    ["t", "/templates"],
    ["s", "/settings"],
    ["i", "/login"],
  ])("KEY-1.1: G and %s open %s", async (letter, path) => {
    const { router, user } = draw(null);
    await user.keyboard("g");
    expect(
      [...screen.getByRole("status").children].map((one) => one.textContent),
    ).toEqual([
      "L Lists",
      "A Archive",
      "C Catalog",
      "U Units",
      "T Templates",
      "S Settings",
      "I Log in",
    ]);
    await user.keyboard(letter);
    expect(router.state.location.pathname).toBe(path);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("KEY-1.1: someone logged in has no way to the login, nor a line about it", async () => {
    const { router, user } = draw(null, "/lists/1", {
      user: { isAnonymous: false },
    });
    await user.keyboard("g");
    expect(screen.getByRole("status")).toHaveTextContent("S Settings");
    expect(screen.queryByText("Log in")).not.toBeInTheDocument();
    await user.keyboard("i");
    expect(router.state.location.pathname).toBe("/lists/1");
    await user.keyboard("?");
    expect(await screen.findByText("Settings")).toBeInTheDocument();
    expect(screen.queryByText("Log in")).not.toBeInTheDocument();
  });

  it("KEY-1.1: something open that is no window or menu, such as a section, does not stop G", async () => {
    const { user } = draw(<div data-open>More</div>);
    await user.keyboard("g");
    expect(screen.getByRole("status")).toBeVisible();
  });

  it("KEY-1.1: G gives up on another key", async () => {
    const add = vi.fn();
    const { router, user } = draw(
      <button data-shortcut="create" onClick={add}>
        New
      </button>,
    );
    await user.keyboard("gn");
    expect(add).not.toHaveBeenCalled();
    await user.keyboard("l");
    expect(router.state.location.pathname).toBe("/lists/1");
    await user.keyboard("n");
    expect(add).toHaveBeenCalledOnce();
  });

  it("KEY-1.1: G gives up after 3 s", () => {
    vi.useFakeTimers();
    draw(null);
    fireEvent.keyDown(document.body, { key: "g", code: "KeyG" });
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("KEY-1.1: a second G has 3 s of its own", () => {
    vi.useFakeTimers();
    draw(null);
    const press = (key: string) =>
      fireEvent.keyDown(document.body, { key, code: `Key${key}` });
    press("g");
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    press("y");
    press("g");
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("KEY-1.1: the letter of the screen already open goes nowhere", async () => {
    const { router, user } = draw(null, "/");
    await user.keyboard("gl");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(router.state.historyAction).toBe("POP");
  });

  it("KEY-1.1, KEY-1.7: G asks the question about unsaved text", async () => {
    function Asking() {
      const blocker = useBlocker(true);
      return blocker.state === "blocked" && <p>Discard the changes?</p>;
    }
    const { router, user } = draw(<Asking />);
    await user.keyboard("gc");
    expect(await screen.findByText("Discard the changes?")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/lists/1");
  });
});

describe("moving", () => {
  it("KEY-1.2, KEY-1.3: the keys move the focus between the rows", async () => {
    const { user } = draw(<Rows />);
    await user.keyboard("{ArrowUp}");
    expect(document.body).toHaveFocus();
    for (const [key, name] of [
      ["{ArrowDown}", "Milk"],
      ["{ArrowDown}", "Bread"],
      ["j", "Eggs"],
      ["k", "Bread"],
      ["{ArrowUp}", "Milk"],
      ["{ArrowUp}", "Milk"],
      ["{End}", "Eggs"],
      ["{Home}", "Milk"],
      // A row of a page has no sideways.
      ["{ArrowRight}", "Milk"],
      ["{ArrowLeft}", "Milk"],
    ] as const) {
      await user.keyboard(key);
      expect(button(name), `after ${key}`).toHaveFocus();
    }
  });

  it("KEY-1.2: from a control inside a row the keys go on from that row", async () => {
    const { user } = draw(<Rows />);
    button("Tick Bread").focus();
    await user.keyboard("{ArrowDown}");
    expect(button("Eggs")).toHaveFocus();
  });

  it("KEY-1.2: a held arrow goes on, and at the end leaves the page to scroll", () => {
    draw(<Rows />);
    expect(left("ArrowDown")).toBe(false);
    expect(hold("ArrowDown", "ArrowDown")).toBe(false);
    expect(button("Bread")).toHaveFocus();
    hold("ArrowDown", "ArrowDown");
    expect(button("Eggs")).toHaveFocus();
    expect(hold("ArrowDown", "ArrowDown")).toBe(true);
  });

  it("KEY-1.2: the keys pass a row that is hidden and stop on one with nothing to press", async () => {
    const { user } = draw(
      <>
        <button data-row-main hidden>
          Hidden
        </button>
        <div data-row="1">
          <p data-row-main tabIndex={-1}>
            Milk
          </p>
        </div>
        <button tabIndex={-1}>Not a stop</button>
        <button>Print</button>
      </>,
    );
    await user.keyboard("{Home}");
    expect(screen.getByText("Milk")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(button("Print")).toHaveFocus();
  });

  it("KEY-1.2: a key the control used itself does not move the focus", async () => {
    const { user } = draw(
      <>
        <button
          onKeyDown={(event) => {
            event.preventDefault();
          }}
        >
          Drag
        </button>
        <button>After</button>
      </>,
    );
    button("Drag").focus();
    await user.keyboard("{ArrowDown}");
    expect(button("Drag")).toHaveFocus();
  });

  it("KEY-1.3: back on a page by a key the focus is on the row it was on, by a mouse it is not", async () => {
    const { router, user } = draw(<Rows />);
    const go = async (path: string) => {
      act(() => {
        (document.activeElement as HTMLElement).blur();
      });
      await act(() => router.navigate(path));
    };
    await user.keyboard("{ArrowDown}{ArrowDown}");
    await go("/");
    expect(document.body).toHaveFocus();
    await go("/lists/1");
    expect(button("Bread")).toHaveFocus();

    await go("/");
    fireEvent.pointerDown(document.body);
    await go("/lists/1");
    expect(document.body).toHaveFocus();
  });

  it("KEY-1.3: a focus the page has set itself stays, and a row that is gone is not looked for", async () => {
    const { router, user } = draw(
      <>
        <button>Title</button>
        <Rows />
      </>,
    );
    await user.keyboard("{ArrowDown}");
    button("Title").focus();
    await act(() => router.navigate("/lists/1?again"));
    expect(button("Title")).toHaveFocus();

    await user.keyboard("{Home}");
    button("Milk").closest("li")?.removeAttribute("data-row");
    button("Milk").blur();
    await act(() => router.navigate("/lists/1"));
    expect(document.body).toHaveFocus();
    expect(button("Title")).toBeInTheDocument();
  });

  it("KEY-1.9: after the last row come the controls without a shortcut", async () => {
    const { user } = draw(
      <>
        <button data-shortcut="create">New</button>
        <button>Print</button>
        <button disabled>Off</button>
        <button hidden>Hidden</button>
        <button style={{ visibility: "hidden" }}>Unseen</button>
        <Rows />
        <a href="/about">About</a>
      </>,
    );
    await user.keyboard("{End}{ArrowDown}");
    expect(button("Print")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    const about = screen.getByRole("link", { name: "About" });
    expect(about).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(about).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowUp}");
    expect(button("Eggs")).toHaveFocus();
  });

  it("KEY-1.5: → and ← open and close a category, with Shift all of them", async () => {
    const all = vi.fn();
    function Tree() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button data-shortcut="expand-all" onClick={() => void all("expand")}>
            Expand all
          </button>
          <button
            data-shortcut="collapse-all"
            onClick={() => void all("collapse")}
          >
            Collapse all
          </button>
          <div data-row="1">
            <button
              data-row-main
              aria-expanded={open}
              onClick={() => {
                setOpen(!open);
              }}
            >
              Dairy
            </button>
          </div>
        </>
      );
    }
    const { user } = draw(<Tree />);
    await user.keyboard("{ArrowDown}{ArrowLeft}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{ArrowRight}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{ArrowRight}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{ArrowLeft}");
    expect(button("Dairy")).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{Shift>}{ArrowRight}{ArrowLeft}{/Shift}");
    expect(all.mock.calls).toEqual([["expand"], ["collapse"]]);
  });

  it("KEY-1.9: in a window the arrows reach every control, and none behind it", async () => {
    const { user } = draw(
      <>
        <Rows />
        <Window open>
          <button data-shortcut="add">Add</button>
          <button>Cancel</button>
        </Window>
      </>,
    );
    await waitFor(() => {
      expect(button("Add")).toHaveFocus();
    });
    await user.keyboard("{ArrowDown}");
    expect(button("Cancel")).toHaveFocus();
    await user.keyboard("{ArrowDown}{ArrowLeft}");
    expect(button("Add")).toHaveFocus();
    await user.keyboard("{End}");
    expect(button("Cancel")).toHaveFocus();
  });

  it("KEY-1.9: in a window the keys stop on every control of a row, and Home and End go to its ends", async () => {
    const { user } = draw(
      <Window open>
        <div data-row="1">
          <button>Tick</button>
          <button data-row-main>Milk</button>
        </div>
        <button>Cancel</button>
      </Window>,
    );
    await waitFor(() => {
      expect(button("Tick")).toHaveFocus();
    });
    for (const [key, name] of [
      ["{ArrowDown}", "Milk"],
      ["{ArrowDown}", "Cancel"],
      ["{Home}", "Tick"],
      ["{End}", "Cancel"],
    ] as const) {
      await user.keyboard(key);
      expect(button(name), `after ${key}`).toHaveFocus();
    }
  });

  it("KEY-1.2: on a page without rows Home and End go to the ends of its controls", async () => {
    const { user } = draw(
      <>
        <button>First</button>
        <button>Last</button>
      </>,
    );
    await user.keyboard("{End}");
    expect(button("Last")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(button("First")).toHaveFocus();
  });

  it("KEY-1.9: passing a group of choices does not choose; Space does", async () => {
    const { user } = draw(
      <>
        <button>Before</button>
        <label>
          <input type="radio" name="r" defaultChecked /> Light
        </label>
        <label>
          <input type="radio" name="r" /> Dark
        </label>
        <button>After</button>
      </>,
    );
    const [light, dark] = screen.getAllByRole("radio");
    button("Before").focus();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(dark).toHaveFocus();
    expect(light).toBeChecked();
    await user.keyboard("{ArrowDown}");
    expect(button("After")).toHaveFocus();
    expect(light).toBeChecked();
    await user.keyboard("{ArrowUp} ");
    expect(dark).toBeChecked();
  });

  it("KEY-1.9: passing the library's group of choices, or its last one, does not choose", async () => {
    const { user } = draw(
      <>
        <RadioGroup defaultValue="light">
          <Radio.Root value="light" />
          <Radio.Root value="dark" />
        </RadioGroup>
        <input type="radio" aria-label="Last" />
      </>,
    );
    const [light, dark, last] = screen.getAllByRole("radio");
    light?.focus();
    await user.keyboard("{ArrowDown}");
    expect(dark).toHaveFocus();
    expect(light).toBeChecked();
    await user.keyboard("{ArrowDown}");
    expect(last).toHaveFocus();
    expect(left("ArrowDown")).toBe(false);
  });

  it.each([
    [
      "a text",
      <input key="1" defaultValue="ab" />,
      "{ArrowDown}",
      "{ArrowLeft}",
    ],
    [
      "a number, at its end",
      <input key="1" inputMode="decimal" defaultValue="12" />,
      "{ArrowRight}",
      "{ArrowLeft}",
    ],
    [
      "a number, at its end with End",
      <input key="1" inputMode="decimal" defaultValue="12" />,
      "{ArrowRight}",
      "{End}",
    ],
    [
      "a text, also at its end",
      <input key="1" defaultValue="ab" />,
      "{ArrowDown}",
      "{ArrowRight}",
    ],
    [
      "a longer text, at its end",
      <textarea key="1" defaultValue="ab" />,
      "{ArrowDown}",
      "{ArrowUp}",
    ],
  ])(
    "KEY-1.9: %s lets one arrow go and keeps another",
    async (_name, field, goes, stays) => {
      const { user } = draw(
        <>
          <button>Before</button>
          {field}
          <button>After</button>
        </>,
      );
      const control = button("Before").nextElementSibling as HTMLElement;
      control.focus();
      if ("setSelectionRange" in control)
        (control as HTMLInputElement).setSelectionRange(2, 2);
      await user.keyboard(stays);
      expect(control).toHaveFocus();
      if ("setSelectionRange" in control)
        (control as HTMLInputElement).setSelectionRange(2, 2);
      await user.keyboard(goes);
      expect(button("After")).toHaveFocus();
    },
  );

  it("KEY-1.9: a held arrow stops at the end of a number, and Shift there opens nothing", async () => {
    const expand = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="expand-all" onClick={expand}>
          Expand all
        </button>
        <button>Before</button>
        <input inputMode="decimal" defaultValue="12" />
        <button>After</button>
      </>,
    );
    const field = screen.getByRole<HTMLInputElement>("textbox");
    field.focus();
    field.setSelectionRange(2, 2);
    hold("ArrowRight", "ArrowRight");
    expect(field).toHaveFocus();
    left("k");
    expect(field).toHaveFocus();
    // With all of it selected ← goes to its start.
    field.setSelectionRange(0, 2);
    left("ArrowLeft");
    expect(field).toHaveFocus();
    field.setSelectionRange(2, 2);
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(expand).not.toHaveBeenCalled();
  });

  it("KEY-1.9: passing a list of choices chooses nothing", () => {
    draw(
      <>
        <button>Before</button>
        <select>
          <option>One</option>
          <option>Two</option>
        </select>
      </>,
    );
    const choices = screen.getByRole("combobox");
    choices.focus();
    // The browser changes the choice unless the press is prevented, also where
    // there is nothing further on.
    expect(fireEvent.keyDown(choices, { key: "ArrowDown" })).toBe(false);
    expect(choices).toHaveFocus();
    expect(fireEvent.keyDown(choices, { key: "ArrowUp" })).toBe(false);
    expect(button("Before")).toHaveFocus();
    choices.focus();
    left("ArrowLeft");
    expect(button("Before")).toHaveFocus();
  });

  it("KEY-1.9: a key sent to the page itself, with no control, is nobody's", () => {
    draw(<p>Nothing to press</p>);
    expect(fireEvent.keyDown(document, { key: "ArrowDown" })).toBe(true);
  });

  it("KEY-1.9: an open list of choices keeps the arrows, and Alt opens it", () => {
    draw(
      <>
        <button>Before</button>
        <select>
          <option>One</option>
        </select>
      </>,
    );
    const choices = screen.getByRole("combobox");
    choices.focus();
    expect(fireEvent.keyDown(choices, { key: "ArrowDown", altKey: true })).toBe(
      true,
    );
    vi.spyOn(choices, "matches").mockImplementation(
      (selector) =>
        selector === ":is(:open)" ||
        Element.prototype.matches.call(choices, selector),
    );
    expect(fireEvent.keyDown(choices, { key: "ArrowUp" })).toBe(true);
    expect(choices).toHaveFocus();
  });

  it("KEY-1.9: an open list of suggestions keeps ↑ and ↓", async () => {
    const { user } = draw(
      <>
        <input aria-expanded="true" role="combobox" aria-controls="x" />
        <button>After</button>
      </>,
    );
    screen.getByRole("combobox").focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("combobox")).toHaveFocus();
  });
});

describe("Esc", () => {
  it("KEY-1.6: it goes one level back at a time: the window, the field, the page", async () => {
    const back = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <div data-row="1">
          <button data-row-main>Milk</button>
          <input aria-label="Quantity" />
        </div>
        <input aria-label="Name" />
        <Window>
          <button>Cancel</button>
        </Window>
      </>,
    );
    screen.getByLabelText("Quantity").focus();
    await user.keyboard("{Escape}");
    expect(button("Milk")).toHaveFocus();
    screen.getByLabelText("Name").focus();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("main")).toHaveFocus();
    await user.keyboard("n");
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(back).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(back).toHaveBeenCalledOnce();
  });

  it("KEY-1.6: a step inside a window goes back before the window closes", async () => {
    const back = vi.fn();
    const { user } = draw(
      <Window open>
        <button data-shortcut="back" onClick={back}>
          Back to the form
        </button>
      </Window>,
    );
    await waitFor(() => {
      expect(button("Back to the form")).toHaveFocus();
    });
    await user.keyboard("{Escape>}");
    hold("Escape", "Escape");
    expect(back).toHaveBeenCalledOnce();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(back).toHaveBeenCalledOnce();
  });

  it("KEY-1.6: the second Esc of a quick pair does not leave the page while the window fades out", () => {
    const back = vi.fn();
    draw(
      <>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <div role="dialog" data-closed="" />
      </>,
    );
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    expect(back).not.toHaveBeenCalled();
  });

  it("KEY-1.7: a click back that asks, asks for Esc too", async () => {
    function Asking() {
      const [asked, setAsked] = useState(false);
      return asked ? (
        <p>Discard the changes?</p>
      ) : (
        <button
          data-shortcut="back"
          onClick={() => {
            setAsked(true);
          }}
        >
          Back
        </button>
      );
    }
    const { user } = draw(<Asking />);
    await user.keyboard("{Escape}");
    expect(screen.getByText("Discard the changes?")).toBeInTheDocument();
  });
});

describe("a way out pressed while a change is saved", () => {
  // Drawn like the list's header: ← is off while a change holds the screen.
  function Saving({
    children,
    meta,
  }: {
    children?: ReactNode;
    meta?: Record<string, boolean>;
  }) {
    const answers = useRef<((ok: boolean) => void)[]>([]);
    const save = useMutation({
      ...(meta && { meta }),
      mutationFn: () =>
        new Promise<void>((resolve, reject) => {
          answers.current.push((ok) => {
            if (ok) resolve();
            else reject(new Error("refused"));
          });
        }),
    });
    const busy = useIsMutating({ predicate: holdsScreen }) > 0;
    const off = (event: { preventDefault: () => void }) => {
      if (busy) event.preventDefault();
    };
    return (
      <>
        <Link
          to="/"
          data-shortcut="back"
          aria-disabled={busy || undefined}
          onClick={off}
        >
          Back
        </Link>
        <Link
          to="/lists/1/add"
          data-shortcut="browse"
          aria-disabled={busy || undefined}
          onClick={off}
        >
          Catalog
        </Link>
        <button
          onClick={() => {
            save.mutate();
          }}
        >
          Save
        </button>
        <button onClick={() => answers.current.shift()?.(true)}>Saved</button>
        <button onClick={() => answers.current.shift()?.(false)}>
          Refused
        </button>
        <p>{busy ? "Saving" : "Idle"}</p>
        {children}
      </>
    );
  }
  // A click by the page itself: a real one is a person's and drops the key.
  const click = (name: string) => {
    act(() => {
      screen.getByText(name).click();
    });
  };
  const start = async () => {
    click("Save");
    expect(await screen.findByText("Saving")).toBeInTheDocument();
  };
  const end = async (how: "Saved" | "Refused") => {
    click(how);
    expect(await screen.findByText("Idle")).toBeInTheDocument();
  };

  it.each([
    ["{Escape}", "/"],
    ["gc", "/catalog"],
    ["c", "/lists/1/add"],
    ["{Escape}gu", "/units"],
    ["{Escape}{ArrowDown}", "/"],
  ])("KEY-1.10: %s opens %s once the change is saved", async (keys, path) => {
    const { router, user } = draw(<Saving />);
    await start();
    await user.keyboard(keys);
    expect(router.state.location.pathname).toBe("/lists/1");
    await end("Saved");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(path);
    });
  });

  it("KEY-1.10: it waits for every change", async () => {
    const { router, user } = draw(<Saving />);
    await start();
    click("Save");
    await user.keyboard("{Escape}");
    click("Saved");
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.getByText("Saving")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/lists/1");
    await end("Saved");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("KEY-1.10: a change that failed keeps the screen, and the next key works again", async () => {
    const { router, user } = draw(<Saving />);
    await start();
    await user.keyboard("{Escape}");
    await end("Refused");
    expect(router.state.location.pathname).toBe("/lists/1");
    // The key does not come back with the next change.
    await start();
    await end("Saved");
    expect(router.state.location.pathname).toBe("/lists/1");
    await start();
    await user.keyboard("{Escape}");
    await end("Saved");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
  });

  it("KEY-1.10: a change that lets the screen go does not hold the key", async () => {
    const { router, user } = draw(<Saving meta={{ mayLeave: true }} />);
    click("Save");
    await user.keyboard("{Escape}");
    expect(router.state.location.pathname).toBe("/");
  });

  it("KEY-1.10: a change that opens the next page itself drops it", async () => {
    const { router, user } = draw(<Saving meta={{ leaves: true }} />);
    await start();
    await user.keyboard("{Escape}gc");
    await end("Saved");
    expect(router.state.location.pathname).toBe("/lists/1");
  });

  it("KEY-1.10: a click drops it", async () => {
    const { router, user } = draw(<Saving />);
    await start();
    await user.keyboard("{Escape}");
    await user.click(screen.getByText("Saving"));
    await end("Saved");
    expect(router.state.location.pathname).toBe("/lists/1");
  });

  it("KEY-1.10: a window opened meanwhile drops it", async () => {
    const { router, user } = draw(
      <Saving>
        <Window>
          <button>Cancel</button>
        </Window>
      </Saving>,
    );
    await start();
    await user.keyboard("{Escape}n");
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    click("Saved");
    await waitFor(() => {
      expect(screen.getByText("Idle")).toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe("/lists/1");
  });

  it("KEY-1.10: a field being typed in drops it", async () => {
    const { router, user } = draw(
      <Saving>
        <input data-shortcut="add" aria-label="Add an item" />
      </Saving>,
    );
    await start();
    await user.keyboard("{Escape}amilk");
    await end("Saved");
    expect(router.state.location.pathname).toBe("/lists/1");
    expect(screen.getByLabelText("Add an item")).toHaveValue("milk");
  });

  it("KEY-1.10: a save that opened another page itself wins", async () => {
    const { router, user } = draw(<Saving />);
    await start();
    await user.keyboard("{Escape}");
    await act(() => router.navigate("/lists/2"));
    await end("Saved");
    expect(router.state.location.pathname).toBe("/lists/2");
  });
});

describe("shortcuts", () => {
  it("KEY-1.9: a control with a shortcut and data-stop is a stop of the arrows too", async () => {
    const { user } = draw(
      <>
        <button data-shortcut="create">New</button>
        <button data-shortcut="password" data-stop>
          Change password
        </button>
      </>,
    );
    await user.keyboard("{ArrowDown}");
    expect(button("Change password")).toHaveFocus();
  });

  it("KEY-2.10: T is text in a field, nothing in an open menu, and Templates after G", async () => {
    const { router, user } = draw(
      <>
        <input aria-label="Name" />
        <Rows />
      </>,
    );
    const dark = () => document.documentElement.classList.contains("dark");
    screen.getByLabelText("Name").focus();
    await user.keyboard("t");
    expect(dark()).toBe(false);
    await user.keyboard("{Escape}{Home}m");
    await screen.findByRole("menu");
    await user.keyboard("t");
    expect(dark()).toBe(false);
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    await user.keyboard("gt");
    expect(router.state.location.pathname).toBe("/templates");
    expect(dark()).toBe(false);
  });

  it("KEY-2.1: a shortcut clicks its control, and does nothing while it is off", async () => {
    const add = vi.fn();
    const browse = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="create" onClick={add}>
          New
        </button>
        <button data-shortcut="browse" disabled onClick={browse}>
          Catalog
        </button>
        <input data-shortcut="search" aria-label="Search" />
      </>,
    );
    await user.keyboard("nc");
    expect(add).toHaveBeenCalledOnce();
    expect(browse).not.toHaveBeenCalled();
    await user.keyboard("/");
    expect(screen.getByLabelText("Search")).toHaveFocus();
    expect(screen.getByLabelText("Search")).toHaveValue("");
  });

  it("KEY-2.1: a key that did something is not the browser's too, and one with nothing to do is", async () => {
    draw(
      <>
        <button data-shortcut="create">New</button>
        <div data-row="1">
          <button data-row-main aria-expanded="false">
            Dairy
          </button>
        </div>
        <div data-row="2">
          <a data-row-main href="#groceries">
            Groceries
          </a>
        </div>
        <div data-row="3">
          <input type="checkbox" data-row-main />
        </div>
        <Rows />
        <input aria-label="Name" />
      </>,
    );
    for (const key of ["g", "l", "n", "f"])
      expect(left(key, document.body), key).toBe(false);
    // Firefox searches the page with /, and the page has no search.
    expect(left("/", document.body)).toBe(true);
    button("Dairy").focus();
    expect(left("ArrowRight")).toBe(false);
    screen.getByRole("link").focus();
    expect(left(" ")).toBe(false);
    screen.getByRole("checkbox").focus();
    expect(left("Enter")).toBe(false);
    screen.getByLabelText("Name").focus();
    expect(left("Escape")).toBe(false);
    button("Milk").focus();
    // A page wider than the screen scrolls.
    expect(left("ArrowRight")).toBe(true);
    expect(left("Enter")).toBe(true);
    expect(left(" ")).toBe(false);
    // Letting Space go would click the row the focus is on now.
    expect(fireEvent.keyUp(button("Bread"), { key: " ", code: " " })).toBe(
      false,
    );
    button("Tick Bread").focus();
    expect(left(" ")).toBe(true);
    expect(fireEvent.keyUp(button("Tick Bread"), { key: " ", code: " " })).toBe(
      true,
    );
    button("Bread").focus();
    expect(left("m")).toBe(false);
    await screen.findByRole("menu");
  });

  it("KEY-1.9: Enter on a row that is a checkbox ticks it", async () => {
    const { user } = draw(
      <div data-row="1">
        <input type="checkbox" data-row-main />
      </div>,
    );
    await user.keyboard("{ArrowDown}{Enter}");
    expect(screen.getByRole("checkbox")).toBeChecked();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("checkbox")).toBeChecked();
  });

  it("KEY-2.2: a letter runs the row's action from any of its controls", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    button("Tick Milk").focus();
    await user.keyboard("d");
    expect(ran.mock.calls).toEqual([["delete Milk, from Milk"]]);
  });

  it("KEY-2.2: M on a row without actions opens nothing", () => {
    draw(
      <div data-row="1">
        <button data-row-main>Milk</button>
      </div>,
    );
    button("Milk").focus();
    expect(left("m")).toBe(true);
  });

  it("KEY-2.2: letters run the row's actions, and do nothing while one is off", async () => {
    const ran = vi.fn();
    const deletePage = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="delete" onClick={deletePage}>
          Delete the list
        </button>
        <Rows ran={ran} />
      </>,
    );
    await user.keyboard("{ArrowDown}d");
    expect(ran.mock.calls).toEqual([["delete Milk, from Milk"]]);
    expect(deletePage).not.toHaveBeenCalled();
  });

  it("KEY-2.1: a row's action that is off is not the page's instead", async () => {
    const ran = vi.fn();
    const deletePage = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="delete" onClick={deletePage}>
          Delete the list
        </button>
        <Rows ran={ran} off />
      </>,
    );
    await user.keyboard("{ArrowDown}d");
    expect(ran).not.toHaveBeenCalled();
    expect(deletePage).not.toHaveBeenCalled();
  });

  it("KEY-2.2, KEY-2.4: M lists the row's actions, and a letter chooses one", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    await user.keyboard("{ArrowDown}m");
    const entry = await screen.findByRole("menuitem", { name: "Remove" });
    expect(entry).toHaveAttribute("aria-keyshortcuts", "D");
    await user.keyboard("d");
    await waitFor(() => {
      expect(ran.mock.calls).toEqual([["delete Milk, from Milk"]]);
    });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button("Milk")).toHaveFocus();

    await user.keyboard("m");
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    expect(ran).toHaveBeenCalledOnce();
  });

  it("KEY-1.6: Esc closes only the menu over a window, also before the focus reaches it", async () => {
    const { user } = draw(
      <Window open>
        <Rows />
      </Window>,
    );
    const row = button("Milk");
    act(() => {
      row.focus();
    });
    await user.keyboard("m");
    const menu = await screen.findByRole("menu");
    left("Escape", row);
    await waitFor(() => {
      expect(menu).not.toBeInTheDocument();
    });
    expect(screen.getByRole("alertdialog")).toHaveAttribute("data-open");
    expect(row).toHaveFocus();
  });

  it("KEY-2.2: Esc closes the row's menu and leaves the focus on the row", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    await user.keyboard("{ArrowDown}{ArrowDown}m");
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    expect(button("Bread")).toHaveFocus();
    expect(ran).not.toHaveBeenCalled();
  });

  it("KEY-1.8: after a check the focus is on the next row, else the previous, else the page", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    await user.keyboard("{ArrowDown}{ArrowDown} ");
    expect(button("Eggs")).toHaveFocus();
    await user.keyboard(" ");
    expect(button("Milk")).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("main")).toHaveFocus();
    expect(ran.mock.calls).toEqual([
      ["check Bread"],
      ["check Eggs"],
      ["check Milk"],
    ]);
  });

  it("KEY-2.2: Space opens a row that is a link", async () => {
    const open = vi.fn((event: React.MouseEvent) => {
      event.preventDefault();
    });
    const { user } = draw(
      <div data-row="1">
        <a data-row-main href="/lists/1" onClick={open}>
          Groceries
        </a>
      </div>,
    );
    await user.keyboard("{ArrowDown} ");
    expect(open).toHaveBeenCalledOnce();
  });

  it("KEY-2.3, KEY-2.4: a letter reaches into the screen's closed menu, and chooses in it once open", async () => {
    const rename = vi.fn();
    const { user } = draw(
      <DropdownMenu>
        <DropdownMenuTrigger data-shortcut="screen-menu">
          Actions
        </DropdownMenuTrigger>
        <DropdownMenuContent keepMounted data-screen-menu>
          <DropdownMenuItem shortcut="rename" onClick={rename}>
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem shortcut="delete" disabled onClick={rename}>
            Delete
          </DropdownMenuItem>
          <DropdownMenuItem>Download</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.keyboard("d");
    expect(rename).not.toHaveBeenCalled();
    await user.keyboard("r");
    expect(rename).toHaveBeenCalledOnce();
    await user.keyboard("{Shift>}m{/Shift}");
    const entry = await screen.findByRole("menuitem", { name: "Rename" });
    await waitFor(() => {
      expect(entry).toHaveFocus();
    });
    // The menu moves by itself, also to an entry that is off.
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Download" })).toHaveFocus();
    await user.keyboard("{Home}");
    // Neither → nor the letter of an entry that is off goes to another entry,
    // and F draws nothing, as the entries show their letters.
    await user.keyboard("{ArrowRight}df");
    expect(screen.getByRole("menuitem", { name: "Rename" })).toHaveFocus();
    expect(screen.queryByTestId("shortcut-labels")).not.toBeInTheDocument();
    await user.keyboard("r");
    expect(rename).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
  });

  it("KEY-2.5: a field keeps its letters", async () => {
    const add = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="create" onClick={add}>
          New
        </button>
        <input aria-label="Name" />
      </>,
    );
    await user.click(screen.getByLabelText("Name"));
    await user.keyboard("gjn /?");
    expect(screen.getByLabelText("Name")).toHaveValue("gjn /?");
    expect(add).not.toHaveBeenCalled();
    await user.keyboard("{Escape}n");
    expect(add).toHaveBeenCalledOnce();
  });

  it("KEY-2.6: a letter works on a Ukrainian layout", () => {
    const add = vi.fn();
    draw(
      <button data-shortcut="create" onClick={add}>
        New
      </button>,
    );
    fireEvent.keyDown(document.body, { key: "т", code: "KeyN" });
    expect(add).toHaveBeenCalledOnce();
  });

  it.each(["ctrlKey", "altKey", "metaKey"])(
    "KEY-2.7: a press with %s is the browser's",
    (modifier) => {
      const add = vi.fn();
      draw(
        <>
          <button data-shortcut="create" onClick={add}>
            New
          </button>
          <Rows />
        </>,
      );
      for (const press of [
        { key: "n", code: "KeyN" },
        { key: "ArrowDown", code: "ArrowDown" },
      ])
        // false: a listener called preventDefault.
        expect(
          fireEvent.keyDown(document.body, { ...press, [modifier]: true }),
        ).toBe(true);
      expect(add).not.toHaveBeenCalled();
      expect(document.body).toHaveFocus();
    },
  );
});

it("KEY-4.1: after F6 the arrows reach the message's action and Close, and Esc closes only the message", async () => {
  const back = vi.fn();
  const undo = vi.fn();
  const { user } = draw(
    <>
      <button data-shortcut="back" onClick={back}>
        Back
      </button>
      <div data-row="1">
        <button data-row-main>Milk</button>
      </div>
      <Toasts />
    </>,
  );
  const show = () => {
    act(() => {
      toastManager.add({
        description: "Removed Bread",
        actionProps: { children: "Undo", onClick: undo },
      });
      button("Milk").focus();
    });
  };
  show();
  await user.keyboard("{F6}{ArrowDown}");
  expect(button("Undo")).toHaveFocus();
  // Held, it undoes once.
  expect(left("Enter")).toBe(true);
  expect(hold("Enter", "Enter")).toBe(false);
  await user.keyboard("{ArrowDown}");
  expect(button("Close")).toHaveFocus();
  await user.keyboard("{ArrowUp}{Enter}");
  expect(undo).toHaveBeenCalledOnce();
  await user.keyboard("{Escape}");
  await waitFor(() => {
    expect(screen.queryByText("Removed Bread")).not.toBeInTheDocument();
  });

  show();
  await user.keyboard("{F6}{Escape}");
  await waitFor(() => {
    expect(screen.queryByText("Removed Bread")).not.toBeInTheDocument();
  });
  expect(button("Milk")).toHaveFocus();

  act(() => {
    toastManager.add({ description: "Saved" });
  });
  await user.keyboard("{F6}");
  expect(left("Escape")).toBe(false);
  await waitFor(() => {
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
  expect(back).not.toHaveBeenCalled();
});

it("KEY-2.3, KEY-4.1: with a window open, Z and F6 still reach the message, and Esc closes only it", async () => {
  const undo = vi.fn();
  const { user } = draw(
    <>
      <Window open>
        <button>Inside</button>
      </Window>
      <Toasts />
    </>,
  );
  const show = () => {
    act(() => {
      toastManager.add({
        description: "Removed Bread",
        actionProps: { children: "Undo", onClick: undo },
      });
    });
  };
  const gone = () =>
    waitFor(() => {
      expect(screen.queryByText("Removed Bread")).not.toBeInTheDocument();
    });
  const named = (name: string) =>
    screen.getByRole("button", { name, hidden: true });
  await waitFor(() => {
    expect(button("Inside")).toHaveFocus();
  });
  show();
  await user.keyboard("z");
  expect(undo).toHaveBeenCalledOnce();

  await user.keyboard("{F6}{ArrowDown}");
  expect(named("Undo")).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(named("Close")).toHaveFocus();
  await user.keyboard("{Escape}");
  await gone();
  expect(screen.getByRole("alertdialog")).toHaveAttribute("data-open");
});

describe("the help", () => {
  afterEach(() => {
    storeShortcutsChoice("on");
  });

  const labels = () => screen.queryByTestId("shortcut-labels");
  const labelled = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.keyboard("f");
    return screen.findByTestId("shortcut-labels");
  };

  it("KEY-3.1: ? opens a window with the shortcuts the screen has, in sections", async () => {
    const { user } = draw(
      <>
        <button data-shortcut="create">New</button>
        <Rows />
      </>,
    );
    await user.keyboard("{ArrowDown}");
    expect(left("?")).toBe(false);
    const help = await screen.findByRole("dialog", {
      name: "Keyboard shortcuts",
    });
    expect(
      within(help)
        .getAllByRole("heading", { level: 3 })
        .map((one) => one.textContent),
    ).toEqual(["Screens", "Moving around", "A row", "This screen", "Help"]);
    const listed = within(help)
      .getAllByRole("term")
      .map((one) => one.textContent);
    const has = ["check", "row-menu", "delete", "create"];
    for (const [id, { label, section }] of Object.entries(shortcuts))
      // Contacts are only for an account, and nobody is logged in here.
      expect(listed.includes(i18n._(label)), id).toBe(
        id !== "go-contacts" && (section !== "here" || has.includes(id)),
      );
    expect(help).toHaveTextContent("ListsGL");
    expect(help).toHaveTextContent("Expand allShift→");
    expect(help).toHaveTextContent("To the cart, or backSpace");

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(help).not.toBeInTheDocument();
    });
    expect(button("Milk")).toHaveFocus();
  });

  it.each([
    ["title", { title: msg`Units` }, "Units"],
    ["name", { title: msg`Units`, name: msg`Template` }, "Template"],
  ])(
    "KEY-3.1: the screen's section has its route's %s, and one with no shortcuts is left out",
    async (_what, handle, name) => {
      const { user } = draw(
        <button data-shortcut="search">Search</button>,
        "/units",
        null,
        handle,
      );
      await user.keyboard("?");
      const help = await screen.findByRole("dialog");
      expect(
        within(help)
          .getAllByRole("heading", { level: 3 })
          .map((one) => one.textContent),
      ).toEqual(["Screens", "Moving around", name, "Help"]);
    },
  );

  it("KEY-3.2: F shows the keys on the visible controls and on the row", async () => {
    const { user } = draw(
      <>
        <a href="/" data-shortcut="go-lists">
          Lists
        </a>
        <button data-shortcut="create">New</button>
        <button data-shortcut="browse" disabled>
          Catalog
        </button>
        <div hidden>
          <button data-shortcut="rename">Rename</button>
        </div>
        <Rows />
      </>,
    );
    expect(await labelled(user)).toHaveTextContent(/^GLN$/);
    await user.keyboard("{ArrowDown}");
    expect(await labelled(user)).toHaveTextContent(/^GLNSpaceDM$/);
  });

  it("KEY-3.2: the labels follow a page that changes under them", async () => {
    const { user } = draw(
      <>
        <button data-shortcut="create">New</button>
        <button data-shortcut="back" aria-disabled="true">
          Back
        </button>
      </>,
    );
    await user.keyboard("f");
    const labels = await screen.findByTestId("shortcut-labels");
    expect(labels).toHaveTextContent(/^N$/);
    button("Back").removeAttribute("aria-disabled");
    await waitFor(() => {
      expect(labels).toHaveTextContent(/^NEsc$/);
    });
  });

  it("KEY-3.2: the next key takes them away and works, Esc and F only take them away", async () => {
    const add = vi.fn();
    const back = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="create" onClick={add}>
          New
        </button>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
      </>,
    );
    await labelled(user);
    await user.keyboard("n");
    expect(labels()).not.toBeInTheDocument();
    expect(add).toHaveBeenCalledOnce();

    await labelled(user);
    await user.keyboard("{f>}");
    expect(labels()).not.toBeInTheDocument();
    hold("f", "KeyF");
    expect(labels()).not.toBeInTheDocument();
    await user.keyboard("{/f}");

    await labelled(user);
    await user.keyboard("{Escape}");
    expect(labels()).not.toBeInTheDocument();
    expect(back).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(back).toHaveBeenCalledOnce();
  });

  it.each(["pointerDown", "scroll"] as const)(
    "KEY-3.2: %s takes them away",
    async (event) => {
      const { user } = draw(<button data-shortcut="create">New</button>);
      await labelled(user);
      fireEvent[event](button("New"));
      expect(labels()).not.toBeInTheDocument();
    },
  );

  it("KEY-3.2: F in a window without shortcuts takes no key of its own", async () => {
    const { user } = draw(
      <Window>
        <button>Save</button>
      </Window>,
    );
    // The first press loads what F draws.
    await labelled(user);
    await user.keyboard("n");
    const dialog = await screen.findByRole("alertdialog");
    await user.keyboard("f{Escape}");
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument();
    });
  });

  it("KEY-3.1: ? does nothing while another window is open", async () => {
    draw(
      <Window open>
        <button>Cancel</button>
      </Window>,
    );
    await waitFor(() => {
      expect(button("Cancel")).toHaveFocus();
    });
    expect(left("?")).toBe(true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("KEY-3.3, KEY-3.4: turned off, only the keys that are not letters work", async () => {
    storeShortcutsChoice("off");
    const add = vi.fn();
    const back = vi.fn();
    const ran = vi.fn();
    const { router, user } = draw(
      <>
        <button data-shortcut="create" onClick={add}>
          New
        </button>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <Rows ran={ran} />
        <button data-shortcut="undo">Undo</button>
      </>,
    );
    await user.keyboard("njm?fga");
    expect(button("Milk")).not.toHaveFocus();
    expect(labels()).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/lists/1");
    expect(add).not.toHaveBeenCalled();
    expect(left("n", document.body)).toBe(true);

    await user.keyboard("{Home}");
    expect(button("Milk")).toHaveFocus();
    await user.keyboard("{Enter} ");
    expect(ran.mock.calls).toEqual([["open Milk"], ["check Milk"]]);
    expect(button("Bread")).toHaveFocus();
    await user.keyboard("{End}{ArrowDown}{ArrowDown}");
    expect(button("Undo")).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(back).toHaveBeenCalledOnce();
  });

  it("KEY-3.3: turned off, a menu's entry names no letter", async () => {
    storeShortcutsChoice("off");
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem shortcut="rename">Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const entry = await screen.findByRole("menuitem", { name: "Rename" });
    expect(entry).toHaveTextContent(/^Rename$/);
    expect(entry).not.toHaveAttribute("aria-keyshortcuts");
  });
});

describe("one press, one action", () => {
  it("a held key acts once, also when a window opens under it", async () => {
    const inside = vi.fn();
    const { user } = draw(
      <Window>
        <input data-shortcut="create" aria-label="Name" onClick={inside} />
      </Window>,
    );
    await user.keyboard("{n>}");
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveFocus();
    });
    // false: the letter does not reach the field.
    expect(hold("n", "KeyN")).toBe(false);
    await user.keyboard("{/n}n");
    expect(screen.getByLabelText("Name")).toHaveValue("n");
  });

  it("a held Esc closes the window and does not leave the page too", async () => {
    const back = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="back" onClick={back}>
          Back
        </button>
        <Window open>
          <button>Cancel</button>
        </Window>
      </>,
    );
    await waitFor(() => {
      expect(button("Cancel")).toHaveFocus();
    });
    await user.keyboard("{Escape>}");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    hold("Escape", "Escape");
    expect(back).not.toHaveBeenCalled();
  });

  it("a letter pressed while a window opens or closes is not the page's", async () => {
    const add = vi.fn();
    const { user } = draw(
      <>
        <button data-shortcut="add" onClick={add}>
          Add
        </button>
        <Window>
          <button>Cancel</button>
        </Window>
      </>,
    );
    fireEvent.keyDown(document.body, { key: "n", code: "KeyN" });
    fireEvent.keyDown(document.body, { key: "a", code: "KeyA" });
    expect(add).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(button("Cancel")).toHaveFocus();
    });
    const inside = button("Cancel");
    // Closing: Base UI marks it, and takes it away once it has faded out.
    inside.closest("[data-open]")?.setAttribute("data-closed", "");
    inside.closest("[data-open]")?.removeAttribute("data-open");
    expect(left("a", inside)).toBe(true);
    expect(add).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
  });

  it.each(["Enter", " "])(
    "%j on a button behind a window just opened does nothing",
    (key) => {
      const print = vi.fn();
      draw(
        <>
          <button onKeyDown={print}>Print</button>
          <Window>
            <button>Cancel</button>
          </Window>
        </>,
      );
      button("Print").focus();
      fireEvent.keyDown(button("Print"), { key: "n", code: "KeyN" });
      print.mockClear();
      expect(left(key, screen.getByText("Print"))).toBe(false);
      expect(print).not.toHaveBeenCalled();
    },
  );

  it("a held Space goes on scrolling the page and typing in a field", () => {
    draw(<input aria-label="Name" />);
    screen.getByRole("main").focus();
    expect(left(" ")).toBe(true);
    expect(hold(" ", " ")).toBe(true);
    screen.getByLabelText("Name").focus();
    expect(left(" ")).toBe(true);
    expect(hold(" ", " ")).toBe(true);
  });

  it("Space on a control of its own is that control's only", async () => {
    const ran = vi.fn();
    const { user } = draw(<Rows ran={ran} />);
    button("Tick Milk").focus();
    await user.keyboard(" ");
    expect(ran.mock.calls).toEqual([["tick Milk"]]);
  });
});
