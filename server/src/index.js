import http from 'http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { initSocketServer } from './realtime/io.js';

async function start() {
  await connectDB();
  console.log('Connected to MongoDB');

  const app = createApp();
  const server = http.createServer(app);
  await initSocketServer(server, app);

  server.listen(env.port, () => {
    console.log(`Server listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
