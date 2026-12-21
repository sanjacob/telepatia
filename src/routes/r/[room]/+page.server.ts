import { error } from '@sveltejs/kit';
import { getApp } from '#lib/server/app.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	if (!getApp().rooms.get(params.room)) {
		error(404, 'This room does not exist. Rooms are cleared when the server restarts.');
	}
	return { roomId: params.room };
};
