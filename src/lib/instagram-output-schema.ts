import {ZODIAC} from './zodiac-solar';
/** Structured Outputs constrains the wire shape; semantic and astrological checks remain local. */
const sign={type:'object',properties:{text:{type:'string'},placements:{type:'array',items:{type:'integer'}},aspects:{type:'array',items:{type:'integer'}}},required:['text','placements','aspects'],additionalProperties:false};
const fixedSigns={type:'object',properties:Object.fromEntries(ZODIAC.map(name=>[name,sign])),required:[...ZODIAC],additionalProperties:false};
const general={sinopsis:{type:'string'},general:{type:'string'},amor:{type:'string'},trabajo_dinero:{type:'string'},bienestar:{type:'string'},consejo:{type:'string'},caption:{type:'string'}};
export const instagramGeneralSchema={type:'object',properties:general,required:Object.keys(general),additionalProperties:false};
export const instagramCombinedSchema={type:'object',properties:{...general,zodiac:{type:'object',properties:{caption:{type:'string'},signs:fixedSigns},required:['caption','signs'],additionalProperties:false}},required:[...Object.keys(general),'zodiac'],additionalProperties:false};
export function instagramRepairSchema(fields:string[]){
 const allowed:Record<string,unknown>={...general,zodiacCaption:{type:'string'},...Object.fromEntries(ZODIAC.map(name=>[name,sign]))};
 if(!fields.length||fields.some(key=>!Object.hasOwn(allowed,key)))throw Error('Invalid repair fields');
 return {type:'object',properties:Object.fromEntries(fields.map(key=>[key,allowed[key]])),required:fields,additionalProperties:false};
}
