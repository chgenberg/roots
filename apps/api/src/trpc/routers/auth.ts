import { eq } from "drizzle-orm";
import { db } from "@roots/db";
import { users } from "@roots/db/schema";
import { router, publicProcedure } from "../init";
import { isAuthenticated } from "../middleware/auth";

const authedProcedure = publicProcedure.use(isAuthenticated);

/**
 * Inloggning, utloggning, registrering och lösenord ligger i REST-routern
 * (src/routes/auth.ts). Här finns bara `me`, som webbens middleware slår mot
 * för att rollskydda /forening, /lag, /min-shop och /portal.
 */
export const authRouter = router({
  me: authedProcedure.query(async ({ ctx }) => {
    let email = "";
    if (ctx.userId) {
      try {
        const [row] = await db
          .select({ email: users.email })
          .from(users)
          .where(eq(users.id, ctx.userId))
          .limit(1);
        email = row?.email ?? "";
      } catch {
        // Middleware can still authorize on role if the lookup blinks.
      }
    }
    return {
      userId: ctx.userId,
      role: ctx.role,
      orgId: ctx.orgId,
      email,
    };
  }),
});
