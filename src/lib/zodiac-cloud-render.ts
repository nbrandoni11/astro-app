import chromium from '@sparticuz/chromium-min';
import {renderZodiacCover,renderZodiacSigns} from '../../scripts/zodiac-carousel';
import {ZODIAC,type Sign} from './zodiac-solar';
import {assertTextIntegrity} from './text-integrity';

/** Server-rendered images only; no model/API calls or publication. */
export async function renderZodiacBatch(data:{date:string;caption:string;signs:{sign:string;text:string}[]}, browserPath?:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||Number.isNaN(Date.parse(data.date+'T12:00:00Z'))||new Date(data.date+'T12:00:00Z').toISOString().slice(0,10)!==data.date)throw Error('Invalid date');
 assertTextIntegrity(data.caption);if(!data.caption.trim()||data.signs.length!==12||new Set(data.signs.map(x=>x.sign)).size!==12)throw Error('Invalid zodiac content');
 const signs=new Map(data.signs.map(x=>[x.sign,x.text]));
 const plates=ZODIAC.map(sign=>{const text=signs.get(sign);if(typeof text!=='string')throw Error('Missing zodiac sign');return {sign:sign as Sign,paragraphs:[text]}});
 const isVercel=process.env.VERCEL==='1';
 const executablePath=browserPath || (isVercel ? await chromium.executablePath('https://github.com/Sparticuz/chromium/releases/download/v149.0.0/chromium-v149.0.0-pack.x64.tar') : '');
 if(!executablePath)throw Error('Browser unavailable');
 const args=isVercel?chromium.args:['--no-sandbox'];
 const date=new Intl.DateTimeFormat('es-AR',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(data.date+'T12:00:00Z'));
 const cover=await renderZodiacCover('Hor\u00f3scopo diario',date,executablePath,{},args);
 const images=await renderZodiacSigns(plates,executablePath,{},args);
 return [cover,...images];
}
