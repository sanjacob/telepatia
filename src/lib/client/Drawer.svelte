<!-- The programme: the room's videos, adding one, quality, who is here, and the link to share. -->
<script lang="ts">
	import { formatTime } from '../format';
	import {
		QUALITIES,
		type MemberId,
		type Quality,
		type RoomSnapshot,
		type VideoId
	} from '../rooms/model';

	let {
		room,
		memberId,
		onLoad,
		onSwitch,
		onQuality,
		onClose
	}: {
		room: RoomSnapshot;
		memberId: MemberId | null;
		onLoad: (url: string) => void;
		onSwitch: (videoId: VideoId) => void;
		onQuality: (quality: Quality) => void;
		onClose: () => void;
	} = $props();

	let url = $state('');
	let copied = $state(false);

	async function copyLink() {
		await navigator.clipboard.writeText(location.href);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<aside>
	<header>
		<h2>Programme</h2>
		<button class="plain" onclick={onClose} aria-label="Close">✕</button>
	</header>

	<ol>
		{#each room.videos as video (video.id)}
			<li class={{ current: video.id === room.current }}>
				<button
					class="plain item"
					onclick={() => onSwitch(video.id)}
					disabled={video.id === room.current}
				>
					<span class="title">{video.title}</span>
					<span class="meta">
						{#if video.status.kind === 'choosing'}
							choose a file…
						{:else if video.status.kind === 'fetching'}
							preparing…
						{:else if video.status.kind === 'failed'}
							failed
						{:else}
							{formatTime(video.savedPosition)} / {formatTime(video.status.duration)}
						{/if}
					</span>
				</button>
			</li>
		{/each}
	</ol>

	<form
		onsubmit={(event) => {
			event.preventDefault();
			onLoad(url);
			url = '';
		}}
	>
		<input
			bind:value={url}
			placeholder="Add a YouTube, magnet or file link"
			aria-label="Video link"
		/>
	</form>

	<label>
		Quality
		<select
			value={room.quality}
			onchange={(event) => onQuality(Number(event.currentTarget.value) as Quality)}
		>
			{#each QUALITIES as quality (quality)}
				<option value={quality}>{quality}p</option>
			{/each}
		</select>
	</label>

	<section>
		<h3>In the audience</h3>
		<ul>
			{#each room.members as member (member.id)}
				<li>{member.name}{member.id === memberId ? ' (you)' : ''}</li>
			{/each}
		</ul>
	</section>

	<button class="plain link" onclick={copyLink}>{copied ? 'Copied' : 'Copy room link'}</button>
</aside>

<style>
	aside {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		width: min(22rem, 90vw);
		background: rgb(10 10 10 / 0.94);
		border-left: 1px solid #1f1e1b;
		padding: 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		overflow-y: auto;
		font-size: 0.9rem;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	h2,
	h3 {
		margin: 0;
		font-weight: 400;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		font-size: 0.75rem;
		color: #8a857c;
	}
	ol,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ul {
		margin-top: 0.6rem;
		color: #b5b0a7;
	}
	.plain {
		background: none;
		border: none;
		cursor: pointer;
		padding: 0.3rem;
	}
	.item {
		width: 100%;
		text-align: left;
		display: grid;
		gap: 0.2rem;
		padding: 0.6rem 0.4rem;
		border-left: 2px solid transparent;
	}
	.item:hover:not(:disabled) {
		background: #151412;
	}
	.current .item {
		border-left-color: #d8d4cc;
		cursor: default;
	}
	.title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		font-size: 0.75rem;
		color: #8a857c;
		font-variant-numeric: tabular-nums;
	}
	input,
	select {
		background: none;
		border: none;
		border-bottom: 1px solid #3a3833;
		padding: 0.4rem 0;
		width: 100%;
	}
	select {
		width: auto;
		margin-left: 0.75rem;
	}
	option {
		background: #111;
	}
	input:focus,
	select:focus {
		outline: none;
		border-color: #d8d4cc;
	}
	label {
		color: #8a857c;
	}
	.link {
		margin-top: auto;
		align-self: flex-start;
		color: #8a857c;
	}
	.link:hover {
		color: #d8d4cc;
	}
</style>
