// Purpose: test helper: a Redis that can be taken away and brought back.
// Logic: passes bytes between its own port and the real Redis; cut() closes
// every connection and stops listening, restore() listens on the same port.
// Exports: `redisProxy` with its type `RedisProxy`, used by the tests of the
// live updates with Redis away.

import { connect, type Socket } from "node:net";
import { testConfig } from "./config.ts";
import { tcpServer, type TcpServer } from "./redis.ts";

export interface RedisProxy {
  port: number;
  // How many clients are connected through it now.
  clients(): number;
  cut(): Promise<void>;
  restore(): Promise<void>;
}

export async function redisProxy(): Promise<RedisProxy> {
  const { host, port: redisPort } = testConfig().redis;
  const open = new Set<Socket>();
  const pass = (client: Socket) => {
    const server = connect(redisPort, host);
    open.add(client);
    server.on("error", () => client.destroy());
    server.on("close", () => client.destroy());
    client.on("close", () => {
      open.delete(client);
      server.destroy();
    });
    client.pipe(server);
    server.pipe(client);
  };
  let listening: TcpServer | undefined = await tcpServer(pass);
  const { port } = listening;
  return {
    port,
    clients: () => open.size,
    async cut() {
      await listening?.close();
      listening = undefined;
    },
    async restore() {
      listening ??= await tcpServer(pass, port);
    },
  };
}
