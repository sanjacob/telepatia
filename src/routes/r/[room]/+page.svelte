<script lang="ts">
	import { MAX_NAME_LENGTH } from '#lib/protocol.ts';
	import Theatre from '#lib/client/Theatre.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const NAME_KEY = 'telepatia.name';
	let name = $state(
		typeof localStorage === 'undefined' ? '' : (localStorage.getItem(NAME_KEY) ?? '')
	);
	// Entering takes a click, which also lets the browser start playback with sound.
	let entered = $state(false);

	function enter(event: SubmitEvent) {
		event.preventDefault();
		name = name.trim();
		if (!name) return;
		localStorage.setItem(NAME_KEY, name);
		entered = true;
	}
</script>

{#if entered}
	<Theatre roomId={data.roomId} {name} />
{:else}
	<main>
		<form onsubmit={enter}>
			<!-- svelte-ignore a11y_autofocus -->
			<input
				bind:value={name}
				placeholder="Your name"
				aria-label="Your name"
				maxlength={MAX_NAME_LENGTH}
				autofocus
				required
			/>
			<button>Take a seat</button>
		</form>
	</main>
{/if}

<style>
	main {
		height: 100%;
		display: grid;
		place-content: center;
	}
	form {
		display: grid;
		gap: 1.25rem;
		justify-items: center;
	}
	input {
		background: none;
		border: none;
		border-bottom: 1px solid #3a3833;
		padding: 0.5rem;
		text-align: center;
		width: 16rem;
	}
	input:focus {
		outline: none;
		border-color: #d8d4cc;
	}
	button {
		background: none;
		border: 1px solid #3a3833;
		padding: 0.6rem 1.6rem;
		letter-spacing: 0.15em;
		cursor: pointer;
	}
	button:hover {
		border-color: #d8d4cc;
	}
</style>
