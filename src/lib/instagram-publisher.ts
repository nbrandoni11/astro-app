/** Unified Login publishing primitives. This module does not schedule or enable publication. */
export type ContainerStatus = 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED';
export type InstagramRequest = (url: string, init?: RequestInit) => Promise<Response>;

export class InstagramError extends Error {
  constructor(public readonly operation: string, public readonly code: number | undefined, public readonly retryable: boolean, public readonly uncertain = false) {
    super(`Instagram ${operation} failed${code ? ` (${code})` : ''}`);
  }
}

export class InstagramClient {
  constructor(private readonly token: string, private readonly userId: string, private readonly version = 'v27.0', private readonly request: InstagramRequest = fetch) {
    if (!token || !/^\d+$/.test(userId) || !/^v\d+\.\d+$/.test(version)) throw new Error('Invalid Instagram configuration');
  }

  private async call(path: string, operation: string, params?: Record<string, string>, isPublish = false): Promise<Record<string, unknown>> {
    const url = `https://graph.facebook.com/${this.version}/${path}`;
    let response: Response;
    try {
      response = await this.request(url, { method: params ? 'POST' : 'GET', headers: { Authorization: `Bearer ${this.token}`, ...(params ? {'Content-Type':'application/x-www-form-urlencoded'} : {}) }, body: params ? new URLSearchParams(params) : undefined, signal: AbortSignal.timeout(30000) });
    } catch { throw new InstagramError(operation, undefined, !isPublish, isPublish); }
    let data: Record<string, any>;
    try { data = await response.json(); } catch { throw new InstagramError(operation, response.status, !isPublish, isPublish); }
    if (!response.ok || data.error) {
      const code = Number(data.error?.code) || response.status;
      const transient = response.status >= 500 || response.status === 429 || data.error?.is_transient === true;
      // A 5xx can follow a successful publish; never submit it twice automatically.
      throw new InstagramError(operation, code, transient && !isPublish, isPublish && transient);
    }
    return data;
  }

  private id(data: Record<string, unknown>, operation: string): string {
    if (typeof data.id !== 'string' || !/^\d+$/.test(data.id)) throw new InstagramError(operation, undefined, false, operation === 'publish');
    return data.id;
  }

  async createItem(imageUrl: string): Promise<string> {
    if (new URL(imageUrl).protocol !== 'https:') throw new Error('Image URL must be HTTPS');
    return this.id(await this.call(`${this.userId}/media`, 'create-item', { image_url:imageUrl, is_carousel_item:'true' }), 'create-item');
  }

  async createCarousel(children: string[], caption: string): Promise<string> {
    if (![7,13].includes(children.length) || children.some(id=>!/^\d+$/.test(id))) throw new Error('Expected seven or thirteen container IDs');
    return this.id(await this.call(`${this.userId}/media`, 'create-carousel', {media_type:'CAROUSEL',children:children.join(','),caption}), 'create-carousel');
  }

  async status(containerId: string): Promise<ContainerStatus> {
    if (!/^\d+$/.test(containerId)) throw new Error('Invalid container ID');
    const data = await this.call(`${containerId}?fields=status_code`, 'status');
    if (!['IN_PROGRESS','FINISHED','ERROR','EXPIRED','PUBLISHED'].includes(String(data.status_code))) throw new InstagramError('status', undefined, false);
    return data.status_code as ContainerStatus;
  }

  async publish(containerId: string): Promise<string> {
    if (!/^\d+$/.test(containerId)) throw new Error('Invalid container ID');
    return this.id(await this.call(`${this.userId}/media_publish`, 'publish', {creation_id:containerId}, true), 'publish');
  }
}

export interface PublicationStore {
  claim(date: string): Promise<boolean>;
  getContainer?(): string | null;
  saveContainer?(date: string, containerId: string): Promise<void>;
  clearContainer?(date: string): Promise<void>;
  markPublishing(date: string, containerId: string): Promise<void>;
  markPublished(date: string, mediaId: string): Promise<void>;
  markFailure(date: string, state: 'retry' | 'failed' | 'uncertain', message: string): Promise<void>;
}

/** Never retry an ambiguous media_publish. An uncertain result requires reconciliation. */
export async function publishCarousel(client: InstagramClient, store: PublicationStore, date: string, imageUrls: string[], caption: string, deadline=Infinity, expectedCount:7|13=7): Promise<'published'|'skipped'|'retry'|'failed'|'uncertain'> {
  if (imageUrls.length !== expectedCount) throw new Error('Unexpected number of carousel images');
  if (!await store.claim(date)) return 'skipped';
  let publishing = false;
  try {
    const checkDeadline=()=>{if(Date.now()>=deadline)throw new InstagramError('deadline',undefined,true)};
    let carousel=store.getContainer?.()??null;
    if(!carousel){
      const children: string[] = [];
      for (const url of imageUrls) {checkDeadline();children.push(await client.createItem(url));}
      checkDeadline();
      carousel = await client.createCarousel(children, caption);
      await store.saveContainer?.(date,carousel);
    }
    checkDeadline();
    const state = await client.status(carousel);
    if (state === 'IN_PROGRESS') throw new InstagramError('processing', undefined, true);
    if (state === 'PUBLISHED') { publishing=true; await store.markPublishing(date,carousel); throw new InstagramError('already-published',undefined,false,true); }
    if (state === 'ERROR'||state === 'EXPIRED') await store.clearContainer?.(date);
    if (state !== 'FINISHED') throw new InstagramError('processing', undefined, false);
    checkDeadline();
    await store.markPublishing(date, carousel);
    publishing = true;
    if(Date.now()>=deadline)throw new InstagramError('deadline',undefined,false,true);
    const mediaId = await client.publish(carousel);
    await store.markPublished(date, mediaId);
    return 'published';
  } catch (error) {
    const state = publishing && (!(error instanceof InstagramError) || error.uncertain) ? 'uncertain' : error instanceof InstagramError && error.retryable ? 'retry' : 'failed';
    await store.markFailure(date, state, error instanceof InstagramError ? error.message : 'Unexpected publication error');
    return state;
  }
}
