import { error } from '@sveltejs/kit';
import { getApp } from '#lib/server/app.ts';
import type { RequestHandler } from './$types';

/** Streams media from whichever source made `key`: a whole file, or an HLS playlist or segment. */
export const GET: RequestHandler = async ({ params, request }) => {
	const response = await getApp().media.serve(
		params.key,
		params.path,
		request.headers.get('range')
	);
	if (!response) error(404, 'No such media');
	return response;
};
