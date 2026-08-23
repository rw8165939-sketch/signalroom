import { createExpressMiddleware } from "@trpc/server/adapters/express";
import express from "express";
import serverless from "serverless-http";
import { registerDownloadProxy } from "../../server/download";
import { appRouter } from "../../server/routers";
import { createContext } from "../../server/_core/context";

// Netlify invokes this Express application as a serverless function. The
// rewrite in netlify.toml preserves the existing /api/trpc and /api/download
// browser paths used by the React client.
const api = express();
api.use(express.json({ limit: "50mb" }));
api.use(express.urlencoded({ limit: "50mb", extended: true }));
registerDownloadProxy(api);
api.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
  }),
);

export const handler = serverless(api);
