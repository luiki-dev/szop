// What is tested: the calls about the account (auth.ts): what is sent, and how
// each answer is understood. The API is faked.
//
// Cases:
// - signUp:
//   - throws Better Auth's code
// - signUp with no guest session:
//   - ACC-2.7: signs in as a guest before the sign-up, so a list added later
//     has a session to join
// - resendLink:
//   - reads the code of the app's shape
// - getSession:
//   - answers null with no session and the user with one
// - ACC-3.8: getSession and the marker:
//   - an account's session sets it, a guest's does not
//   - with it, no account's session on another page opens /login?ended
//   - on the pages for people without a session it is removed
//   - without it, session_ended is no session
//   - a login with a dead cookie goes through
// - getWorkspace:
//   - counts the lists; a 401 is no workspace
//   - SHR-1.2: counts my own lists, and says whether Lists is empty
// - signIn:
//   - ACC-3.1: posts the email and password, and 200 is signed in
//   - ACC-3.2: 401 is wrong
//   - ACC-3.11: 403 EMAIL_NOT_VERIFIED is unverified
//   - 429 [Too many requests] and 500 [Internal server error] throw an
//     ApiRequestError with the status
//   - a 403 [Forbidden] INVALID_ORIGIN and a 400 [Bad request]
//     EMAIL_NOT_VERIFIED throw
//   - names the POST in the message of an error with no body
//   - asks get-session first, so a dead cookie is cleared, and posts after it
//     answers
//   - does not post when get-session fails
//   - NET-1.4: aborts after the time limit
// - signOut:
//   - ACC-3.1: posts an empty body, and 200 and 401 resolve
//   - rejects on a 500
//   - names the request when the body has no message
//   - NET-1.4: aborts after the time limit
// - verifyEmail:
//   - verified is { verified: true }
//   - a 400 [Bad request] INVALID_TOKEN, and a 401 [Unauthorized] with or
//     without a code, is refused
//   - a 500 [Internal server error], no answer and an unreadable 200 are failed
//   - a 5xx whose body says verified is still failed
//   - a spent link, 200 { verified: false }, is refused
//   - NET-1.4: the time limit is failed
// - isResetLinkDead:
//   - a link that works and a dead one are answers; the rest throws
// - resetPassword:
//   - done, a dead link and a breached password are answers; the rest throws
// - an error without a message names the request
// - an answer in an unknown shape throws
// - NET-1.4: getSession and getWorkspace abort after the time limit
// - ACC-2.11: getWorkspace throws for a converted guest

import { delay, http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { threeLists } from "../test/lists.ts";
import { server } from "../test/server.ts";
import { ApiRequestError, timeLimit, timeoutMessage } from "./client.ts";
import {
  changePassword,
  deleteGuest,
  getSession,
  getWorkspace,
  requestReset,
  resendLink,
  isResetLinkDead,
  resetPassword,
  signIn,
  signOut,
  signUp,
  updateName,
  verifyEmail,
} from "./auth.ts";

const body = {
  name: "Ania",
  email: "ania@example.com",
  password: "x".repeat(15),
};

describe("signUp", () => {
  it("throws Better Auth's code", async () => {
    server.use(
      http.post("/api/auth/sign-up/email", () =>
        HttpResponse.json(
          { code: "password_breached", message: "Leaked." },
          { status: 400 },
        ),
      ),
    );

    const error = await signUp(body).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({
      status: 400,
      code: "password_breached",
      message: "Leaked.",
    });
  });
});

describe("signUp with no guest session", () => {
  it("ACC-2.7: signs in as a guest before the sign-up, so a list added later has a session to join", async () => {
    const calls: string[] = [];
    server.use(
      http.get("/api/auth/get-session", () => {
        calls.push("get-session");
        return HttpResponse.json(null);
      }),
      http.post("/api/auth/sign-in/anonymous", () => {
        calls.push("sign-in");
        return HttpResponse.json({});
      }),
      http.post("/api/auth/sign-up/email", () => {
        calls.push("sign-up");
        return HttpResponse.json({ token: null });
      }),
    );

    await signUp(body);

    expect(calls).toEqual(["get-session", "sign-in", "sign-up"]);
  });
});

describe("resendLink", () => {
  it("reads the code of the app's shape", async () => {
    server.use(
      http.post("/api/registration/resend", () =>
        HttpResponse.json(
          { error: { code: "too_many_requests", message: "Slow down." } },
          { status: 429 },
        ),
      ),
    );

    await expect(resendLink("a@b.co")).rejects.toMatchObject({
      status: 429,
      code: "too_many_requests",
    });
  });
});

describe("getSession", () => {
  it("answers null with no session and the user with one", async () => {
    await expect(getSession()).resolves.toBeNull();
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "A", email: "a@b.co", isAnonymous: false },
        }),
      ),
    );
    await expect(getSession()).resolves.toMatchObject({ user: { name: "A" } });
  });
});

