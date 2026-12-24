/** Pure solar whole-sign model. Input is the already-calculated general sky and aspects. */
export const ZODIAC = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'] as const;
export type Sign = typeof ZODIAC[number];
export type Planet = {planet:string;sign:string;degree:number;fullDegree:number;retrograde:boolean};
export type Aspect = {planet1:string;planet2:string;aspect:string;orb:number};
export const HOUSE_AREAS = ['identidad e iniciativa','recursos y valores','comunicación y aprendizaje','hogar y raíces','creatividad y disfrute','rutinas y bienestar','pareja y asociaciones','recursos compartidos y transformación','estudios superiores y horizontes','vocación y vida pública','amistades y proyectos colectivos','descanso e introspección'] as const;
function signIndex(sign:string):number {const i=ZODIAC.indexOf(sign as Sign);if(i<0)throw new Error(`Signo desconocido: ${sign}`);return i}
export function solarHouse(sunSign:string, transitSign:string):number {return ((signIndex(transitSign)-signIndex(sunSign)+12)%12)+1}
export function prepareSolarInterpretations(sky:Planet[], aspects:Aspect[]) {
 const planets=new Map<string,Planet>();
 for(const p of sky){signIndex(p.sign);if(!p.planet||planets.has(p.planet)||!Number.isFinite(p.degree)||p.degree<0||p.degree>=30||!Number.isFinite(p.fullDegree)||p.fullDegree<0||p.fullDegree>=360||typeof p.retrograde!=='boolean')throw new Error('Posición planetaria inválida');planets.set(p.planet,p)}
 for(const a of aspects) if(!planets.has(a.planet1)||!planets.has(a.planet2)||a.planet1===a.planet2||!a.aspect||!Number.isFinite(a.orb)||a.orb<0)throw new Error('Aspecto inválido');
 return ZODIAC.map(sign=>{
  const placements=sky.map(p=>{const house=solarHouse(sign,p.sign);return {...p,house,area:HOUSE_AREAS[house-1]}});
  const lookup=new Map(placements.map(p=>[p.planet,p]));
  const connections=aspects.map(a=>({ ...a, first:lookup.get(a.planet1)!, second:lookup.get(a.planet2)! })).sort((a,b)=>a.orb-b.orb);
  return {sign,system:'solar-whole-sign' as const,placements,aspects:connections};
 });
}
/** Builds a combined, auditable request payload only; it does not perform network calls. */
export function prepareCombinedEditorialInput<T>(generalInput:T, sky:Planet[], aspects:Aspect[]) {
 return {general:generalInput,zodiac:prepareSolarInterpretations(sky,aspects),instructions:'Interpretar solo los datos calculados; no calcular ni inventar posiciones, casas o aspectos. Mantener el contrato editorial general existente. Interpretaciones zodiacales de 45 a 75 palabras. Conservar el fundamento por separado.'};
}
