const base = 'https://messaging.twilio.com/v2/Channels/Senders';
const intendedName = 'ID Astral';
type Sender = {
  sid:string; sender_id:string; status:string;
  profile?:{name?:string;display_name_status?:string;pending_display_name?:string;pending_display_name_status?:string;pending_display_name_status_date?:string};
  configuration?:{waba_id?:string};
  display_name_status?:string;
};
async function senderApi(url:string,body?:unknown) {
  const response=await fetch(url,{
    method:body?'POST':'GET',
    headers:{Authorization:'Basic '+Buffer.from(process.env.TWILIO_ACCOUNT_SID+':'+process.env.TWILIO_AUTH_TOKEN).toString('base64'),...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal:AbortSignal.timeout(20000),
  });
  const data=await response.json();
  if(!response.ok)throw new Error('Twilio Sender API: '+(data.code||response.status)+' '+String(data.message||'Solicitud rechazada').slice(0,350));
  return data;
}
async function configuredSender():Promise<Sender> {
  const number=process.env.TWILIO_WHATSAPP_NUMBER?.replace(/^whatsapp:/,'').trim();
  if(!number||!/^\+\d{8,15}$/.test(number))throw new Error('Remitente WhatsApp no configurado');
  let url=base+'?Channel=whatsapp&PageSize=100';
  for(let page=0;page<10;page++) {
    const data=await senderApi(url);
    const sender=data.senders?.find((s:Sender)=>s.sender_id==='whatsapp:'+number);
    if(sender) {
      if(!/^XE[0-9a-f]{32}$/i.test(sender.sid))throw new Error('Identificador de remitente inválido');
      return senderApi(base+'/'+sender.sid);
    }
    if(!data.meta?.next_page_url)break;
    const next=new URL(data.meta.next_page_url);
    if(next.origin!=='https://messaging.twilio.com'||next.pathname!=='/v2/Channels/Senders')throw new Error('Paginación de remitentes inválida');
    url=next.href;
  }
  throw new Error('No se encontró el remitente configurado');
}
function status(sender:Sender) {
  return {
    sid:sender.sid,number:sender.sender_id,status:sender.status,wabaId:sender.configuration?.waba_id??null,
    name:sender.profile?.name??null,
    displayNameStatus:sender.profile?.display_name_status??sender.display_name_status??null,
    pendingName:sender.profile?.pending_display_name??null,
    pendingNameStatus:sender.profile?.pending_display_name_status??null,
    pendingNameStatusDate:sender.profile?.pending_display_name_status_date??null,
  };
}
export async function whatsappSenderStatus() {
  return status(await configuredSender());
}
export async function requestAstralDisplayName() {
  const sender=await configuredSender();
  // This operation can only request the brand name for the configured production sender.
  const result=await senderApi(base+'/'+sender.sid,{profile:{name:intendedName}});
  return {requestedName:intendedName,submissionStatus:result.profile?.display_name_status??result.display_name_status??null,sender:status(await configuredSender())};
}
