<!--
	The room itself: the video, a few controls that appear when the mouse moves,
	and quiet overlays for waiting and notices. All state comes from the room;
	controls only send commands.
-->
<script lang="ts">
	import { onDestroy } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Quality, VideoId } from '../rooms/model';
	import { formatTime } from '../format';
	import { positionAt } from '../sync/playback';
	import { RoomConnection } from './connection.svelte';
	import Drawer from './Drawer.svelte';
	import { followTimeline } from './player';
	import { attachSource } from './source';

	let { roomId, name }: { roomId: string; name: string } = $props();

	// The room and name are fixed for the lifetime of this component.
	// svelte-ignore state_referenced_locally
	const connection = new RoomConnection(roomId, name);
	onDestroy(() => connection.close());

	let video = $state<HTMLVideoElement>();
	let blocked = $state(false);
	let drawerOpen = $state(false);
	let controlsVisible = $state(true);
	let hideTimer: ReturnType<typeof setTimeout> | undefined;
	let now = $state(0);
	let scrubbing = $state<number | null>(null);
	let urlDraft = $state('');

	const room = $derived(connection.room);
	const current = $derived(room?.videos.find((v) => v.id === room.current) ?? null);
	const src = $derived(current?.status.kind === 'ready' ? current.status.src : null);
	const duration = $derived(current?.status.kind === 'ready' ? current.status.duration : 0);
	const format = $derived(current?.status.kind === 'ready' ? current.status.format : 'file');
	const position = $derived.by(() => {
		if (!room) return 0;
		const at = positionAt(room.timeline, now);
		return duration > 0 ? Math.min(at, duration) : at;
	});
	const choices = $derived(current?.status.kind === 'choosing' ? current.status.options : null);
	const waitingNames = $derived(
		room
			? room.waitingFor.map((id) =>
					id === connection.memberId ? 'you' : (room.members.find((m) => m.id === id)?.name ?? '…')
				)
			: []
	);
	const waitingText = $derived.by(() => {
		if (!room || !current) return null;
		if (current.status.kind === 'fetching') return 'Preparing the film…';
		if (current.status.kind === 'failed') return current.status.reason;
		if (room.playing && waitingNames.length > 0) return `Waiting for ${waitingNames.join(', ')}…`;
		return null;
	});

	// Load the current video into the element, through hls.js when needed.
	$effect(() => {
		if (video && src) return attachSource(video, src, format);
	});

	// Follow the shared timeline whenever a video element exists.
	$effect(() => {
		if (!video) return;
		return followTimeline(video, {
			target: () => {
				const r = connection.room;
				if (!r || !src) return null;
				return {
					position: positionAt(r.timeline, connection.serverNow()),
					running: r.timeline.running
				};
			},
			awaited: () =>
				connection.memberId !== null &&
				(connection.room?.waitingFor.includes(connection.memberId) ?? false),
			report: (state) => connection.send({ type: state }),
			blocked: () => (blocked = true)
		});
	});

	// Tick the clock for the time display.
	$effect(() => {
		let frame = requestAnimationFrame(function loop() {
			now = connection.serverNow();
			frame = requestAnimationFrame(loop);
		});
		return () => cancelAnimationFrame(frame);
	});

	function formatBytes(bytes: number): string {
		const gb = bytes / 1024 ** 3;
		return gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
	}

	function showControls() {
		controlsVisible = true;
		clearTimeout(hideTimer);
		hideTimer = setTimeout(() => (controlsVisible = false), 2500);
	}

	function togglePlay() {
		connection.send({ type: room?.playing ? 'pause' : 'play' });
	}

	function load(url: string) {
		const trimmed = url.trim();
		if (trimmed) connection.send({ type: 'load', url: trimmed });
	}

	function onKey(event: KeyboardEvent) {
		const typing =
			(event.target instanceof HTMLInputElement && event.target.type !== 'range') ||
			event.target instanceof HTMLSelectElement;
		if (typing) return;
		if (event.code === 'Space') {
			event.preventDefault();
			togglePlay();
		}
	}

	function unblock() {
		blocked = false;
		void video?.play();
	}
</script>

<svelte:window onkeydown={onKey} />

<div
	class={['theatre', { idle: !controlsVisible && room?.playing && !drawerOpen }]}
	onmousemove={showControls}
	role="presentation"
