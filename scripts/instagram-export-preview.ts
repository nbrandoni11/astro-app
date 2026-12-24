import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import JSZip from 'jszip';

async function main(){
 const date=process.env.INSTAGRAM_EXPORT_DATE;
 if(process.env.VERCEL_ENV!=='preview'||!date)return;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Fecha inválida');
 const [{supabaseAdmin},{getSavedInstagramContent},{instagramImageNames}]=await Promise.all([
  import('../src/lib/supabase-admin'),import('../src/lib/instagram-content'),import('../src/lib/instagram-assets')
 ]);
 // Read-only: never call the content generator or OpenAI.
 const saved=await getSavedInstagramContent(supabaseAdmin,date);const zip=new JSZip();
 for(let i=0;i<instagramImageNames.length;i++){
  const response=await fetch(saved.imageUrls[i],{cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok||!response.headers.get('content-type')?.toLowerCase().startsWith('image/jpeg'))throw Error('Imagen no disponible');
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes[0]!==0xff||bytes[1]!==0xd8)throw Error('Imagen inválida');
  zip.file(instagramImageNames[i],bytes);
 }
 zip.file('caption.txt',saved.caption);
 const dir=join(process.cwd(),'public','instagram-generated');await mkdir(dir,{recursive:true});
 await writeFile(join(dir,`carrusel-${date}.zip`),await zip.generateAsync({type:'nodebuffer'}));
 console.log('ZIP privado de Instagram preparado a partir del lote existente.');
}
main().catch(()=>{console.error('No se pudo exportar el lote existente.');process.exitCode=1});
