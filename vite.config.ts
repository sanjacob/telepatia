import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig, type Plugin } from 'vitest/config';
import { attachSockets } from './socket-server.js';

/** Serves the app's WebSockets from the dev server too. */
const sockets: Plugin = {
	name: 'telepatia-sockets',
	configureServer(server) {
		if (server.httpServer) attachSockets(server.httpServer as import('node:http').Server);
	}
};

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		}),
		sockets
	],
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node',
		passWithNoTests: true
	}
});
