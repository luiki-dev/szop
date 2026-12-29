// Purpose: joining a list from a link or an invitation: the two calls of
// /api/join and the steps of the page at /join.
// Logic: asks who is here, then what the link gives. An account, or somebody
// already on the list, joins at once; everybody else joins on the form's
// submit. Only one joining runs. A 401 [Unauthorized] makes the guest's session
// and joins once more; after `session_ended` it asks for the session and joins
// once more only with an account's. A joining that worked spends the token and
// opens the list in the place of /join; a dead link forgets it.
// Exports: `useJoin`, for the join page.

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { joinedSchema, joinPreviewSchema } from "@szop/shared";
import { useNavigate } from "react-router";
import { getSession } from "../api/auth.ts";
import {
  ApiRequestError,
  deadline,
  errorCode,
  failure,
  guestSignIn,
  send,
} from "../api/client.ts";
import { connectedFetch } from "../api/connection.ts";
import { showNotice } from "../shell/toasts.tsx";
import { clearJoin, spendJoin } from "./join-token.ts";

const path = "/api/join";

async function getJoin(token: string) {
  const response = await connectedFetch(
    `${path}?${new URLSearchParams({ token }).toString()}`,
    { signal: deadline() },
  );
  if (!response.ok) throw await failure("GET", path, response);
  return joinPreviewSchema.parse(await response.json());
}

async function postJoin(token: string, name: string | undefined) {
  const signal = deadline();
  const write = () => send("POST", path, { token, name }, signal);
  let response = await write();
  if (response.status === 401) {
    const code = await errorCode(response);
    if (code === "session_ended") {
      // Somebody who has just logged in must not be sent to log in again.
      const session = await getSession();
      if (session && !session.user.isAnonymous) response = await write();
    } else if (code !== "guest_converted") {
      await guestSignIn(signal);
      response = await write();
    }
  }
  if (!response.ok) throw await failure("POST", path, response);
  return joinedSchema.parse(await response.json()).listId;
}

const codeOf = (error: unknown) =>
  error instanceof ApiRequestError ? error.code : undefined;

export function useJoin(token: string | null) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: ["session"],
    queryFn: getSession,
    retry: false,
  });
  const preview = useQuery({
    queryKey: ["join", token],
    queryFn: () => getJoin(token ?? ""),
    // The session's answer removes a dead cookie and the account's marker.
    enabled: token !== null && session.isSuccess,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  const [joining, setJoining] = useState(false);
  const [refused, setRefused] = useState<Error>();
  const running = useRef(false);
  const started = useRef(false);

  const account = session.data ? !session.data.user.isAnonymous : false;
  const member = preview.data?.member ?? false;
  const atOnce = preview.data !== undefined && (account || member);

  const join = useCallback(
    async (name?: string) => {
      if (token === null || running.current) return;
      running.current = true;
      setJoining(true);
      setRefused(undefined);
      try {
        const listId = await postJoin(token, name);
        spendJoin(token);
        if (!member) showNotice(t`The list is now among your lists.`);
        queryClient.removeQueries({ queryKey: ["lists"] });
        queryClient.removeQueries({ queryKey: ["workspace"] });
        void queryClient.invalidateQueries({ queryKey: ["session"] });
        await navigate(`/lists/${listId}`, { replace: true });
      } catch (error) {
        setRefused(error as Error);
        running.current = false;
        setJoining(false);
      }
    },
    [token, member, queryClient, navigate],
  );

  useEffect(() => {
    if (!atOnce || started.current) return;
    started.current = true;
    void join();
  }, [atOnce, join]);

  const code = codeOf(refused ?? preview.error);
  const dead = token === null || code === "link_dead";
  useEffect(() => {
    if (token !== null && code === "link_dead") clearJoin(token);
  }, [token, code]);

  return {
    dead,
    full: code === "list_full",
    ended: code === "session_ended",
    // What could not be read, with the way to ask again.
    unanswered:
      session.data === undefined && session.isError
        ? () => void session.refetch()
        : preview.data === undefined && preview.isError
          ? () => void preview.refetch()
          : atOnce && refused
            ? () => void join()
            : undefined,
    // The invitation to show, to somebody who has to choose.
    preview: atOnce ? undefined : preview.data,
    joining,
    refused,
    join,
  };
}
