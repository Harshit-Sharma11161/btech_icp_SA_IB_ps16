import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { env } from '../config/env.js';

export async function attachRedisAdapter(io) {
  if (!env.redisUrl) {
    console.log('[Socket.IO] REDIS_URL not set; using in-memory adapter');
    return null;
  }

  let lastWarnAt = 0;
  const warn = (label, err) => {
    const now = Date.now();
    if (now - lastWarnAt > 3000) {
      lastWarnAt = now;
      console.warn(`[Socket.IO Redis Adapter] ${label}: ${err.message}`);
    }
  };

  try {
    const opts = {
      lazyConnect: true,
      maxRetriesPerRequest: null,
      retryStrategy(times) {
        return Math.min(times * 500, 3000);
      },
    };
    const pubClient = new Redis(env.redisUrl, opts);
    const subClient = pubClient.duplicate();

    pubClient.on('error', (err) => warn('pub error', err));
    subClient.on('error', (err) => warn('sub error', err));
    pubClient.on('ready', () => console.log('[Socket.IO] Redis adapter connected (pub ready)'));
    subClient.on('ready', () => console.log('[Socket.IO] Redis adapter connected (sub ready)'));

    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    console.log('[Socket.IO] Redis adapter connected');
    return { pubClient, subClient };
  } catch (err) {
    console.warn('[Socket.IO] Redis adapter unavailable, falling back to in-memory:', err.message);
    return null;
  }
}
