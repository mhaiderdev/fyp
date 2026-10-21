import http from 'http';
import { loadEnv } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { createApp } from './app.js';
import { createSocketServer } from './sockets/index.js';

async function bootstrap() {
  const env = loadEnv();
  const dbStatus = await connectDatabase(env);
  const app = createApp(env);
  const server = http.createServer(app);

  createSocketServer(server, env);

  server.listen(env.PORT, () => {
    console.log(`[server] listening on http://localhost:${env.PORT}`);
    console.log(`[server] frontend origin: ${env.FRONTEND_URL}`);
    console.log(`[server] ml service: ${env.ML_SERVICE_URL}`);
    console.log(`[server] database: ${dbStatus.message}`);
  });
}

bootstrap().catch((error) => {
  console.error('[server] failed to start');
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
