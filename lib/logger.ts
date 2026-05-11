import pino from "pino";

// We intentionally don't configure a `transport` here. Pino transports spin up
// a worker thread bundled as a separate chunk, which Next.js / Webpack
// occasionally drops across hot reloads ("Cannot find module
// vendor-chunks/lib/worker.js"). Plain pino writes to stdout synchronously,
// which is the right default for Next dev + Vercel runtime alike.
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
});
