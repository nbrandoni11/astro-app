import type { Metadata } from 'next';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { validReadingToken } from '@/lib/reading-link';
import ReadingDocument from '@/components/ReadingDocument';
import styles from '../../panel/panel.module.css';
export const dynamic = 'force-dynamic';
// Generic share metadata never includes the signed URL, name or private reading text.
export const metadata: Metadata = {
  title:'Tu lectura personal · ID Astral',
  description:'Tu lectura astral personal, cada día.',
  robots:{index:false,follow:false},
  referrer:'no-referrer',
  openGraph:{
    type:'website',
    siteName:'ID Astral',
    title:'ID Astral',
    description:'Tu lectura personal, cada día.',
    url:'https://idastral.com/',
    images:[{
      url:'https://idastral.com/id-astral-whatsapp-preview-v1.jpg',
      width:1200,height:300,type:'image/jpeg',
      alt:'ID Astral',
    }],
  },
};
export default async function ReadingPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{t?:string}>}) {
  const {id} = await params;
  const {t} = await searchParams;
  const valid = typeof t === 'string' && validReadingToken(id,t);
  const {data:reading} = valid
    ? await supabaseAdmin.from('daily_horoscopes').select('horoscope_text,horoscope_date').eq('id',id).is('superseded_at',null).maybeSingle()
    : {data:null};
  return <main className={styles.root}><div className={styles.pageWrap}>
    <header className={styles.header}><p>ID ASTRAL</p><h1 className={styles.pageTitle}>Tu lectura personal</h1></header>
    {reading ? <article className={styles.card}>
      <h2 className={styles.readingTitle}>{new Intl.DateTimeFormat('es-AR',{dateStyle:'long',timeZone:'UTC'}).format(new Date(reading.horoscope_date+'T12:00:00Z'))}</h2>
      <ReadingDocument text={reading.horoscope_text} kind="daily" id="lectura-diaria" />
    </article> : <article className={styles.card}><h2>Consultá tu lectura en el panel</h2><p>Este enlace venció o ya no está disponible. Podés acceder a tu cuenta para consultar tus lecturas.</p></article>}
    <p className={styles.helpText}>Este enlace es personal y permite consultar únicamente esta lectura. Si lo compartís, otra persona podrá leerla.</p>
    <a href="/panel">Ir a mi cuenta →</a>
  </div></main>;
}
