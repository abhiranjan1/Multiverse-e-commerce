import "dotenv/config";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import { assertRequiredEnv } from "./lib/env";

assertRequiredEnv(); // fail fast on missing/unsafe config rather than on the first request

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

const app = createApp();

const server = app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
  console.log(`Try: curl http://localhost:${PORT}/api/products`);
});

async function shutdown() {
  console.log("Shutting down...");
  await prisma.$disconnect();
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
