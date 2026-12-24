import {parseModelJson} from './model-json';
import {assertTextIntegrity} from './text-integrity';
﻿import { ZODIAC, prepareSolarInterpretations, type Planet, type Aspect } from './zodiac-solar';
export const keys = ['sinopsis','general','amor','trabajo_dinero','bienestar','consejo','caption'] as const;
export function combinedPrompt(generalPrompt: string, sky: Planet[], aspects: Aspect[]) {
 const sources=prepareSolarInterpretations(sky,aspects);
 return `${generalPrompt}\n\nADICIÓN AL FORMATO: Conservá las siete claves generales anteriores exactamente como se solicitan, con las mismas reglas y extensiones. Agregá una clave zodiac con {"caption":"...","signs":{"Aries":{"text":"...","placements":[0],"aspects":[0]}, ...}}. Las reglas de no usar casas aplican solo al contenido general; para signos usá las casas solares calculadas abajo. Completa los doce campos fijos de signs, con las claves en inglés que exige el esquema. No incluyas la propiedad sign dentro de cada campo. Cada text en español, objetivo editorial de 50 a 65 palabras en un único párrafo; la extensión es orientativa. Complementá la lectura general específicamente según casas y tránsitos, sin estereotipos, determinismo ni frases motivacionales genéricas. No menciones planetas, signos, casas, aspectos ni otros tecnicismos en text; mantené la fundamentación en las referencias. placements y aspects son índices enteros en los arreglos respectivos del signo, sin repetir; elegí al menos una posición y los aspectos relevantes si existen. No inventes datos. La caption zodiacal es distinta de la general y respeta la personalidad, tuteo internacional, seguridad editorial y pautas flexibles del caption general: 40 a 70 palabras, ampliables si aportan valor. Abrí con una situación, reflexión, emoción o pregunta cotidiana concreta sin suponer vivencias; vinculala con uno o dos aspectos reales de los datos suministrados y explicalos de forma sencilla y útil, sin inventar. Alterná estructuras y aperturas. Integrá naturalmente astrología, horóscopo diario, signos y tránsitos relevantes, sin forzarlos. Priorizá una invitación natural a compartir cuando corresponda, sin forzar preguntas ni llamadas a la acción. Cuando sea natural podés referir al carrusel general o a idastral.com, sin forzar menciones ni desplazar un cierre emotivo genuino; incluí entre 3 y 5 hashtags específicos y relevantes. Estas pautas son orientativas y no condiciones de rechazo. Ejemplo zodiacal aprobado SOLO como referencia de voz y libertad narrativa; no copies su estructura ni uses sus datos astrológicos salvo que coincidan con los datos reales del día: Hay quienes encuentran tranquilidad en tener un plan y quienes descubren sus mejores oportunidades cuando algo inesperado sucede.\n\nHoy, la tensión entre Marte y Urano puede manifestarse de diferentes maneras en cada signo: en nuestras relaciones, en el trabajo o en las decisiones que venimos postergando.\n\nDescubre qué área de tu vida merece una mirada diferente y comparte la lectura con esa persona a la que siempre intentas comprender un poco más.\n\n#HoróscopoPorSigno #SignosDelZodiaco #AstrologíaDiaria #Autoconocimiento Los índices comienzan en cero. Datos calculados:\n${JSON.stringify(sources)}`;
}
export function parseCombinedGeneral(output:string) {
 const obj: unknown=parseModelJson(output);
 if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw Error('Respuesta inválida');
 const root=obj as Record<string,unknown>;
 const general={} as Record<typeof keys[number],string>;
 for(const k of keys){if(typeof root[k]!=='string'||!(root[k] as string).trim())throw Error('Contenido general incompleto');assertTextIntegrity(root[k] as string);general[k]=root[k] as string;}
 return {root,general};
}
function inspectZodiac(root:Record<string,unknown>,sky:Planet[],aspects:Aspect[]){
 const input=prepareSolarInterpretations(sky,aspects);
 const z=record(root.zodiac);
 const rawSigns=z.signs;
 const entries:Record<string,unknown>[]=Array.isArray(rawSigns)?rawSigns.map(record):ZODIAC.flatMap(sign=>Object.hasOwn(record(rawSigns),sign)?[{...record(record(rawSigns)[sign]),sign}]:[]);
 const validate=(item: unknown)=>{
  if(!item || typeof item!=='object' || Array.isArray(item))throw Error('Signo inválido');
  const x=item as Record<string,unknown>;
  if(typeof x.sign!=='string'||!ZODIAC.includes(x.sign as typeof ZODIAC[number]))throw Error('Signo duplicado o inválido');
  if(typeof x.text!=='string')throw Error('Texto inválido');
  assertTextIntegrity(x.text);
  const text=x.text.trim(), paragraphs=text.split(/\n\s*\n/).filter(Boolean).length;
  if(paragraphs!==1)throw Error('Párrafos zodiacales inválidos');
  const sentences=text.split(/[.!?]+/u).map(x=>x.trim().toLocaleLowerCase('es')).filter(Boolean);
  if(sentences.length<2)throw Error('Texto zodiacal requiere dos frases');
  if(new Set(sentences).size!==sentences.length)throw Error('Texto zodiacal repetido');
  // Reject explicit technical claims: references are checked structurally, not inferred from prose.
  if(/\b(?:sol|luna|mercurio|venus|marte|júpiter|saturno|urano|neptuno|plutón|aries|tauro|géminis|cáncer|leo|virgo|libra|escorpio|sagitario|capricornio|acuario|piscis|conjunción|oposición|trígono|cuadratura|sextil|retrógrad[oa]s?|casas?)\b/iu.test(text))throw Error('Referencia técnica en texto zodiacal');
  const source=input.find(s=>s.sign===x.sign)!;
  const check=(v:unknown,max:number,required:boolean):number[]=>{if(!Array.isArray(v)||(required&&!v.length)||v.some(i=>!Number.isInteger(i)||i<0||i>=max)||new Set(v).size!==v.length)throw Error('Referencia inexistente');return v as number[]};
  const pi=check(x.placements,source.placements.length,true), ai=check(x.aspects,source.aspects.length,false);
  return {sign:x.sign,text,evidence:{system:source.system,placements:pi.map(i=>source.placements[i]),aspects:ai.map(i=>source.aspects[i])}};
 };
 const fields:Record<string,unknown>={},errors:Record<string,string>={};
 const signs:ReturnType<typeof validate>[]=[];
 if(validText(z.caption))fields.zodiacCaption=z.caption;else errors.zodiacCaption='ZODIAC_INCOMPLETE';
 for(const sign of ZODIAC){
  const candidates=entries.filter(item=>item.sign===sign);
  const good=new Map<string,{raw:unknown; parsed:ReturnType<typeof validate>}>();
  let reason='ZODIAC_INCOMPLETE';
  for(const item of candidates){try{
   const parsed=validate(item);
   good.set(JSON.stringify(parsed),{raw:{text:item.text,placements:item.placements,aspects:item.aspects},parsed});
  }catch(error){reason=zodiacErrorCode(error)}}
  if(good.size===1){const item=[...good.values()][0];fields[sign]=item.raw;signs.push(item.parsed)}
  else errors[sign]=good.size?'ZODIAC_SIGN_DUPLICATE_OR_INVALID':reason;
 }
 return {fields,errors,zodiac:typeof fields.zodiacCaption==='string'&&signs.length===12?{version:1,caption:fields.zodiacCaption,signs}:null};
}
function record(x:unknown):Record<string,unknown>{return x && typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{}}
function validText(x:unknown):x is string {if(typeof x!=='string'||!x.trim())return false;try{assertTextIntegrity(x);return true}catch{return false}}
export function inspectCombined(output:string,sky:Planet[],aspects:Aspect[]){
 let root:Record<string,unknown>={};try{root=record(parseModelJson(output))}catch{/* Missing fields handled individually. */}
 const {fields,errors,zodiac}=inspectZodiac(root,sky,aspects);
 const general={} as Record<typeof keys[number],string>;
 for(const k of keys){const value=root[k];if(validText(value)){fields[k]=value;general[k]=value}else errors[k]='GENERAL_FIELD_INVALID'}
 return {fields,errors,general:keys.every(k=>Object.hasOwn(general,k))?general:null,zodiac};
}
export function parseCombinedZodiac(output:string,sky:Planet[],aspects:Aspect[]){
 const {zodiac,errors}=inspectZodiac(record(parseModelJson(output)),sky,aspects);
 if(!zodiac)throw Error(Object.values(errors)[0]??'ZODIAC_INCOMPLETE');
 return zodiac;
}
export function mergeCombinedRepair(fields:Record<string,unknown>,errors:Record<string,string>,reply:string){
 const repaired=record(parseModelJson(reply)),merged={...fields};
 for(const k of Object.keys(errors))if(Object.hasOwn(repaired,k))merged[k]=repaired[k];
 return JSON.stringify({...Object.fromEntries(keys.map(k=>[k,merged[k]])),zodiac:{caption:merged.zodiacCaption,signs:Object.fromEntries(ZODIAC.map(k=>[k,merged[k]]))}});
}

