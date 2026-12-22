import { router, publicProcedure, middleware } from "./init";
import { authRouter } from "./routers/auth";

export { router, publicProcedure, middleware };

/**
 * tRPC-ytan är bara `auth.me`, som webbens middleware rollskyddar sidorna med.
 * Allt annat ligger i REST-routerna under src/routes/, som webben anropar via
 * /api/v1. Lägg nya anrop där.
 */
export const appRouter = router({
  auth: authRouter,
});

export type AppRouter = typeof appRouter;