describe("ACC-3.8: getSession and the marker", () => {
  const user = (isAnonymous: boolean) => () =>
    HttpResponse.json({
      user: { name: "A", email: "a@b.co", isAnonymous },
    });
  const none = () => HttpResponse.json(null);
  const ended = () =>
    HttpResponse.json(
      { error: { code: "session_ended", message: "You were logged out" } },
      { status: 401 },
    );
  const answers = (answer: () => Response) => {
    server.use(http.get("/api/auth/get-session", answer));
  };
  const at = (pathname: string) => {
    const assign = vi.fn();
    vi.stubGlobal("location", {
      href: window.location.href,
      pathname,
      assign,
    });
    return assign;
  };
  const marker = () => localStorage.getItem("szop-account");

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("an account's session sets the marker, a guest's does not", async () => {
    answers(user(true));
    await getSession();
    expect(marker()).toBeNull();

    answers(user(false));
    await getSession();
    expect(marker()).not.toBeNull();
  });

  it.each([
    ["no session", none],
    ["session_ended", ended],
    ["a guest's session", user(true)],
  ])(
    "with the marker, %s on another page opens /login?ended",
    async (_name, answer) => {
      localStorage.setItem("szop-account", "1");
      const assign = at("/");
      answers(answer);

      await getSession();

      expect(assign).toHaveBeenCalledWith("/login?ended");
      expect(marker()).not.toBeNull();
    },
  );

  it.each([
    "/login",
    "/register",
    "/register/sent",
    "/verify",
    "/forgot-password",
    "/reset-password",
  ])("on %s no account's session removes the marker", async (pathname) => {
    const assign = at(pathname);
    for (const answer of [none, ended]) {
      localStorage.setItem("szop-account", "1");
      answers(answer);

      await expect(getSession()).resolves.toBeNull();

      expect(marker()).toBeNull();
    }
    expect(assign).not.toHaveBeenCalled();
  });

  it("without the marker, session_ended is no session", async () => {
    const assign = at("/");
    answers(ended);

    await expect(getSession()).resolves.toBeNull();

    expect(assign).not.toHaveBeenCalled();
  });

  it("a login with a dead cookie goes through", async () => {
    localStorage.setItem("szop-account", "1");
    const assign = at("/login");
    answers(ended);
    server.use(
      http.post("/api/auth/sign-in/email", () => HttpResponse.json({})),
    );

    await expect(signIn("a@b.co", "pw")).resolves.toBe("signed-in");

    expect(assign).not.toHaveBeenCalled();
  });
});

describe("getWorkspace", () => {
  it("counts the lists; a 401 is no workspace", async () => {
    server.use(
      http.get("/api/lists", () => new HttpResponse(null, { status: 401 })),
    );
    await expect(getWorkspace()).resolves.toEqual({
      lists: 0,
      hasWorkspace: false,
      empty: true,
    });
  });

  it("SHR-1.2: counts my own lists, and says whether Lists is empty", async () => {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: [{ ...threeLists[0], role: "editor" }],
          hasWorkspace: false,
        }),
      ),
    );
    await expect(getWorkspace()).resolves.toEqual({
      lists: 0,
      hasWorkspace: false,
      empty: false,
    });
  });
});

