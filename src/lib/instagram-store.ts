import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PublicationStore } from './instagram-publisher';

/** Server-only publication lease. A publishing/uncertain row is never automatically reclaimed. */
export class InstagramPublicationStore implements PublicationStore {
  private readonly token = randomUUID();
  private containerId: string | null = null;
  lastError: string | null = null;
  constructor(private readonly db: SupabaseClient, private readonly manualRetry = false, private readonly table: 'instagram_publications'|'instagram_zodiac_publications' = 'instagram_publications') {}

  async claim(date: string): Promise<boolean> {
    const {error: insertError}=await this.db.from(this.table).upsert({content_date:date},{onConflict:'content_date',ignoreDuplicates:true});
    if (insertError) throw new Error('Cannot initialize publication');
    const {data:old,error:readError}=await this.db.from(this.table).select('status,attempts,next_attempt_at,claimed_at,container_id').eq('content_date',date).single();
    if (readError || !old) throw new Error('Cannot read publication');
    const stalePreparation=old.status==='preparing'&&!!old.claimed_at&&Date.parse(old.claimed_at)<Date.now()-20*60*1000;
    if (!stalePreparation&&!['pending','retry',...(this.manualRetry ? ['failed'] : [])].includes(old.status)) return false;
    if (!this.manualRetry && old.next_attempt_at && Date.parse(old.next_attempt_at)>Date.now()) return false;
    if (!this.manualRetry && old.attempts>=5) return false;
    let query=this.db.from(this.table).update({status:'preparing',claim_token:this.token,claimed_at:new Date().toISOString(),attempts:old.attempts+1,updated_at:new Date().toISOString(),last_error:null}).eq('content_date',date).eq('status',old.status).eq('attempts',old.attempts);
    if(stalePreparation)query=query.eq('claimed_at',old.claimed_at);
    const {data,error}=await query.select('content_date').maybeSingle();
    if (error) throw new Error('Cannot claim publication');
    if(data)this.containerId=old.container_id??null;
    return !!data;
  }

  private async update(date:string, values:Record<string,unknown>, expected:string) {
    const {data,error}=await this.db.from(this.table).update({...values,updated_at:new Date().toISOString()}).eq('content_date',date).eq('claim_token',this.token).eq('status',expected).select('content_date').maybeSingle();
    if (error || !data) throw new Error('Publication lease lost');
  }
  async markPublishing(date:string, containerId:string) { await this.update(date,{status:'publishing',container_id:containerId},'preparing'); }
  getContainer(){return this.containerId}
  async saveContainer(date:string,containerId:string){await this.update(date,{container_id:containerId},'preparing');this.containerId=containerId}
  async clearContainer(date:string){await this.update(date,{container_id:null},'preparing');this.containerId=null}
  async markPublished(date:string,mediaId:string) { await this.update(date,{status:'published',media_id:mediaId,last_error:null},'publishing'); }
  async markFailure(date:string,state:'retry'|'failed'|'uncertain',message:string) {
    this.lastError=message;
    const expected=state==='uncertain'?'publishing':'preparing';
    // A definitive failure during publishing also needs to retain its lease state.
    const {data}=await this.db.from(this.table).select('status').eq('content_date',date).eq('claim_token',this.token).single();
    const current=data?.status === 'publishing' ? 'publishing' : expected;
    await this.update(date,{status:state,last_error:message.slice(0,300),next_attempt_at:state==='retry'?new Date(Date.now()+15*60*1000).toISOString():null},current);
  }
}
