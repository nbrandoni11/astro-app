import {readFile} from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import {ZODIAC, type Sign} from '../src/lib/zodiac-solar';
import {assertTextIntegrity} from '../src/lib/text-integrity';
export type ZodiacPlate={sign:Sign;paragraphs:string[]};
export type VisualOptions={backgroundDirectory:string;overlay:number;contentWidth:number;titleSize:number;bodySize:number;lineHeight:number;color:string};
export const defaultVisual:VisualOptions={backgroundDirectory:'public/zodiac-backgrounds',overlay:0.55,contentWidth:76,titleSize:80,bodySize:42,lineHeight:1.2,color:'#f8f3ed'};
const labels=['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'];
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
/** Split on sentence boundaries, choosing the most balanced two blocks without changing wording. */
export function splitZodiacParagraphs(text:string):string[]{
 const parts=Array.from(new Intl.Segmenter('es',{granularity:'sentence'}).segment(text),x=>x.segment.trim()).filter(Boolean);
 if(parts.length<2)throw Error('No hay suficientes frases para separar en p?rrafos');
 const words=(x:string)=>x.trim().split(/\s+/u).length;
 let best=1,delta=Infinity;
 for(let i=1;i<parts.length;i++){const d=Math.abs(words(parts.slice(0,i).join(' '))-words(parts.slice(i).join(' ')));if(d<delta){best=i;delta=d;}}
 return [parts.slice(0,best).join(' '),parts.slice(best).join(' ')];
}
/** Independent offline renderer; caller owns inputs, browser executable, and output storage. */
export async function renderZodiacSigns(plates:ZodiacPlate[],executablePath:string,options:Partial<VisualOptions>={}, launchArgs:string[]=['--no-sandbox']){
 const v={...defaultVisual,lineHeight:1.27,...options};if(v.overlay<0||v.overlay>1||v.contentWidth<=0||v.contentWidth>100||v.titleSize<=0||v.bodySize<=0||v.lineHeight<=0||!/^#[\da-f]{6}$/i.test(v.color))throw Error('Invalid visual options');
 if(plates.length!==12||plates.some((p,i)=>p.sign!==ZODIAC[i]||p.paragraphs.length!==1||!p.paragraphs[0].trim()||p.paragraphs[0].trim().split(/\s+/).length<45||p.paragraphs[0].trim().split(/\s+/).length>75||/\n\s*\n/.test(p.paragraphs[0])))throw Error('Expected twelve ordered zodiac plates of 45 to 75 words in one paragraph');
 const font=(await readFile(path.join(process.cwd(),'public/fonts/EBGaramond-Regular.ttf'))).toString('base64');const titleFont=(await readFile(path.join(process.cwd(),'public/fonts/EBGaramond-Variable.ttf'))).toString('base64');const browser=await puppeteer.launch({executablePath,headless:true,args:launchArgs});
 try{const page=await browser.newPage();await page.setViewport({width:1080,height:1350,deviceScaleFactor:1});const images:Buffer[]=[];
 for(const [i,p] of plates.entries()){assertTextIntegrity(p.paragraphs[0]);assertTextIntegrity(labels[i]);const paragraphs=splitZodiacParagraphs(p.paragraphs[0]);const bg=(await readFile(path.join(v.backgroundDirectory,`${p.sign.toLowerCase()}.png`))).toString('base64');
 await page.setContent(`<meta charset="utf-8"><style>@font-face{font-family:'EB Garamond';src:url(data:font/ttf;base64,${font});font-weight:400}@font-face{font-family:'EB Garamond Title';src:url(data:font/ttf;base64,${titleFont});font-weight:600}*{box-sizing:border-box}body{margin:0;width:1080px;height:1350px;background:linear-gradient(rgba(0,0,0,${v.overlay}),rgba(0,0,0,${v.overlay})),url(data:image/png;base64,${bg}) center/cover no-repeat;color:${v.color};display:flex;align-items:center;justify-content:center}.content{width:${v.contentWidth}%;text-align:left}h1{font-family:'EB Garamond Title';font-weight:600;font-size:${v.titleSize}px;line-height:1.05;margin:0 0 40px}p{font-family:'EB Garamond';font-weight:400;font-size:${v.bodySize}px;line-height:${v.lineHeight};margin:0 0 32px}p:last-child{margin-bottom:0}</style><main class="content"><h1>${labels[i]}</h1>${paragraphs.map(x=>`<p>${escape(x)}</p>`).join('')}</main>`);
 const valid=await page.evaluate(async()=>{await document.fonts.ready;const titleFaces=await document.fonts.load('600 80px \"EB Garamond Title\"');if(!titleFaces.length||titleFaces.some(f=>f.status!=='loaded'))return false;const el=document.querySelector('.content')!;const r=el.getBoundingClientRect();return r.top>=100&&r.bottom<=1250&&r.left>=100&&r.right<=980&&el.scrollWidth<=el.clientWidth&&document.fonts.check('42px "EB Garamond"')});if(!valid)throw Error(`Text overflow or font unavailable: ${p.sign}`);images.push(Buffer.from(await page.screenshot({type:'jpeg',quality:94})));}return images;
 }finally{await browser.close()}
}

/** Render the zodiac cover independently, without changing sign backgrounds. */
export async function renderZodiacCover(title:string,date:string,executablePath:string,options:Partial<VisualOptions>={}, launchArgs:string[]=['--no-sandbox']) {
 const v={...defaultVisual,...options};
 assertTextIntegrity(title);assertTextIntegrity(date);
 if(!title.trim()||!date.trim()||v.overlay<0||v.overlay>1||v.contentWidth<=0||v.contentWidth>100||!/^#[\da-f]{6}$/i.test(v.color))throw Error('Invalid cover options');
 const font=(await readFile(path.join(process.cwd(),'public/fonts/EBGaramond-Regular.ttf'))).toString('base64');
 const titleFont=(await readFile(path.join(process.cwd(),'public/fonts/EBGaramond-Variable.ttf'))).toString('base64');
 const bg=(await readFile(path.join(v.backgroundDirectory,'cover.png'))).toString('base64');
 const browser=await puppeteer.launch({executablePath,headless:true,args:['--no-sandbox']});
 try {const page=await browser.newPage();await page.setViewport({width:1080,height:1350,deviceScaleFactor:1});
 await page.setContent(`<meta charset="utf-8"><style>@font-face{font-family:'EB Garamond';src:url(data:font/ttf;base64,${font});font-weight:400}@font-face{font-family:'EB Garamond Title';src:url(data:font/ttf;base64,${titleFont});font-weight:600}*{box-sizing:border-box}body{margin:0;width:1080px;height:1350px;background:linear-gradient(rgba(0,0,0,${v.overlay}),rgba(0,0,0,${v.overlay})),url(data:image/png;base64,${bg}) center/cover no-repeat;color:${v.color};display:flex;align-items:center;justify-content:center}.content{width:${v.contentWidth}%;text-align:left}h1{font-family:'EB Garamond Title';font-weight:600;font-size:${v.titleSize}px;line-height:1.05;margin:0 0 40px}p{font-family:'EB Garamond';font-size:${v.bodySize}px;line-height:${v.lineHeight};margin:0}</style><main class="content"><h1>${escape(title)}</h1><p>${escape(date)}</p></main>`);
 const valid=await page.evaluate(async()=>{await document.fonts.ready;const titleFaces=await document.fonts.load('600 80px \"EB Garamond Title\"');if(!titleFaces.length||titleFaces.some(f=>f.status!=='loaded'))return false;const el=document.querySelector('.content')!;const r=el.getBoundingClientRect();return r.top>=100&&r.bottom<=1250&&r.left>=100&&r.right<=980&&el.scrollWidth<=el.clientWidth&&document.fonts.check('42px "EB Garamond"')});if(!valid)throw Error('Cover overflow or font unavailable');return Buffer.from(await page.screenshot({type:'jpeg',quality:94}));
 } finally {await browser.close()}
}
