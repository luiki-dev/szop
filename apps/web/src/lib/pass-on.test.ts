// What is tested: handing the last saved state to the changes still waiting
// (pass-on.ts), for the moment no hook's test can hold. The rest is tested
// with the hooks that use it.
// Cases:
// - a waiting change that has not looked at the screen yet is passed over

import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { passOn } from "./pass-on.ts";

const never = () => new Promise<never>(() => undefined);

it("a waiting change that has not looked at the screen yet is passed over", () => {
  const client = new QueryClient();
  const change = () =>
    client.getMutationCache().build(client, {
      scope: { id: "currency" },
      mutationFn: never,
      onMutate: never,
    });
  void change().execute(undefined);
  const second = change();
  void second.execute(undefined);
  expect(second.state).toMatchObject({ isPaused: true, context: undefined });

  passOn(client, "currency", "EUR");

  expect(second.state.context).toBeUndefined();
});
