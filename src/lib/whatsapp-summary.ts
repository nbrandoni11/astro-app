import { isSingleReading, parseSingleReading, readingResponseFormat, SINGLE_READING_PROMPT } from './single-reading';

export async function readingSummary(raw: string | null, full: string) {
  if (isSingleReading(raw)) return parseSingleReading(JSON.parse(raw!));
  if (!full?.trim()) throw new Error('Falta la lectura completa');
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method:'POST', headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gpt-4.1',temperature:0.5,response_format:readingResponseFormat(false),messages:[
      {role:'system',content:'Resumí exclusivamente la lectura proporcionada, sin agregar hechos o aspectos. Devolvé JSON con un único campo whatsapp. ' + SINGLE_READING_PROMPT},
      {role:'user',content:JSON.stringify({reading:full})}
    ]}), signal:AbortSignal.timeout(90000)
  });
  if (!response.ok) throw new Error('No se pudo preparar la lectura breve');
  const data = await response.json();
  return parseSingleReading(JSON.parse(data.choices?.[0]?.message?.content || 'null')?.whatsapp);
}
