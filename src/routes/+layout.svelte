<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Telepatía</title>
</svelte:head>

{@render children()}

<style>
	:global(*) {
		box-sizing: border-box;
	}
	:global(html, body) {
		margin: 0;
		height: 100%;
		background: #000;
		color: #d8d4cc;
		font-family: ui-sans-serif, system-ui, sans-serif;
		-webkit-font-smoothing: antialiased;
	}
	:global(button, input, select) {
		font: inherit;
		color: inherit;
	}
	:global(:focus-visible) {
		outline: 1px solid #d8d4cc;
		outline-offset: 2px;
	}
</style>
