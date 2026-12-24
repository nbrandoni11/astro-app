import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InstagramPublicationStore } from '../src/lib/instagram-store';

test('atomic claims exclude a concurrent worker and published rows cannot be retried', async () => {
  let row:any={content_date:'2026-12-06',status:'pending',attempts:0};
  const db:any={from(){
    let changes:any=null;const filters:[string,unknown][]=[];
    const q:any={upsert:async()=>({error:null}),select(){return q},update(v:any){changes=v;return q},eq(k:string,v:unknown){filters.push([k,v]);return q},single:async()=>({data:{...row},error:null}),maybeSingle:async()=>{
      if(filters.some(([key,value])=>row[key]!==value))return {data:null,error:null};
      if(changes)row={...row,...changes};return {data:{content_date:row.content_date},error:null};
    }};return q;
  }};
  const first=new InstagramPublicationStore(db),second=new InstagramPublicationStore(db);
  const claims=await Promise.all([first.claim(row.content_date),second.claim(row.content_date)]);
  assert.equal(claims.filter(Boolean).length,1);
  const winner=claims[0]?first:second;
  await winner.markPublishing(row.content_date,'42');
  await winner.markPublished(row.content_date,'99');
  assert.equal(row.status,'published');
  assert.equal(await new InstagramPublicationStore(db,true).claim(row.content_date),false);
  row={content_date:'2026-12-07',status:'preparing',attempts:1,claimed_at:new Date(Date.now()-21*60*1000).toISOString()};
  assert.equal(await new InstagramPublicationStore(db).claim(row.content_date),true);
  row={content_date:'2026-12-08',status:'publishing',attempts:1,claimed_at:new Date(Date.now()-60*60*1000).toISOString()};
  assert.equal(await new InstagramPublicationStore(db,true).claim(row.content_date),false);
});

test('publicaciones general y zodiacal usan reservas independientes',async()=>{
 const rows:Record<string,any>={instagram_publications:{status:'pending',attempts:0},instagram_zodiac_publications:{status:'pending',attempts:0}};
 const db:any={from(name:string){const row=rows[name];let changes:any;const filters:[string,unknown][]=[];const q:any={upsert:async()=>({error:null}),select(){return q},update(v:any){changes=v;return q},eq(k:string,v:unknown){if(k!=='content_date')filters.push([k,v]);return q},single:async()=>({data:{...row},error:null}),maybeSingle:async()=>{if(filters.some(([k,v])=>row[k]!==v))return {data:null,error:null};Object.assign(row,changes);return {data:{content_date:'2026-12-07'},error:null}}};return q}};
 const general=new InstagramPublicationStore(db),zodiac=new InstagramPublicationStore(db,false,'instagram_zodiac_publications');assert.equal(await general.claim('2026-12-07'),true);assert.equal(await zodiac.claim('2026-12-07'),true);await zodiac.markFailure('2026-12-07','failed','error');await general.markPublishing('2026-12-07','42');await general.markPublished('2026-12-07','99');assert.equal(rows.instagram_publications.status,'published');assert.equal(rows.instagram_zodiac_publications.status,'failed');
});
