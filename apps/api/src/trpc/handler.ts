import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import type { Context as HonoContext } from "hono";
import { childLogger } from "../lib/logger";

const log = childLogger("trpc");

export async function trpcHandler(c: HonoContext) {
  return fetchRequestHandler({
    endpoint: "/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
    onError({ error, path }) {
      if (error.code === "INTERNAL_SERVER_ERROR") {
        log.error({ err: error, path }, "tRPC request failed");
      }
    },
  });
}
