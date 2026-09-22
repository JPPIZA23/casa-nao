import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const portOption = args.findIndex((arg) => arg === '--port' || arg === '-p');
const port = Number(portOption >= 0 ? args[portOption + 1] : process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid development port');
// An ephemeral local-only secret is shared by Next and the worker, never logged.
const env = { ...process.env, CRON_SECRET: process.env.CRON_SECRET?.trim() || randomBytes(32).toString('hex') };
const child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', ...args,
  ...(portOption < 0 ? ['--port', String(port)] : [])], { stdio: 'inherit', env });
let stopping = false;
let controller;
let timer;
let warned = false;
async function poll() {
  controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const result = await fetch(`http://127.0.0.1:${port}/api/cron/outbox`, {
      headers: { Authorization: `Bearer ${env.CRON_SECRET}` }, signal: controller.signal,
    });
    if (!result.ok) throw new Error(`HTTP ${result.status}`);
    warned = false;
    const stats = await result.json();
    if (stats.claimed) console.log('[outbox] local retry batch:', stats);
  } catch {
    if (!stopping && !warned) {
      console.warn('[outbox] Waiting for the local retry endpoint; will try again.');
      warned = true;
    }
  } finally {
    clearTimeout(timeout);
    if (!stopping) timer = setTimeout(poll, 30_000);
  }
}
timer = setTimeout(poll, 5_000);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  stopping = true; clearTimeout(timer); controller?.abort(); child.kill(signal);
});
child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.on('exit', (code) => {
  stopping = true; clearTimeout(timer); controller?.abort(); process.exitCode = code ?? 0;
});
