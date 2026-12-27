import type { Metadata } from 'next';
import styles from '../../panel/panel.module.css';

export const metadata: Metadata = {
  title: 'Lectura de ejemplo · ID Astral',
  robots: { index: false, follow: false },
};

// Public, fictional copy for template review. No customer data or access token.
export default function ExampleReadingPage() {
  return <main className={styles.root}><div className={styles.pageWrap}>
    <header className={styles.header}><p>ID ASTRAL</p><h1 className={styles.pageTitle}>Lectura de ejemplo</h1></header>
    <article className={styles.card}>
      <h2>Darle espacio a lo que sentís también ordena tus prioridades.</h2>
      <p>Esta es una muestra ilustrativa del formato de ID Astral. No corresponde a una persona ni a una fecha real.</p>
      <p>Una conversación puede ayudarte a reconocer algo que venías dejando para después. Antes de responder por costumbre, escuchá qué necesitás expresar con más claridad.</p>
      <p>En tus proyectos, elegí una tarea concreta y dale tiempo. Resolver un pendiente pequeño puede dejarte más espacio para distinguir lo urgente de lo que realmente te importa.</p>
      <p>En los vínculos, una pregunta sincera puede abrir más que una explicación larga. También hay cuidado en escuchar.</p>
      <p><strong>Para hoy:</strong> No hace falta resolverlo todo para dar un paso con sentido.</p>
    </article>
    <p className={styles.helpText}>Cada suscriptor recibe un enlace personal para consultar su lectura completa.</p>
    <a href="/">Conocer ID Astral →</a>
  </div></main>;
}
