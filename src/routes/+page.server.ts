import { redirect } from '@sveltejs/kit';
import { getApp } from '#lib/server/app.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	default: () => {
		const room = getApp().rooms.create();
		redirect(303, `/r/${room.id}`);
	}
};
