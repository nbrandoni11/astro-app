import { BUTTON_TEMPLATE_BODY, BUTTON_TEMPLATE_NAME, BUTTON_TEMPLATE_TITLE, BUTTON_TEMPLATE_URL, LEGACY_SINGLE_TEMPLATE_SID, SINGLE_TEMPLATE_BODY, SINGLE_TEMPLATE_NAME, singleReadingVariables } from './single-reading';

export async function contentApi(path: string, body?: unknown) {
  const response = await fetch('https://content.twilio.com/v1/' + path, {
    method:body ? 'POST' : 'GET',
    headers:{Authorization:'Basic '+Buffer.from(process.env.TWILIO_ACCOUNT_SID+':'+process.env.TWILIO_AUTH_TOKEN).toString('base64'), ...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}), cache:'no-store', signal:AbortSignal.timeout(20000)
  });
  const data = await response.json();
  if (!response.ok) throw new Error('Twilio Content API: ' + (data.code || response.status) + ' ' + (data.message || 'Solicitud rechazada'));
  return data;
}
export async function findSingleTemplate() {
  let path = 'Content?PageSize=100';
  for (let page=0;page<10;page++) {
    const data = await contentApi(path);
    const found = data.contents?.find((c: {friendly_name:string;types?:Record<string,{body?:string}>}) => c.friendly_name===SINGLE_TEMPLATE_NAME && c.types?.['twilio/text']?.body===SINGLE_TEMPLATE_BODY);
    if (found) return found as {sid:string};
    if (!data.meta?.next_page_url) return null;
    const next = new URL(data.meta.next_page_url);
    if (next.origin !== 'https://content.twilio.com' || !next.pathname.startsWith('/v1/')) throw new Error('Paginación de Twilio inválida');
    path = next.pathname.slice(4) + next.search;
  }
  throw new Error('No se pudo completar la búsqueda de plantilla');
}
export async function singleTemplateStatus() {
  const template = await findSingleTemplate();
  if (!template) return {sid:null,status:'missing',category:null,rejectionReason:null};
  const approval = await contentApi('Content/'+template.sid+'/ApprovalRequests');
  const w = approval.whatsapp || {};
  return {sid:template.sid,status:w.status || 'unsubmitted',category:w.category || null,rejectionReason:w.rejection_reason || null};
}
export async function approvedSingleTemplate() {
  const result = await singleTemplateStatus();
  if (result.status.toLowerCase() === 'approved' && result.sid) return result.sid;
  // Keep existing deliveries working while Meta reviews the new presentation.
  const legacy = await contentApi('Content/'+LEGACY_SINGLE_TEMPLATE_SID+'/ApprovalRequests');
  if (legacy.whatsapp?.status?.toLowerCase() === 'approved') return LEGACY_SINGLE_TEMPLATE_SID;
  throw new Error('No hay una plantilla de lectura aprobada disponible');
}
export async function provisionSingleTemplate() {
  let template = await findSingleTemplate();
  if (!template) {
    const sample = singleReadingVariables({
      format:'single_v1',theme:'Darle espacio a lo que sentís también ordena tus prioridades.',
      influences:['La Luna activa tu Mercurio natal','Venus favorece el diálogo con tu Júpiter natal'],
      paragraphs:['Una conversación puede ayudarte a reconocer algo que venías dejando para después. Antes de responder por costumbre, escuchá qué necesitás expresar con más claridad.',
        'En tus proyectos, elegí una tarea concreta y dale tiempo. Resolver un pendiente pequeño puede dejarte más espacio para distinguir lo urgente de lo que realmente te importa.',
        'En los vínculos, una pregunta sincera puede abrir más que una explicación larga. Podés acercarte sin tener todas las respuestas: también hay cuidado en escuchar.'],
      closing:'No hace falta resolverlo todo para dar un paso con sentido.'
    },'2026-12-25','https://idastral.com/panel');
    template = await contentApi('Content',{friendly_name:SINGLE_TEMPLATE_NAME,language:'es',variables:sample.variables,types:{'twilio/text':{body:SINGLE_TEMPLATE_BODY}}});
  }
  const status = await singleTemplateStatus();
  if (status.status === 'unsubmitted') {
    await contentApi('Content/'+template!.sid+'/ApprovalRequests/whatsapp',{name:SINGLE_TEMPLATE_NAME,category:'MARKETING'});
  }
  return singleTemplateStatus();
}

