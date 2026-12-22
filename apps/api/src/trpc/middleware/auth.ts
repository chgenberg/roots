import { TRPCError } from "@trpc/server";
import { middleware } from "../init";
import type { Role } from "@roots/contracts";

export const isAuthenticated = middleware(async ({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
  }
  return next({
    ctx: {
      userId: ctx.userId,
      role: ctx.role as Role,
      orgId: ctx.orgId,
      sessionId: ctx.sessionId,
    },
  });
});
