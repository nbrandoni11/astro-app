'use client';
import {useCallback,useEffect,useState} from 'react';
import {Button} from '@/components/ui/Button';
import styles from './InstagramAdminPanel.module.css';

type State={date:string;settings:{enabled:boolean;publish_time:string;timezone:string};caption:string;assetsReady:boolean;publishApproved:boolean;history:{content_date:string;status:string;attempts:number;last_error:string|null}[]};
export default function InstagramAdminPanel(){
 const [data,setData]=useState<State|null>(null),[caption,setCaption]=useState(''),[enabled,setEnabled]=useState(false),[time,setTime]=useState('09:00'),[timezone,setTimezone]=useState('America/Argentina/Buenos_Aires');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const load=useCallback(async()=>{const r=await fetch('/api/instagram/admin',{cache:'no-store'});if(!r.ok)throw Error('No se pudo cargar el panel');const d:State=await r.json();setData(d);setCaption(d.caption);setEnabled(d.settings.enabled);setTime(d.settings.publish_time.slice(0,5));setTimezone(d.settings.timezone)},[]);
 useEffect(()=>{load().catch(()=>setMessage('No se pudo cargar el panel'))},[load]);
 const action=async(body:Record<string,unknown>)=>{setBusy(true);setMessage('');try{const r=await fetch('/api/instagram/admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw Error(d.error??'No se pudo completar');setMessage(body.action==='diagnose'?JSON.stringify(d):d.status==='disabled'?'Publicación deshabilitada.':d.status?`Estado: ${d.status}`:'Operación completada.');if(body.action!=='diagnose')await load()}catch(e){setMessage(e instanceof Error?e.message:'Error')}finally{setBusy(false)}};
 if(!data)return <main className={styles.wrap}><h1>Instagram</h1><p>{message||'Cargando…'}</p></main>;
 return <main className={styles.wrap}>
  <a href="/panel">← Volver al panel</a><h1>Instagram</h1><p>Contenido general · {data.date}</p>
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
   {data.assetsReady&&<><div className={styles.grid}>{Array.from({length:7},(_,i)=><img key={i} src={`/api/instagram/assets?index=${i}`} alt={`Placa ${i+1} del carrusel`} />)}</div><a href="/api/instagram/assets?download=1">Descargar carrusel</a></>}
   <label>Caption<textarea rows={9} value={caption} onChange={e=>setCaption(e.target.value)}/></label>
   <Button disabled={busy||!caption.trim()} onClick={()=>action({action:'caption',caption})}>Guardar caption</Button>
   <Button disabled={busy||!data.publishApproved||!data.assetsReady} onClick={()=>{if(window.confirm('¿Publicar el carrusel de hoy en Instagram?'))action({action:'publish'})}}>Publicar o reintentar hoy</Button>
  </section>
  <section className={styles.card}><h2>Conexión</h2><Button disabled={busy} onClick={()=>action({action:'diagnose'})}>Verificar conexión</Button></section>
  <section className={styles.card}><h2>Historial</h2>{data.history.length===0?<p>Sin publicaciones registradas.</p>:<ul>{data.history.map(h=><li key={h.content_date}>{h.content_date} · {h.status} · intentos: {h.attempts}{h.last_error?` · ${h.last_error}`:''}{['failed','retry'].includes(h.status)&&<Button disabled={busy||!data.publishApproved} onClick={()=>{if(window.confirm(`¿Reintentar la publicación del ${h.content_date}?`))action({action:'publish',date:h.content_date})}}>Reintentar</Button>}</li>)}</ul>}</section>
 </main>;
}
