import { sanitizeContentVariable, smartTrim, horoscopeDateLabel } from './whatsapp-content';

export const LEGACY_SINGLE_TEMPLATE_SID = 'HXc4e11f395be8fd92f6a81f1c47abe38a';
export const SINGLE_TEMPLATE_NAME = 'id_astral_lectura_diaria_v4';
export const LEGACY_SINGLE_TEMPLATE_BODY = '🌙 *Tu lectura personal del {{1}}*\n→ {{2}}\n\n*Los movimientos de tu día*\n✦ {{3}}\n✦ {{4}}\n\n{{5}}\n\n{{6}}\n\n{{7}}\n\n→ {{8}}\n\nTu lectura completa te espera en tu espacio personal:\n{{9}}\n\nID Astral';
export const SINGLE_TEMPLATE_BODY = '*Lectura del {{1}}*\n*{{2}}*\n\n{{3}}\n\n{{4}}\n\n{{5}}\n\n*Para hoy:* {{6}}\n\nTu lectura completa está disponible en tu espacio personal:\n{{7}}\n\nID Astral';
export const BUTTON_TEMPLATE_NAME = 'id_astral_lectura_diaria_boton_v5';
export const BUTTON_TEMPLATE_BODY = SINGLE_TEMPLATE_BODY.replace(':\n{{7}}', '.');
export const BUTTON_TEMPLATE_TITLE = 'Ver mi lectura completa';
export const BUTTON_TEMPLATE_URL = 'https://idastral.com/lectura/{{7}}';
export type ReadingPresentation = 'text' | 'button';
export type SingleReading = {
  format: 'single_v1';
  theme: string;
  influences: [string, string];
  paragraphs: [string, string, string];
  closing: string;
};
// Enforce the shape at generation time, not only after receiving free-form JSON.
const briefSchema = {
  type:'object',additionalProperties:false,
  properties:{
    theme:{type:'string',minLength:5,maxLength:80},
    influences:{type:'array',items:{type:'string',minLength:5,maxLength:90},minItems:2,maxItems:2},
    paragraphs:{type:'array',items:{type:'string',minLength:5,maxLength:210},minItems:3,maxItems:3},
    closing:{type:'string',minLength:5,maxLength:80},
  },
  required:['theme','influences','paragraphs','closing'],
};
export function readingResponseFormat(includeFull:boolean) {
  return {type:'json_schema',json_schema:{name:includeFull?'personal_daily_reading':'personal_reading_summary',strict:true,schema:{
    type:'object',additionalProperties:false,
    properties:includeFull?{full:{type:'string',minLength:500},whatsapp:briefSchema}:{whatsapp:briefSchema},
    required:includeFull?['full','whatsapp']:['whatsapp'],
  }}};
}
export function isSingleReading(raw: string | null | undefined): boolean {
  try { return JSON.parse(raw || 'null')?.format === 'single_v1'; } catch { return false; }
}
export function parseSingleReading(value: unknown): SingleReading {
  const v = value as Partial<SingleReading> | null;
  if (!v || !Array.isArray(v.influences) || v.influences.length !== 2 ||
      !Array.isArray(v.paragraphs) || v.paragraphs.length !== 3 ||
      ![v.theme, ...v.influences, ...v.paragraphs, v.closing].every(s => typeof s === 'string' && s.trim().length >= 5)) {
    throw new Error('Lectura breve incompleta');
  }
  const clean = (s: string, max: number) => smartTrim(sanitizeContentVariable(s).replace(/https?:\/\/\S+/gi, ''), max);
  return {
    format: 'single_v1', theme: clean(v.theme!, 80),
    influences: v.influences.map(s => clean(s, 90)) as [string, string],
    paragraphs: v.paragraphs.map(s => clean(s, 210)) as [string, string, string],
    closing: clean(v.closing!, 80),
  };
}
export function singleReadingVariables(reading: SingleReading, date: string, url: string, contentSid?: string, presentation: ReadingPresentation = 'text') {
  horoscopeDateLabel(date); // Reject invalid dates, including rollover.
  const r = parseSingleReading(reading);
  const legacy = contentSid === LEGACY_SINGLE_TEMPLATE_SID;
  const label = new Intl.DateTimeFormat('es-AR', legacy
    ? {weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}
    : {day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(date + 'T12:00:00Z'));
  if (!/^https:\/\//.test(url) || url.length > 250) throw new Error('Enlace de lectura inválido');
  const variables: Record<string,string> = legacy
    ? {'1':label[0].toUpperCase()+label.slice(1),'2':r.theme,'3':r.influences[0],'4':r.influences[1],'5':r.paragraphs[0],'6':r.paragraphs[1],'7':r.paragraphs[2],'8':r.closing,'9':url}
    : {'1':label,'2':r.theme,'3':r.paragraphs[0],'4':r.paragraphs[1],'5':r.paragraphs[2],'6':r.closing,'7':url};
  if (presentation === 'button') {
    const target = new URL(url);
    if (target.origin !== 'https://idastral.com' || !/^\/lectura\/[0-9a-f-]{36}$/.test(target.pathname) || !target.searchParams.get('t') || target.hash) {
      throw new Error('El botón requiere un enlace personal de ID Astral');
    }
    variables['7'] = target.pathname.slice('/lectura/'.length) + target.search;
  }
  const body = presentation === 'button' ? BUTTON_TEMPLATE_BODY : legacy ? LEGACY_SINGLE_TEMPLATE_BODY : SINGLE_TEMPLATE_BODY;
  const text = body.replace(/\{\{(\d+)\}\}/g, (_, key) => variables[key]);
  if (text.length > (presentation === 'button' ? 1024 : 1600)) throw new Error('La lectura excede el límite completo de WhatsApp');
  return {variables,text};
}
export const SINGLE_READING_PROMPT = `
El campo "whatsapp" debe ser un objeto con theme, influences (exactamente dos textos), paragraphs (exactamente tres textos) y closing.
Es una lectura editorial breve, completa y personalizada, no un índice de la lectura extensa.
theme: idea central clara y concreta, hasta 65 caracteres. Se ve al comienzo del mensaje: no uses un listado de conceptos ni jerga abstracta.
influences: dos aspectos o posiciones relevantes REALES provistos en los datos, hasta 90 caracteres cada uno. Diferenciá tránsito y planeta natal. No inventes ingresos, fases lunares ni eventos.
paragraphs: tres párrafos cortos, de 150 a 210 caracteres cada uno. Conectá los factores con experiencias cotidianas y una orientación práctica, con voz cálida, sensible y natural, español rioplatense. Evitá frases vacías, determinismo y promesas.
closing: una orientación práctica breve que complete la etiqueta "Para hoy:", hasta 80 caracteres. Sin despedidas comerciales. Los aspectos técnicos se conservan en los datos, pero el mensaje muestra directamente su interpretación cotidiana.
Sin títulos, emojis, URLs, fecha, saltos de línea ni markdown dentro de cada valor: la plantilla añade el formato.
La fecha y el enlace a la lectura extensa se agregan automáticamente. No copies textos de otros autores.
`;