// A versioned button template is optional until Meta approves it. Current sends
// keep their existing text/legacy template if the candidate is unavailable.
export async function findButtonTemplate() {
  let path = 'Content?PageSize=100';
  for (let page=0; page<10; page++) {
    const data = await contentApi(path);
    const found = data.contents?.find((c: any) => {
      const card = c.types?.['twilio/card'];
      return c.friendly_name === BUTTON_TEMPLATE_NAME && c.language === 'es' &&
        card?.title === BUTTON_TEMPLATE_BODY && (!card.media || card.media.length === 0) && !card.subtitle &&
        card.actions?.length === 1 && card.actions[0].type === 'URL' &&
        card.actions[0].title === BUTTON_TEMPLATE_TITLE && card.actions[0].url === BUTTON_TEMPLATE_URL;
    });
    if (found) return found as {sid:string};
    if (!data.meta?.next_page_url) return null;
    const next = new URL(data.meta.next_page_url);
    if (next.origin !== 'https://content.twilio.com' || !next.pathname.startsWith('/v1/')) throw new Error('Paginación de Twilio inválida');
    path = next.pathname.slice(4) + next.search;
  }
  throw new Error('No se pudo completar la búsqueda de plantilla');
}
export async function buttonTemplateStatus() {
  const template = await findButtonTemplate();
  if (!template) return {sid:null,status:'missing',category:null,rejectionReason:null};
  const approval = await contentApi('Content/'+template.sid+'/ApprovalRequests');
  const w = approval.whatsapp || {};
  return {sid:template.sid,status:w.status || 'unsubmitted',category:w.category || null,rejectionReason:w.rejection_reason || null};
}
export async function approvedSingleDeliveryTemplate():Promise<{sid:string;presentation:'text'|'button'}> {
  try {
    const candidate = await buttonTemplateStatus();
    if (candidate.sid && candidate.status.toLowerCase() === 'approved') return {sid:candidate.sid,presentation:'button'};
  } catch (error) {
    console.warn('[whatsapp-template] Button approval unavailable; keeping current template');
  }
  return {sid:await approvedSingleTemplate(),presentation:'text'};
}
export async function provisionButtonTemplate() {
  let template = await findButtonTemplate();
  if (!template) {
    // Public, fictional examples only; never submit a customer's signed link.
    const variables = {
      '1':'28 de diciembre',
      '2':'Darle espacio a lo que sentís también ordena tus prioridades.',
      '3':'Una conversación puede ayudarte a reconocer algo que venías dejando para después. Antes de responder por costumbre, escuchá qué necesitás expresar con más claridad.',
      '4':'En tus proyectos, elegí una tarea concreta y dale tiempo. Resolver un pendiente pequeño puede dejarte más espacio para distinguir lo urgente de lo que realmente te importa.',
      '5':'En los vínculos, una pregunta sincera puede abrir más que una explicación larga. Podés acercarte sin tener todas las respuestas: también hay cuidado en escuchar.',
      '6':'No hace falta resolverlo todo para dar un paso con sentido.',
      '7':'ejemplo',
    };
    template = await contentApi('Content', {friendly_name:BUTTON_TEMPLATE_NAME,language:'es',variables,
      types:{'twilio/card':{title:BUTTON_TEMPLATE_BODY,actions:[{type:'URL',title:BUTTON_TEMPLATE_TITLE,url:BUTTON_TEMPLATE_URL}]}}});
  }
  const state = await buttonTemplateStatus();
  if (state.status === 'unsubmitted') {
    await contentApi('Content/'+template!.sid+'/ApprovalRequests/whatsapp',{name:BUTTON_TEMPLATE_NAME,category:'MARKETING'});
  }
  return {...await buttonTemplateStatus(),automaticSwitch:true};
}
