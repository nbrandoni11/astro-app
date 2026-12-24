import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

async function main(){
 if(process.env.VERCEL_ENV!=='preview'||process.env.INSTAGRAM_PREPARE_ON_BUILD!=='true')return;
 if(!process.env.CRON_SECRET||!process.env.VERCEL_URL)throw Error('Falta configuración interna de Preview');
 const [{supabaseAdmin},{prepareInstagramContent},{generateGeneralTransits:generate},{generateDailyImages:render}]=await Promise.all([
  import('../src/lib/supabase-admin'),import('../src/lib/instagram-content'),
  import('../src/lib/general-transits-core'),import('../src/lib/daily-images-core')
 ]);
 const request:typeof fetch=async(url,init)=>{
  const req=new Request(url,init),path=new URL(req.url).pathname;
  if(path==='/api/general-transits')return generate(req,true);
  if(path==='/api/generate-daily-images')return render(req,true);
  throw Error('Ruta interna no permitida');
 };
 const prepared=await prepareInstagramContent(supabaseAdmin,`https://${process.env.VERCEL_URL}`,process.env.CRON_SECRET,request);
 const dir=join(process.cwd(),'public','instagram-generated');await mkdir(dir,{recursive:true});
 for(let i=0;i<prepared.imageUrls.length;i++){
  const response=await fetch(prepared.imageUrls[i],{cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok||!response.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg'))throw Error('Imagen firmada no disponible');
  const bytes=Buffer.from(await response.arrayBuffer());
  if(bytes.length<4||bytes[0]!==0xff||bytes[1]!==0xd8)throw Error('Imagen inválida');
  await writeFile(join(dir,`${String(i+1).padStart(2,'0')}.jpg`),bytes);
 }
 await writeFile(join(dir,'caption.txt'),prepared.caption,'utf8');
 const {data,error}=await supabaseAdmin.from('instagram_daily_content').select('horoscope').eq('content_date',prepared.date).single();
 if(error||!data?.horoscope?.usage)throw Error('Uso de tokens no disponible');
 await writeFile(join(dir,'usage.json'),JSON.stringify({model:data.horoscope.model,usage:data.horoscope.usage}),'utf8');
 console.log('Instagram: siete imágenes y caption preparados; publicación desactivada.');
}
main().catch(()=>{console.error('Error preparando Instagram en Preview; no reintentar sin revisar el estado.');process.exitCode=1});
