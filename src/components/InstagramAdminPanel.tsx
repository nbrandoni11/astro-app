'use client';
import {useCallback,useEffect,useState} from 'react';
import {Button} from '@/components/ui/Button';
import styles from './InstagramAdminPanel.module.css';

type State={date:string;settings:{enabled:boolean;publish_time:string;timezone:string;connection_status?:string;connection_checked_at?:string|null};caption:string;assetsReady:boolean;publishApproved:boolean;history:{content_date:string;status:string;attempts:number;last_error:string|null}[]};
const sampleNames=['00-portada.jpg','01-sinopsis.jpg','02-general.jpg','03-amor.jpg','04-trabajo-dinero.jpg','05-bienestar.jpg','06-consejo.jpg'];
const sample:State={date:'2026-12-06',settings:{enabled:false,publish_time:'09:00',timezone:'America/Argentina/Buenos_Aires'},caption:'EL CIELO DE HOY · EJEMPLO\n\nEste texto es una muestra para revisar el diseño del carrusel. No corresponde a una lectura astrológica real.',assetsReady:true,publishApproved:true,history:[{content_date:'2026-12-05',status:'published (simulado)',attempts:1,last_error:null},{content_date:'2026-12-04',status:'retry',attempts:1,last_error:'Error de ejemplo'}]};
export default function InstagramAdminPanel({preview=false}:{preview?:boolean}){
 const [data,setData]=useState<State|null>(null),[caption,setCaption]=useState(''),[enabled,setEnabled]=useState(false),[time,setTime]=useState('09:00'),[timezone,setTimezone]=useState('America/Argentina/Buenos_Aires');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const load=useCallback(async()=>{if(preview){setData(sample);setCaption(sample.caption);setEnabled(false);setTime('09:00');setTimezone(sample.settings.timezone);return}const r=await fetch('/api/instagram/admin',{cache:'no-store'});if(!r.ok)throw Error('No se pudo cargar el panel');const d:State=await r.json();setData(d);setCaption(d.caption);setEnabled(d.settings.enabled);setTime(d.settings.publish_time.slice(0,5));setTimezone(d.settings.timezone)},[preview]);
 useEffect(()=>{load().catch(()=>setMessage('No se pudo cargar el panel'))},[load]);
 const action=async(body:Record<string,unknown>)=>{setBusy(true);setMessage('');try{if(preview){setMessage('Simulación local: no se guardó ni publicó nada.');if(body.action==='publish')setData(prev=>prev?{...prev,history:[{content_date:String(body.date??prev.date),status:'published (simulado)',attempts:1,last_error:null},...prev.history]}:prev);return}const r=await fetch('/api/instagram/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error??'No se pudo completar');setMessage(body.action==='diagnose'?JSON.stringify(d):d.status==='disabled'?'Publicación deshabilitada.':d.status?`Estado: ${d.status}`:'Operación completada.');if(body.action!=='diagnose')await load()}catch(e){setMessage(e instanceof Error?e.message:'Error')}finally{setBusy(false)}};
 const downloadSample=async()=>{try{const JSZip=(await import('jszip')).default;const zip=new JSZip();for(const name of sampleNames){const r=await fetch(`/instagram-preview-sample/${name}`);if(!r.ok)throw Error();zip.file(name,await r.arrayBuffer())}zip.file('caption.txt',caption);const url=URL.createObjectURL(await zip.generateAsync({type:'blob'}));const link=document.createElement('a');link.href=url;link.download='carrusel-ejemplo.zip';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch{setMessage('No se pudo descargar el ejemplo.')}};
 if(!data)return <main className={styles.wrap}><h1>Instagram</h1><p>{message||'Cargando…'}</p></main>;
 return <main className={styles.wrap}>
  <a href={preview?'/instagram-preview':'/panel'}>← Volver</a><h1>Instagram</h1><p>Contenido general · {data.date}</p>
  {preview&&<p role="status"><strong>Vista simulada:</strong> imágenes y datos de ejemplo. Los cambios no se guardan y nunca se publica.</p>}
  {!data.publishApproved&&<p role="status">La publicación está bloqueada hasta su aprobación.</p>}
  {message&&<p role="status">{message}</p>}
  <section className={styles.card}><h2>Automatización</h2>
   <label><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Publicación automática</label>
   <label>Horario <input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
   <label>Zona horaria <input value={timezone} onChange={e=>setTimezone(e.target.value)}/></label>
   <Button disabled={busy} onClick={()=>action({action:'settings',enabled,time,timezone})}>Guardar horario</Button>
  </section>
  <section className={styles.card}><h2>Contenido de hoy</h2>
   <Button disabled={busy} onClick={()=>action({action:'prepare'})}>{data.assetsReady?'Actualizar vista':'Preparar contenido'}</Button>
   {data.assetsReady&&<><div className={styles.grid}>{Array.from({length:7},(_,i)=><img key={i} src={preview?`/instagram-preview-sample/${sampleNames[i]}`:`/api/instagram/assets?index=${i}`} alt={`Placa ${i+1} del carrusel`} />)}</div>{preview?<button type="button" onClick={downloadSample}>Descargar carrusel de ejemplo</button>:<a href="/api/instagram/assets?download=1">Descargar carrusel</a>}</>}
   <label>Caption<textarea rows={9} value={caption} onChange={e=>setCaption(e.target.value)}/></label>
   <Button disabled={busy||!caption.trim()} onClick={()=>action({action:'caption',caption})}>Guardar caption</Button>
   <Button disabled={busy||!data.publishApproved||!data.assetsReady} onClick={()=>{if(window.confirm(preview?'¿Simular una publicación? No se publicará nada.':'¿Publicar el carrusel de hoy en Instagram?'))action({action:'publish'})}}>{preview?'Simular publicación':'Publicar o reintentar hoy'}</Button>
  </section>
  <section className={styles.card}><h2>Conexión</h2><p>Última verificación automática: {data.settings.connection_status??'sin verificar'}{data.settings.connection_checked_at?` · ${data.settings.connection_checked_at}`:''}</p><Button disabled={busy} onClick={()=>action({action:'diagnose'})}>Verificar conexión</Button></section>
  <section className={styles.card}><h2>Historial</h2>{data.history.length===0?<p>Sin publicaciones registradas.</p>:<ul>{data.history.map(h=><li key={h.content_date}>{h.content_date} · {h.status} · intentos: {h.attempts}{h.last_error?` · ${h.last_error}`:''}{['failed','retry'].includes(h.status)&&<Button disabled={busy||!data.publishApproved} onClick={()=>{if(window.confirm(`¿Reintentar la publicación del ${h.content_date}?`))action({action:'publish',date:h.content_date})}}>Reintentar</Button>}</li>)}</ul>}</section>
 </main>;
}
