import Redis from 'ioredis';
import { env } from '../config/env.js';

let sharedClient = null;
let attempted = false;
let lastWarnAt = 0;

function warnOnce(prefix, message) {
  const now = Date.now();
  if (now - lastWarnAt > 3000) {
    lastWarnAt = now;
    console.warn(`${prefix} ${message}`);
  }
}

export async function getRedisClient() {
  if (!env.redisUrl) return null;
  if (sharedClient) return sharedClient;
  if (attempted) return null;

  attempted = true;
  try {
    const client = new Redis(env.redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy(times) {
        return Math.min(times * 500, 3000);
      },
    });

    client.on('error', (err) => {
      warnOnce('[Redis]', `Connection error (falling back to in-memory): ${err.message}`);
    });
    client.on('reconnecting', () => {
      warnOnce('[Redis]', 'Reconnecting to Redis...');
    });
    client.on('ready', () => {
      console.log('[Redis] Connected for counters & signal windows');
    });

    await client.connect();
    sharedClient = client;
    return sharedClient;
  } catch (err) {
    console.warn('[Redis] Unavailable at startup, using in-memory fallback:', err.message);
    return null;
  }
}