>
	{#if src}
		<video bind:this={video} preload="auto" playsinline></video>
	{/if}

	{#if connection.status === 'not-found'}
		<p class="centre">This room no longer exists. <a href={resolve('/')}>Start a new one</a></p>
	{:else if connection.status !== 'open' || !room}
		<p class="centre dim">Connecting…</p>
	{:else if !current}
		<form
			class="centre"
			onsubmit={(event) => {
				event.preventDefault();
				load(urlDraft);
				urlDraft = '';
			}}
		>
			<input
				class="url"
				bind:value={urlDraft}
				placeholder="Paste a YouTube, magnet or file link"
				aria-label="Video link"
			/>
		</form>
	{:else if choices}
		<div class="centre choices">
			<p class="dim">Which one?</p>
			{#each choices as option (option.id)}
				<button
					class="plain"
					onclick={() =>
						connection.send({ type: 'choose', videoId: current.id, optionId: option.id })}
				>
					{option.name} <span class="size">{formatBytes(option.bytes)}</span>
				</button>
			{/each}
		</div>
	{:else if blocked}
		<button class="centre plain" onclick={unblock}>Click to join playback</button>
	{:else if waitingText}
		<p class="centre dim">{waitingText}</p>
	{/if}

	<div class="notices" aria-live="polite">
		{#each connection.notices as notice (notice.id)}
			<p>{notice.text}</p>
		{/each}
	</div>

	{#if room}
		<div class={['controls', { hidden: !controlsVisible && room.playing && !drawerOpen }]}>
			{#if current}
				<button
					class="plain play"
					onclick={togglePlay}
					aria-label={room.playing ? 'Pause' : 'Play'}
				>
					{room.playing ? '❚❚' : '▶'}
				</button>
				<input
					class="seek"
					type="range"
					min="0"
					max={duration || 1}
					step="0.1"
					value={scrubbing ?? position}
					disabled={!duration}
					aria-label="Position"
					oninput={(event) => (scrubbing = event.currentTarget.valueAsNumber)}
					onchange={(event) => {
						connection.send({ type: 'seek', position: event.currentTarget.valueAsNumber });
						scrubbing = null;
					}}
				/>
				<span class="time">{formatTime(scrubbing ?? position)} / {formatTime(duration)}</span>
			{:else}
				<span class="spacer"></span>
			{/if}
			<button class="plain" onclick={() => (drawerOpen = !drawerOpen)} aria-expanded={drawerOpen}>
				Programme
			</button>
		</div>

		{#if drawerOpen}
			<Drawer
				{room}
				memberId={connection.memberId}
				onLoad={load}
				onSwitch={(videoId: VideoId) => connection.send({ type: 'switch', videoId })}
				onQuality={(quality: Quality) => connection.send({ type: 'setQuality', quality })}
				onClose={() => (drawerOpen = false)}
			/>
		{/if}
	{/if}
</div>

<style>
	.theatre {
		position: fixed;
		inset: 0;
		background: #000;
		overflow: hidden;
	}
	.theatre.idle {
		cursor: none;
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.centre {
		position: absolute;
		inset: 0;
		margin: auto;
		height: fit-content;
		width: fit-content;
		max-width: 80%;
		text-align: center;
	}
	.dim {
		color: #b5b0a7;
		letter-spacing: 0.05em;
		/* Stays legible over a bright frame. */
		background: rgb(0 0 0 / 0.65);
		padding: 0.5rem 1.1rem;
	}
	a {
		color: inherit;
	}
	.url {
		background: none;
		border: none;
		border-bottom: 1px solid #3a3833;
		width: min(32rem, 80vw);
		padding: 0.6rem;
		text-align: center;
	}
	.url:focus {
		outline: none;
		border-color: #d8d4cc;
	}
	.plain {
		background: none;
		border: none;
		cursor: pointer;
		padding: 0.4rem 0.6rem;
		letter-spacing: 0.1em;
		opacity: 0.85;
	}
	.plain:hover {
		opacity: 1;
	}
	.choices {
		display: grid;
		gap: 0.25rem;
		max-height: 70vh;
		overflow-y: auto;
	}
	.choices .plain {
		text-align: left;
		padding: 0.5rem 1rem;
	}
	.choices .plain:hover {
		background: #151412;
	}
	.size {
		color: #8a857c;
		font-size: 0.8rem;
		margin-left: 0.75rem;
	}
	.notices {
		position: absolute;
		top: 1.5rem;
		left: 0;
		right: 0;
		text-align: center;
		pointer-events: none;
		font-size: 0.85rem;
		color: #8a857c;
	}
	.notices p {
		margin: 0.2rem;
		animation: fade 3s forwards;
	}
	@keyframes fade {
		0%,
		70% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}
	.controls {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 2.5rem 1.5rem 1.25rem;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.75));
		transition: opacity 0.6s;
		font-size: 0.85rem;
	}
	.controls.hidden {
		opacity: 0;
		pointer-events: none;
	}
	.play {
		width: 2.5rem;
	}
	.seek {
		flex: 1;
		accent-color: #d8d4cc;
		height: 2px;
	}
	.spacer {
		flex: 1;
	}
	.time {
		font-variant-numeric: tabular-nums;
		color: #8a857c;
	}
</style>
