# Telepatía

Watch videos together, in sync, from YouTube or Real-Debrid. Make a room, share its link, and everyone in it shares play, pause and seek. Each browser keeps itself on the room's shared clock: it speeds up or slows down by up to 10% to close small gaps, jumps for big ones, and the whole room pauses with "Waiting for …" while anyone is still loading.

The server downloads YouTube videos once with yt-dlp and streams them to every viewer. With a Real-Debrid token it also takes magnet links and any file-host link Real-Debrid supports. When a torrent holds several videos, the room picks one. Files the browser can play are streamed straight through the server. Anything else (MKV, HEVC, AC3 and so on) plays from Real-Debrid's HLS transcode, which also goes through the server.

## Requirements

- Node.js 22 or newer (see `.nvmrc`)
- npm
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org) on the server's `PATH`

## Configuration

| Variable            | Default        | Purpose                                                                                                                          |
| ------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `MEDIA_CACHE_DIR`   | `.cache/media` | Where downloaded videos are kept                                                                                                 |
| `YT_DLP`            | `yt-dlp`       | Path to the yt-dlp binary                                                                                                        |
| `REAL_DEBRID_TOKEN` | none           | Your [API token](https://real-debrid.com/apitoken). Enables magnet and file-host links. Stays on the server.                     |
| `REAL_DEBRID_API`   | the real API   | Base URL override, for testing against a fake API                                                                                |
| `PORT`, `HOST`      | `3000`, all    | Where `npm start` listens (production only)                                                                                      |
| `ORIGIN`            | none           | Public URL, e.g. `https://watch.example.com`. Required in production, or creating a room fails SvelteKit's cross-site form check |

Rooms live in memory, so restarting the server clears them. Downloaded videos stay in the cache.

## How it fits together

- `src/lib/sync`: pure logic shared by server and browser. The timeline (`playback.ts`), clock offset estimation (`clock.ts`), drift steering (`controller.ts`) and stall debouncing (`stall.ts`).
- `src/lib/rooms`: the room, which is the single authority for members, videos and the timeline, and the registry of rooms.
- `src/lib/protocol.ts`: the WebSocket messages and their validation.
- `src/lib/server/media`: the media sources (`youtube.ts`, `realdebrid/`), the router that picks a source by URL and by key prefix (`yt-`, `rd-`), and file serving with Range.
- `src/lib/server`: the WebSocket gateway and the app singleton.
- `src/lib/client`: the browser connection, the timeline follower for the video element, and the theatre UI.
- `socket-server.js`: accepts WebSocket upgrades for both the Vite dev server and `server.js`, the production entry.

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

A lefthook pre-commit hook runs formatting, lint, type checks and tests. `npm install` installs it. CI runs the same checks and a build.

## Deploying

```sh
npm ci && npm run build && npm start
```

It needs one long-running Node process, because rooms and WebSockets live in memory. Serverless hosts won't work.
