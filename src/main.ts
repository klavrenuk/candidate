import { createApp } from "./app";

async function start() {
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(Number(process.env.API_PORT ?? 3107), "127.0.0.1");
}

start().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
