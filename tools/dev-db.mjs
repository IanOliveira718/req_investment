// Sobe um PostgreSQL embutido para desenvolvimento local quando não há Docker disponível.
// Uso: pnpm db:start  (mantém o processo em primeiro plano; Ctrl+C para parar)
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';

const DEFAULT_PORT = 5433;
const PORT_CHECK_TIMEOUT_MS = 1000;
const port = Number(process.env.DEV_DB_PORT ?? DEFAULT_PORT);
const databaseDir = resolve('tmp/pgdata');
const databaseName = 'reqinv';
const isFirstRun = !existsSync(databaseDir);

// O embedded-postgres rejeita com `undefined` quando a porta está ocupada; checar antes dá uma mensagem útil.
const isPortInUse = () =>
  new Promise((resolvePort) => {
    const socket = createConnection({ port, host: 'localhost' });
    socket.setTimeout(PORT_CHECK_TIMEOUT_MS);
    socket.once('connect', () => {
      socket.destroy();
      resolvePort(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolvePort(false);
    });
    socket.once('error', () => resolvePort(false));
  });

if (await isPortInUse()) {
  process.stderr.write(
    `[dev-db] A porta ${port} já está em uso — provavelmente o Postgres de desenvolvimento já está rodando.\n` +
      `[dev-db] Use-o como está, ou encerre o processo (Get-NetTCPConnection -LocalPort ${port}) e rode de novo.\n`,
  );
  process.exit(1);
}

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'postgres',
  password: 'postgres',
  port,
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => undefined,
  onError: (error) => process.stderr.write(`[dev-db] ${String(error)}\n`),
});

if (isFirstRun) {
  await pg.initialise();
}
await pg.start();
try {
  await pg.createDatabase(databaseName);
} catch {
  // Banco já existe: nada a fazer.
}
process.stdout.write(
  `[dev-db] PostgreSQL pronto em postgresql://postgres:postgres@localhost:${port}/${databaseName}\n`,
);

const shutdown = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
setInterval(() => undefined, 1 << 30);
