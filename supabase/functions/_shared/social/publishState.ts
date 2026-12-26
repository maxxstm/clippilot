import { ConnectError } from './connectError.ts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Stand einer Veröffentlichung; inbox = liegt bereit und wird in der Plattform-App fertig gepostet (TikTok). */
export type PublishState =
  | { status: 'processing' }
  | { status: 'inbox' }
  | { status: 'published'; externalId: string | null; permalink: string | null }
  | { status: 'failed'; message: string };

/** Liest ein Video stückweise per Range-Anfrage, damit nie die ganze Datei im Speicher liegt. */
export class RemoteVideo {
  constructor(
    private readonly url: string,
    private readonly fetchImpl: FetchLike,
  ) {}

  async size(): Promise<number> {
    const res = await this.fetchImpl(this.url, { headers: { Range: 'bytes=0-0' } });
    const total = Number(res.headers.get('Content-Range')?.split('/')[1]);
    await res.arrayBuffer();
    if (res.status !== 206 || !total) throw new ConnectError('failed', 'Video konnte nicht gelesen werden');
    return total;
  }

  async read(from: number, to: number): Promise<ArrayBuffer> {
    const res = await this.fetchImpl(this.url, { headers: { Range: `bytes=${from}-${to}` } });
    if (res.status !== 206) throw new ConnectError('failed', 'Video konnte nicht gelesen werden');
    return res.arrayBuffer();
  }
}
