// Purpose: lets a page ask the person before they leave it.
// Logic: the shell owns the app's only blocker (React Router allows one), so
// the page tells it through a context whether it wants to ask. A page that
// is not under the shell never asks. The shell reads the answer at the
// moment of the navigation. A change of only the search string or the hash
// is not leaving the page and never asks.
// Exports:
// - `LeaveQuestionContext`: what the shell provides to its pages.
// - `useLeaveQuestion`: the page's side: `{ asking, stay, leave, release }`.

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import type { Blocker } from "react-router";

type LeaveQuestionShell = {
  // Tells the shell whether the page wants to ask; the shell reads it at the
  // moment of a navigation.
  want: (on: boolean) => void;
  // Whether the navigation held now was held by a running save, not a question.
  saving: () => boolean;
  blocker: Blocker;
};

const idle: Blocker = {
  state: "unblocked",
  reset: undefined,
  proceed: undefined,
  location: undefined,
};

export const LeaveQuestionContext = createContext<LeaveQuestionShell>({
  want: () => undefined,
  saving: () => false,
  blocker: idle,
});

// `release()` holds until the page unmounts or `active` goes off and on
// again; nothing else turns the question back on. A page calls it only after
// what it asked about is done (a successful add), right before it navigates.
export function useLeaveQuestion(active: boolean) {
  const { want, saving, blocker } = useContext(LeaveQuestionContext);
  const blocked = blocker.state === "blocked";
  // The router throws on a second proceed of the same held move.
  const left = useRef(false);

  // Layout, so the shell sees it in the commit; the cleanup runs when the
  // page goes away or `active` turns off.
  useLayoutEffect(() => {
    want(active);
    return () => {
      want(false);
    };
  }, [active, want]);
  useEffect(() => {
    if (!blocked) left.current = false;
  }, [blocked]);
  // The question went away while it was asked: the person stays, nothing
  // is left held (the page's reason to ask is gone, so it cannot answer).
  useEffect(() => {
    if (!active && blocked && !saving()) blocker.reset();
  }, [active, blocked, saving, blocker]);

  return {
    asking: active && blocked && !saving(),
    stay: () => {
      blocker.reset?.();
    },
    leave: () => {
      if (left.current || !blocker.proceed) return;
      left.current = true;
      blocker.proceed();
    },
    release: () => {
      want(false);
    },
  };
}