describe("signIn", () => {
  const answer = (status: number, body: unknown = {}) => {
    server.use(
      http.post("/api/auth/sign-in/email", () =>
        HttpResponse.json(body as object, { status }),
      ),
    );
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ACC-3.1: posts the email and password, and 200 is signed in", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/auth/sign-in/email", async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ token: "t" });
      }),
    );

    expect(await signIn("ania@example.com", "pw")).toBe("signed-in");
    expect(bodies).toEqual([{ email: "ania@example.com", password: "pw" }]);
  });

  it("ACC-3.2: 401 is wrong", async () => {
    answer(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid" });
    expect(await signIn("a@b.co", "pw")).toBe("wrong");
  });

  it("ACC-3.11: 403 EMAIL_NOT_VERIFIED is unverified", async () => {
    answer(403, { code: "EMAIL_NOT_VERIFIED", message: "Not verified" });
    expect(await signIn("a@b.co", "pw")).toBe("unverified");
  });

  it.each([429, 500])(
    "%i throws an ApiRequestError with the status",
    async (status) => {
      answer(status, { message: "No" });
      const error = await signIn("a@b.co", "pw").catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiRequestError);
      expect(error).toMatchObject({ status });
    },
  );

  it.each([
    [403, "INVALID_ORIGIN"],
    [400, "EMAIL_NOT_VERIFIED"],
  ])("a %i with code %s throws", async (status, code) => {
    answer(status, { code, message: "No" });
    const error = await signIn("a@b.co", "pw").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error).toMatchObject({ status, code });
  });

  it("names the POST in the message of an error with no body", async () => {
    answer(500);
    await expect(signIn("a@b.co", "pw")).rejects.toMatchObject({
      message: "POST /api/auth/sign-in/email answered 500",
    });
  });

  it("asks get-session first, so a dead cookie is cleared, and posts after it answers", async () => {
    const calls: string[] = [];
    server.use(
      http.get("/api/auth/get-session", async () => {
        await delay(20);
        calls.push("get-session");
        return HttpResponse.json(null);
      }),
      http.post("/api/auth/sign-in/email", () => {
        calls.push("sign-in");
        return HttpResponse.json({});
      }),
    );

    await signIn("a@b.co", "pw");

    expect(calls).toEqual(["get-session", "sign-in"]);
  });

  it("does not post when get-session fails", async () => {
    const posted = vi.fn();
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({ message: "down" }, { status: 500 }),
      ),
      http.post("/api/auth/sign-in/email", () => {
        posted();
        return HttpResponse.json({});
      }),
    );

    await expect(signIn("a@b.co", "pw")).rejects.toMatchObject({ status: 500 });
    expect(posted).not.toHaveBeenCalled();
  });

  it("NET-1.4: aborts after the time limit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    // Advance only once get-session has answered and the POST hangs, so
    // the deadline that fires is the POST's.
    let reached = () => {};
    const posting = new Promise<void>((resolve) => {
      reached = resolve;
    });
    server.use(
      http.post("/api/auth/sign-in/email", () => {
        reached();
        return delay("infinite");
      }),
    );
    const result = signIn("a@b.co", "pw").catch((e: unknown) => e);
    await posting;

    await vi.advanceTimersByTimeAsync(timeLimit);

    expect(await result).toEqual(new Error(timeoutMessage()));
  });
});

describe("signOut", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ACC-3.1: posts an empty body, and 200 and 401 resolve", async () => {
    for (const status of [200, 401]) {
      const bodies: unknown[] = [];
      server.use(
        http.post("/api/auth/sign-out", async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json({}, { status });
        }),
      );

      await expect(signOut()).resolves.toBeUndefined();
      expect(bodies).toEqual([{}]);
    }
  });

  it("rejects on a 500", async () => {
    server.use(
      http.post("/api/auth/sign-out", () =>
        HttpResponse.json({ message: "No" }, { status: 500 }),
      ),
    );

    await expect(signOut()).rejects.toMatchObject({ status: 500 });
  });

  it("names the request when the body has no message", async () => {
    server.use(
      http.post(
        "/api/auth/sign-out",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );

    await expect(signOut()).rejects.toMatchObject({
      message: "POST /api/auth/sign-out answered 500",
    });
  });

  it("NET-1.4: aborts after the time limit", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    server.use(http.post("/api/auth/sign-out", () => delay("infinite")));
    const result = signOut().catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(timeLimit);

    expect(await result).toEqual(new Error(timeoutMessage()));
  });
});

describe("verifyEmail", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function answer(response: () => Response | Promise<Response>) {
    server.use(http.get("/api/auth/verify-email", response));
  }

  it("verified is { verified: true }", async () => {
    answer(() => HttpResponse.json({ verified: true }));
    expect(await verifyEmail("abc")).toBe("verified");
  });

  it.each([
    [400, "INVALID_TOKEN"],
    [401, "TOKEN_EXPIRED"],
    [401, undefined],
  ])("a %i (%s) is refused", async (status, code) => {
    answer(() => HttpResponse.json({ code, message: "x" }, { status }));
    expect(await verifyEmail("abc")).toBe("refused");
  });

  it.each([
    ["a 500", () => new HttpResponse(null, { status: 500 })],
    ["no answer", () => HttpResponse.error()],
    ["an unreadable 200", () => HttpResponse.text("<html>")],
  ])("%s is failed", async (_, response) => {
    answer(response);
    expect(await verifyEmail("abc")).toBe("failed");
  });

  it("a 5xx whose body says verified is still failed", async () => {
    answer(() => HttpResponse.json({ verified: true }, { status: 500 }));
    expect(await verifyEmail("abc")).toBe("failed");
  });

  it("a spent link, 200 { verified: false }, is refused", async () => {
    answer(() => HttpResponse.json({ verified: false }));
    expect(await verifyEmail("abc")).toBe("refused");
  });

  it("NET-1.4: the time limit is failed", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    answer(() => new Promise<Response>(() => undefined));
    const result = verifyEmail("abc");

    await vi.advanceTimersByTimeAsync(timeLimit);

    expect(await result).toBe("failed");
  });
});

