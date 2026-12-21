<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<main>
	<p>{page.error?.message ?? 'Something went wrong'}</p>
	<a href={resolve('/')}>Start a new room</a>
</main>

<style>
	main {
		height: 100%;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 1.5rem;
		color: #8a857c;
	}
	a {
		color: #d8d4cc;
	}
</style>
