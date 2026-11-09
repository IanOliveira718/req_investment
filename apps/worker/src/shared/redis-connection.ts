import type { ConnectionOptions } from 'bullmq';

const DEFAULT_REDIS_PORT = 6379;

/** Converte REDIS_URL (redis:// ou rediss://) nas opções de conexão do BullMQ. */
export function redisConnectionFromUrl(url: string): ConnectionOptions {
  const parsed = new URL(url);
  const database = parsed.pathname.replace('/', '');
  return {
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : DEFAULT_REDIS_PORT,
    username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
    db: database ? Number(database) : undefined,
    tls: parsed.protocol === 'rediss:' ? {} : undefined,
    // Exigido pelo BullMQ para conexões de workers.
    maxRetriesPerRequest: null,
  };
}
