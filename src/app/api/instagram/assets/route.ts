import JSZip from 'jszip';
import {NextResponse} from 'next/server';
import {isInstagramAdmin} from '@/lib/instagram-admin';
import {supabaseAdmin} from '@/lib/supabase-admin';
import {instagramImageNames} from '@/lib/instagram-assets';
import {localDate} from '@/lib/location-time';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!await isInstagramAdmin())return new NextResponse('No autorizado',{status:403});
 try{
  const date=localDate(new Date(),'America/Argentina/Buenos_Aires');const query=new URL(request.url).searchParams;
  const get=async(name:string)=>{const {data,error}=await supabaseAdmin.storage.from('instagram-carousel').download(`${date}/${name}`);if(error||!data)throw Error('No disponible');return new Uint8Array(await data.arrayBuffer())};
  if(query.get('download')==='1'){
   const zip=new JSZip();for(const name of instagramImageNames)zip.file(name,await get(name));
   const {data,error}=await supabaseAdmin.from('instagram_daily_content').select('caption_override,horoscope').eq('content_date',date).single();if(error||!data)throw Error('No disponible');
   const raw=data.horoscope?.horoscope;const horoscope=typeof raw==='string'?JSON.parse(raw):raw;zip.file('caption.txt',data.caption_override??horoscope?.caption??'');
   return new NextResponse(new Uint8Array(await zip.generateAsync({type:'uint8array'})),{headers:{'Content-Type':'application/zip','Content-Disposition':`attachment; filename="instagram-${date}.zip"`,'Cache-Control':'no-store'}});
  }
  const index=Number(query.get('index'));if(!Number.isInteger(index)||index<0||index>=instagramImageNames.length||!query.has('index'))return new NextResponse('No encontrado',{status:404});
  return new NextResponse(await get(instagramImageNames[index]),{headers:{'Content-Type':'image/jpeg','Cache-Control':'no-store'}});
 }catch{return new NextResponse('Imágenes no disponibles',{status:404})}
}