describe("isResetLinkDead", () => {
  const answer = (response: () => Response) => {
    server.use(http.post("/api/password/reset/check", response));
  };
  const refusal = (status: number, code: string) => () =>
    HttpResponse.json({ error: { code, message: "No" } }, { status });

  it("answers for a link that works and for a dead one", async () => {
    answer(() => new HttpResponse(null, { status: 204 }));
    await expect(isResetLinkDead("t")).resolves.toBe(false);
    answer(refusal(400, "invalid_token"));
    await expect(isResetLinkDead("t")).resolves.toBe(true);
  });

  it("throws for any other refusal", async () => {
    answer(refusal(429, "too_many_requests"));
    await expect(isResetLinkDead("t")).rejects.toMatchObject({ status: 429 });
  });
});

describe("resetPassword", () => {
  const answer = (status: number, code?: string) => {
    server.use(
      http.post("/api/password/reset", () =>
        code === undefined
          ? new HttpResponse(null, { status })
          : HttpResponse.json({ error: { code, message: "No" } }, { status }),
      ),
    );
  };

  it.each([
    ["done", 204, undefined],
    ["invalid", 400, "invalid_token"],
    ["breached", 400, "password_breached"],
  ])("answers %s", async (result, status, code) => {
    answer(status, code);
    await expect(resetPassword("t", "pw")).resolves.toBe(result);
  });

  it("throws for any other refusal", async () => {
    answer(429, "too_many_requests");
    await expect(resetPassword("t", "pw")).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe("an error without a message names the request", () => {
  const change = { currentPassword: "a", newPassword: "b" };

  it.each([
    ["POST", "/api/auth/sign-up/email", () => signUp(body)],
    ["PATCH", "/api/account", () => updateName("A")],
    ["POST", "/api/account/password", () => changePassword(change)],
    ["POST", "/api/registration/resend", () => resendLink("a@b.co")],
    ["POST", "/api/password/forgot", () => requestReset("a@b.co")],
    ["POST", "/api/password/reset/check", () => isResetLinkDead("t")],
    ["POST", "/api/password/reset", () => resetPassword("t", "pw")],
    ["DELETE", "/api/guest", () => deleteGuest()],
    ["GET", "/api/auth/get-session", () => getSession()],
    ["GET", "/api/lists", () => getWorkspace()],
  ])("%s %s", async (method, path, call) => {
    // A session, so that signUp signs in no guest first.
    server.use(
      http.all(path, () => new HttpResponse(null, { status: 500 })),
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: { name: "A", email: "a@b.co", isAnonymous: true },
        }),
      ),
    );

    await expect(call()).rejects.toMatchObject({
      message: `${method} ${path} answered 500`,
    });
  });
});

describe("an answer in an unknown shape throws", () => {
  it.each([
    [
      "/api/auth/get-session",
      getSession,
      "The session came in a shape this page does not know",
    ],
    [
      "/api/lists",
      getWorkspace,
      "The lists came in a shape this page does not know",
    ],
  ])("%s", async (path, call, message) => {
    server.use(http.get(path, () => HttpResponse.json({ odd: true })));

    await expect(call()).rejects.toThrow(message);
  });
});

describe("NET-1.4: the reads abort after the time limit", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["/api/auth/get-session", getSession],
    ["/api/lists", getWorkspace],
  ])("%s", async (path, call) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    server.use(http.get(path, () => delay("infinite")));
    const result = call().catch((e: unknown) => e);

    await vi.advanceTimersByTimeAsync(timeLimit);

    expect(await result).toEqual(new Error(timeoutMessage()));
  });
});

describe("ACC-2.11: getWorkspace for a converted guest", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("throws, and does not answer an empty workspace", async () => {
    vi.stubGlobal("location", {
      href: window.location.href,
      pathname: "/login",
      assign: vi.fn(),
    });
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json(
          { error: { code: "guest_converted", message: "Elsewhere" } },
          { status: 401 },
        ),
      ),
    );

    await expect(getWorkspace()).rejects.toMatchObject({
      code: "guest_converted",
    });
  });
});
