import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { getDailyTop10 } from "./itunes";
import { getLaunchHome, loadLaunchQueue } from "./launch";
import { loadCollectionTracks, searchDiscovery } from "./saavn";
import { z } from "zod";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  archive: router({
    search: publicProcedure
      .input(z.object({ query: z.string().trim().min(1).max(120), limit: z.number().int().min(1).max(20).default(14), tab: z.enum(["all", "songs", "albums", "artists", "playlists"]).default("all") }))
      .query(({ input }) => searchDiscovery(input.query, input.limit, input.tab)),
    collection: publicProcedure
      .input(z.object({ type: z.enum(["album", "playlist"]), id: z.string().trim().min(1).max(120) }))
      .query(({ input }) => loadCollectionTracks(input.type, input.id)),
  }),
  trending: router({
    dailyTop10: publicProcedure.query(() => getDailyTop10()),
  }),
  launch: router({
    home: publicProcedure.query(() => getLaunchHome()),
    queue: publicProcedure.input(z.object({ kind: z.enum(["artist", "radio"]), id: z.string().trim().min(1).max(120), title: z.string().trim().min(1).max(160), language: z.string().trim().max(40).default("hindi") })).query(({ input }) => loadLaunchQueue(input)),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
