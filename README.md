# Telepatía

SvelteKit app (Svelte 5, TypeScript, Vite), scaffolded with [`sv`](https://github.com/sveltejs/cli).

## Requirements

- Node.js 22 or newer (see `.nvmrc`)
- npm

## Getting started

```sh
npm install
npm run dev            # start the dev server
npm run dev -- --open  # start it and open a browser tab
```

## Scripts

| Script            | What it does                               |
| ----------------- | ------------------------------------------ |
| `npm run dev`     | Vite dev server with hot reload            |
| `npm run build`   | Production build                           |
| `npm run preview` | Serve the production build locally         |
| `npm run check`   | Type-check Svelte and TS with svelte-check |
| `npm run lint`    | Prettier check and ESLint                  |
| `npm run format`  | Format everything with Prettier            |

## Adding features

More integrations (Tailwind, Vitest, Playwright, Drizzle, etc.) can be added with:

```sh
npx sv add
```

## Deploying

The project uses `@sveltejs/adapter-auto`. Swap it for a specific [adapter](https://svelte.dev/docs/kit/adapters) once a deploy target is chosen.
