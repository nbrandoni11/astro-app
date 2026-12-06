import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PublicationStore } from './instagram-publisher';

/** Server-only publication lease. A publishing/uncertain row is never automatically reclaimed. */
export class InstagramPublicationStore implements PublicationStore {
  private readonly token = randomUUID();
  constructor(private readonly db: SupabaseClient, private readonly manualRetry = false) {}

  async claim(date: string): Promise<boolean> {
    const {error: insertError}=await this.db.from('instagram_publications').upsert({content_date:date},{onConflict:'content_date',ignoreDuplicates:true});
    if (insertError) throw new Error('Cannot initialize publication');
    const {data:old,error:readError}=await this.db.from('instagram_publications').select('status,attempts,next_attempt_at').eq('content_date',date).single();
    if (readError || !old) throw new Error('Cannot read publication');
    if (!['pending','retry',...(this.manualRetry ? ['failed'] : [])].includes(old.status)) return false;
    if (!this.manualRetry && old.next_attempt_at && Date.parse(old.next_attempt_at)>Date.now()) return false;
    if (!this.manualRetry && old.attempts>=5) return false;
    const {data,error}=await this.db.from('instagram_publications').update({status:'preparing',claim_token:this.token,claimed_at:new Date().toISOString(),attempts:old.attempts+1,updated_at:new Date().toISOString(),last_error:null}).eq('content_date',date).eq('status',old.status).eq('attempts',old.attempts).select('content_date').maybeSingle();
    if (error) throw new Error('Cannot claim publication');
    return !!data;
  }

  private async update(date:string, values:Record<string,unknown>, expected:string) {
    const {data,error}=await this.db.from('instagram_publications').update({...values,updated_at:new Date().toISOString()}).eq('content_date',date).eq('claim_token',this.token).eq('status',expected).select('content_date').maybeSingle();
    if (error || !data) throw new Error('Publication lease lost');
  }
  async markPublishing(date:string, containerId:string) { await this.update(date,{status:'publishing',container_id:containerId},'preparing'); }
  async markPublished(date:string,mediaId:string) { await this.update(date,{status:'published',media_id:mediaId,last_error:null},'publishing'); }
  async markFailure(date:string,state:'retry'|'failed'|'uncertain',message:string) {
    const expected=state==='uncertain'?'publishing':'preparing';
    // A definitive failure during publishing also needs to retain its lease state.
    const {data}=await this.db.from('instagram_publications').select('status').eq('content_date',date).eq('claim_token',this.token).single();
    const current=data?.status === 'publishing' ? 'publishing' : expected;
    await this.update(date,{status:state,last_error:message.slice(0,300),next_attempt_at:state==='retry'?new Date(Date.now()+15*60*1000).toISOString():null},current);
  }
}
