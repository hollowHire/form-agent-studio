import { createApp } from './lib/server.mjs';

const app = createApp();
const port = Number(process.env.PORT || 3210);
const host = process.env.HOST || '127.0.0.1';
app.server.listen(port, host, () => {
  console.log(`FORM studio: http://${host}:${port} (${app.provider.mode})`);
});
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => app.close().finally(() => process.exit(0)));
}