export function parseCombinedResponse(output:string,sky:Planet[],aspects:Aspect[]){
 const {general}=parseCombinedGeneral(output);const zodiac=parseCombinedZodiac(output,sky,aspects);return {general,zodiac};
}
/** General and zodiac validation are independent; callers may keep either valid result. */
export function parseCombinedIndependent(output:string,sky:Planet[],aspects:Aspect[]){
 const {general,zodiac,errors}=inspectCombined(output,sky,aspects);
 return {general,generalStatus:general?'ready' as const:'invalid' as const,generalError:general?null:'GENERAL_INVALID',zodiac,zodiacStatus:zodiac?'ready' as const:'invalid' as const,zodiacError:zodiac?null:Object.entries(errors).find(([k])=>!keys.some(g=>g===k))?.[1]??'ZODIAC_INCOMPLETE'};

}

/** Allowlisted diagnostic only: never persist arbitrary text, secrets or URLs. */
export function zodiacErrorCode(error:unknown):string {
 const message=error instanceof Error?error.message:'';
 const length=message.match(/^Extensión zodiacal inválida: (Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces) \((\d{1,3}) palabras\)$/);
 if(length)return 'ZODIAC_LENGTH:'+length[1]+':'+length[2];
 const codes:Record<string,string>={'Contenido zodiacal incompleto':'ZODIAC_INCOMPLETE','Signo inválido':'ZODIAC_SIGN_INVALID','Signo duplicado o inválido':'ZODIAC_SIGN_DUPLICATE_OR_INVALID','Texto inválido':'ZODIAC_TEXT_INVALID','Texto zodiacal repetido':'ZODIAC_TEXT_REPEATED','Texto zodiacal requiere dos frases':'ZODIAC_TEXT_TOO_FEW_SENTENCES','Párrafos zodiacales inválidos':'ZODIAC_PARAGRAPHS_INVALID','Referencia técnica en texto zodiacal':'ZODIAC_TECHNICAL_TEXT','Referencia inexistente':'ZODIAC_EVIDENCE_INVALID','Invalid or corrupted text encoding':'ZODIAC_ENCODING_INVALID','Zodiac data mismatch':'ZODIAC_EVIDENCE_MISMATCH','Zodiac data not ready':'ZODIAC_NOT_READY','Daily content not ready':'ZODIAC_DAILY_NOT_READY','Zodiac images not ready':'ZODIAC_ASSETS_NOT_READY','Cannot initialize zodiac content':'ZODIAC_INIT_FAILED','Cannot read zodiac status':'ZODIAC_STATUS_READ_FAILED','Zodiac rendering in progress':'ZODIAC_RENDER_IN_PROGRESS','Cannot claim zodiac rendering':'ZODIAC_RENDER_CLAIM_FAILED','Zodiac render lease lost':'ZODIAC_RENDER_LEASE_LOST','Cannot mark zodiac ready':'ZODIAC_ASSETS_SAVE_FAILED','Unable to store zodiac image':'ZODIAC_STORAGE_WRITE_FAILED','Unable to sign zodiac images':'ZODIAC_STORAGE_SIGN_FAILED','Publisher configuration missing':'ZODIAC_PUBLISHER_CONFIG_MISSING'};
 const overflow=message.match(/^Text overflow or font unavailable: (Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)$/);
 if(overflow)return 'ZODIAC_TEXT_OVERFLOW:'+overflow[1];
 if(message==='Cover overflow or font unavailable')return 'ZODIAC_COVER_OVERFLOW';
 if(/^(Protocol error|Failed to launch|Browser unavailable)/i.test(message))return 'ZODIAC_BROWSER_RENDER_FAILED';
 if(message==='Zodiac connection invalid')return 'ZODIAC_CONNECTION_INVALID';
 if(message==='Zodiac connection unverified')return 'ZODIAC_CONNECTION_UNVERIFIED';
 return codes[message]??'ZODIAC_UNEXPECTED_ERROR';
}
