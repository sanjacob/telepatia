/**
 * Production entry: serves the built SvelteKit app and its WebSockets from one
 * HTTP server. Run `npm run build` first. Honours PORT and HOST.
 */
import { createServer } from 'node:http';
import { attachSockets } from './socket-server.js';

// Resolved at run time because build/ only exists after `npm run build`.
const handlerUrl = new URL('./build/handler.js', import.meta.url).href;
/** @type {{ handler: import('node:http').RequestListener }} */
// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- the build output has no types.
const { handler } = await import(handlerUrl);

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

const server = createServer(handler);
attachSockets(server);
server.listen(port, host, () => {
	console.log(`Listening on http://${host}:${port}`);
});
