/**
 * A thin client for the parts of the Real-Debrid REST API this app uses.
 * https://api.real-debrid.com/ — authenticated with a Bearer token, 250 requests a minute.
 */

export const API_BASE = 'https://api.real-debrid.com/rest/1.0';

export type TorrentStatus =
	| 'magnet_error'
	| 'magnet_conversion'
	| 'waiting_files_selection'
	| 'queued'
	| 'downloading'
	| 'downloaded'
	| 'error'
	| 'virus'
	| 'compressing'
	| 'uploading'
	| 'dead';

export interface TorrentFile {
	readonly id: number;
	/** Path inside the torrent, starting with '/'. */
	readonly path: string;
	readonly bytes: number;
	readonly selected: 0 | 1;
}

export interface TorrentInfo {
	readonly id: string;
	readonly filename: string;
	readonly status: TorrentStatus;
	readonly progress: number;
	readonly files: readonly TorrentFile[];
	/** Hoster links for the selected files, in file order, once downloaded. */
	readonly links: readonly string[];
}

export interface Unrestricted {
	readonly id: string;
	readonly filename: string;
	readonly mimeType?: string;
	/** Direct download URL. */
	readonly download: string;
}

export interface MediaInfos {
	readonly duration: number;
	readonly details?: {
		readonly video?: Record<string, { readonly codec?: string }>;
		readonly audio?: Record<string, { readonly codec?: string }>;
	};
}

/** Transcoded streams by format, each keyed by quality name. */
export interface Transcodings {
	readonly apple?: Record<string, string>;
	readonly liveMP4?: Record<string, string>;
}

/** Real-Debrid answered with an error. `status` is the HTTP status. */
export class RealDebridError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
	}
}

export interface RealDebridApi {
	addMagnet(magnet: string): Promise<string>;
	torrentInfo(id: string): Promise<TorrentInfo>;
	/** Selects files by id; 'all' selects every file. */
	selectFiles(id: string, fileIds: readonly number[] | 'all'): Promise<void>;
	unrestrict(link: string): Promise<Unrestricted>;
	mediaInfos(id: string): Promise<MediaInfos>;
	transcode(id: string): Promise<Transcodings>;
}

export interface ApiOptions {
	readonly token: string;
	readonly fetch?: typeof fetch;
	readonly base?: string;
}

/** @throws RealDebridError for any non-2xx answer. */
export function createRealDebridApi(options: ApiOptions): RealDebridApi {
	const { token, fetch: doFetch = fetch, base = API_BASE } = options;
	const id = (value: string) => encodeURIComponent(value);

	async function call<T>(path: string, form?: Record<string, string>): Promise<T> {
		const response = await doFetch(`${base}${path}`, {
			method: form ? 'POST' : 'GET',
			headers: {
				authorization: `Bearer ${token}`,
				...(form && { 'content-type': 'application/x-www-form-urlencoded' })
			},
			body: form ? new URLSearchParams(form).toString() : undefined
		});
		if (!response.ok) {
			const body = (await response.json().catch(() => ({}))) as { error?: unknown };
			const message = typeof body.error === 'string' ? body.error : `HTTP ${response.status}`;
			throw new RealDebridError(response.status, message);
		}
		return (response.status === 204 ? undefined : await response.json()) as T;
	}

	return {
		addMagnet: async (magnet) => (await call<{ id: string }>('/torrents/addMagnet', { magnet })).id,
		torrentInfo: (torrentId) => call(`/torrents/info/${id(torrentId)}`),
		selectFiles: (torrentId, fileIds) =>
			call(`/torrents/selectFiles/${id(torrentId)}`, {
				files: fileIds === 'all' ? 'all' : fileIds.join(',')
			}),
		unrestrict: (link) => call('/unrestrict/link', { link }),
		mediaInfos: (downloadId) => call(`/streaming/mediaInfos/${id(downloadId)}`),
		transcode: (downloadId) => call(`/streaming/transcode/${id(downloadId)}`)
	};
}
