import PublicDailyReading from "@/components/PublicDailyReading";
import { NatalWheelIllustration } from "@/components/CelestialIllustrations";
import Link from "next/link";
import Image from "next/image";
import styles from "./landing.module.css";
import { Baskervville, Golos_Text } from "next/font/google";
import { LandingMotion, PlanetaryVisual, ZodiacStrip } from "./landing-motion";

const editorialSerif = Baskervville({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--landing-serif", display: "swap" });
const editorialSans = Golos_Text({ subsets: ["latin"], weight: "variable", variable: "--landing-sans", display: "swap" });

/* WhatsApp icon — extracted to avoid JSX repetition */
function WhatsAppIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893A11.821 11.821 0 0020.885 3.49" />
    </svg>
  );
}

export default function LandingPage() {
  return (
    <LandingMotion className={`${styles.root} ${editorialSerif.variable} ${editorialSans.variable}`}>
      {/* Stars background */}
      <div className="stars-bg" aria-hidden="true" />

      {/* ── Navbar ──────────────────────────────────────────────────────── */}
      <nav className={`${styles.nav} page-content`}>
        <div className={styles.navInner}>
          <Image
            src="/id-astral-horizontal.png"
            alt="ID Astral"
            width={1920}
            height={483}
            className={styles.brandLogo}
            style={{
              width: "190px",
              height: "auto",
            }}
            priority
          />

          <div className={styles.navLinks}><Link href="/login">Mi cuenta</Link><Link href="#suscripcion" className={styles.navCta}>
            Empezar
          </Link></div>
        </div>
      </nav>

      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section className={`${styles.hero} page-content`}>
        <div className={styles.heroLayout}>
          <div className={`${styles.heroCopy} ${styles.heroIntro}`}>
            <h1 className={styles.heroTitle}>
              Tu horóscopo
              <br />
              <em className={styles.heroEmphasis}>personal.</em>
            </h1>

            <p className={styles.heroMobileSummary}>Una lectura hecha para vos. Cada día en tu WhatsApp, en el horario que elijas.</p>
            <p className={styles.heroKicker}>Una herramienta para cada día.</p>
            <p className={styles.heroSub}>Una lectura hecha para vos, basada en tu fecha, hora y lugar de nacimiento.</p>
            <p className={styles.heroPromise}>Para ordenar prioridades, reflexionar sobre lo que estás viviendo y tomar decisiones con más perspectiva.<br />Cada día en tu WhatsApp, en el horario que elijas.</p>

          </div>

          <div className={styles.heroVisual}>
            <PlanetaryVisual />
          </div>

          <div className={`${styles.heroCopy} ${styles.heroActions}`}>
            <div className={styles.heroCtas}>
              <Link
                href="#suscripcion"
                className={styles.ctaPrimary}
                id="hero-cta-main"
              >
                <span className={styles.ctaWhatsapp}>
                  <WhatsAppIcon />
                </span>
                Empezar a recibir mi horóscopo
              </Link>

              <a
                href="#lectura-de-hoy"
                className={styles.ctaSecondary}
                id="hero-cta-how"
              >
                Ver una lectura
              </a>
            </div>

            <div className={styles.heroTrust}>
              <span>Carta natal precisa</span>
              <span className={styles.trustSep}>·</span>
              <span>Tránsitos diarios</span>
              <span className={styles.trustSep}>·</span>
              <span>Entrega privada por WhatsApp</span>
            </div>
          </div>
        </div>
      </section>

      <ZodiacStrip />

      {/* ── Bloque de precisión ─────────────────────────────────────────── */}
      <section className={`${styles.precisionSection} page-content`}>
        <div className={styles.precisionInner}>
          <div className={styles.precisionText}>
            <p className={`label-upper ${styles.sectionLabel}`}>
              Precisión astrológica
            </p>

            <h2 className={styles.precisionTitle}>
              Una lectura hecha para vos.
            </h2>

            <p className={styles.precisionBody}>
              Tu carta natal reúne las posiciones planetarias del momento de tu nacimiento. Cada día analizamos cómo se relacionan con los movimientos actuales del cielo para elaborar tu interpretación diaria.
            </p>
          <ul className={styles.precisionList}>
            <li className={styles.precisionItem}>
              <span className={styles.precisionDot} />
              Precisión en el cálculo. Cuidado en la interpretación.
            </li>

            <li className={styles.precisionItem}>
              <span className={styles.precisionDot} />
              Fecha, hora, coordenadas y zona horaria como base del cálculo
            </li>

            <li className={styles.precisionItem}>
              <span className={styles.precisionDot} />
              Una interpretación personal para cada día
            </li>
          </ul>
          </div>

          <div className={styles.natalVisual} aria-hidden="true"><NatalWheelIllustration /></div>
        </div>
      </section>

      {/* ── Cómo funciona ───────────────────────────────────────────────── */}
      <section
        id="como-funciona"
        className={`${styles.howSection} page-content`}
      >
        <div className={styles.sectionInner}>
          <p className={`label-upper ${styles.sectionLabel}`}>Cómo funciona</p>

          <h2 className={`heading-lg ${styles.sectionTitle}`}>
            Tu carta natal.<br /><em>Tu lectura diaria.</em>
          </h2>

          <div className={styles.timeline}>
            <div className={styles.timelineStep}>
              <div className={styles.timelineLeft}>
                <div className={styles.timelineNode} />
                <div className={styles.timelineLine} />
              </div>

              <div className={styles.timelineContent}>
                <p className={styles.timelineLabel}>01</p>

                <h3 className={styles.timelineTitle}>
                  Compartís tus datos de nacimiento
                </h3>

                <p className={styles.timelineDesc}>
                  Tu fecha, hora y lugar de nacimiento son el punto de partida para calcular tu carta natal.
                </p>
              </div>
            </div>

            <div className={styles.timelineStep}>
              <div className={styles.timelineLeft}>
                <div className={styles.timelineNode} />
                <div className={styles.timelineLine} />
              </div>

              <div className={styles.timelineContent}>
                <p className={styles.timelineLabel}>02</p>

                <h3 className={styles.timelineTitle}>
                  Elaboramos tu lectura diaria
                </h3>

                <p className={styles.timelineDesc}>
                  Cada día relacionamos tu carta natal con los tránsitos planetarios para elaborar una interpretación diaria.
                </p>
              </div>
            </div>

            <div
              className={`${styles.timelineStep} ${styles.timelineStepLast}`}
            >
              <div className={styles.timelineLeft}>
                <div className={styles.timelineNode} />
              </div>

              <div className={styles.timelineContent}>
                <p className={styles.timelineLabel}>03</p>

                <h3 className={styles.timelineTitle}>
                  La recibís por WhatsApp
                </h3>

                <p className={styles.timelineDesc}>
                  La recibís por WhatsApp la noche anterior o el mismo día. Vos elegís cuándo querés recibirla.
                </p>
                <p className={styles.deliveryNote}>El horario inicial es a las 22:00 del día anterior, según tu ubicación. Podés cambiarlo desde tu cuenta.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className={`${styles.previewSection} page-content`} id="lectura-de-hoy">
        <div className={styles.sectionInner}>
          <div className={styles.previewHeading}>
            <div>
              <p className={`label-upper ${styles.sectionLabel}`}>Lectura general</p>
              <h2 className={`heading-lg ${styles.sectionTitle}`}>El cielo de hoy en Argentina</h2>
            </div>
            <Image src="/id-astral-moon-orbit-v1.webp" alt="" width={720} height={480} sizes="(max-width: 649px) 132px, 240px" className={styles.readingMoon} />
          </div>
          <PublicDailyReading />
        </div>
      </section>


      <section id="suscripcion" className={`${styles.subscriptionSection} page-content`} aria-labelledby="subscription-title">
        <div className={styles.subscriptionCard}>
          <svg className={styles.subscriptionOrbit} viewBox="0 0 280 280" fill="none" aria-hidden="true" focusable="false">
            <ellipse cx="140" cy="140" rx="130" ry="66" transform="rotate(-32 140 140)" />
          </svg>
          <div className={styles.subscriptionBrand}>
            <Image src="/id-astral-mark.png" alt="" width={40} height={40} className={styles.subscriptionMark} />
            <p>Tu suscripción a ID Astral</p>
          </div>
          <h2 id="subscription-title" className={styles.subscriptionTitle}>Un momento para vos, <em>cada día.</em></h2>
          <p className={styles.subscriptionIntro}>Una lectura hecha para vos. Un momento para conectar con lo que sentís y darle perspectiva a tu día.</p>
          <p className={styles.subscriptionIncludes}>Incluye:</p>
          <ul className={styles.subscriptionFeatures}>
            <li>Lectura astrológica personal diaria.</li>
            <li>Entrega breve por WhatsApp, en el horario que elijas.</li>
            <li>Acceso a la lectura completa desde el mensaje.</li>
            <li>Carta natal disponible en tu cuenta.</li>
            <li>Configuración de residencia, viajes y horario de entrega.</li>
            <li>Revolución solar anual.</li>
          </ul>
          <div className={styles.subscriptionAction}>
            <p className={styles.subscriptionPrice}>$4.990 <span>ARS / mes</span></p>
            <Link href="/onboarding" className={styles.ctaPrimary} id="subscription-cta">Empezar a recibir mi horóscopo</Link>
          </div>
        </div>
      </section>

      {/* ── CTA final ───────────────────────────────────────────────────── */}
      <section className={`${styles.ctaSection} page-content`}>
        <div className={styles.ctaSectionInner}>
          <h2 className={styles.ctaSectionTitle}>
            Tu carta natal es única.
            <br />
            <em>Tu horóscopo también lo es.</em>
          </h2>

          <p className={styles.ctaSectionSub}>
            Una lectura hecha para vos. Un momento para conectar con lo que sentís y darle perspectiva a tu día.
          </p>

          <Link
            href="#suscripcion"
            className={styles.ctaPrimary}
            id="final-cta"
          >
            <span className={styles.ctaWhatsapp}>
              <WhatsAppIcon />
            </span>
            Empezar a recibir mi horóscopo
          </Link>

          <div className={styles.trustGrid} style={{ gridTemplateColumns: "1fr" }}>
            <div className={styles.trustItem}>
              
              <span className={styles.trustLabel}>
                Privado y confidencial
              </span>
            </div>


          </div>
        </div>
      </section>

      {/* ── Footer ──────────────────────────────────────────────────────── */}
      <footer className={`${styles.footer} page-content`}>
        <div className={styles.footerInner}>
          <Image
            src="/id-astral-horizontal.png"
            alt="ID Astral"
            width={1920}
            height={483}
            className={styles.footerBrandLogo}
            style={{
              width: "190px",
              height: "auto",
            }}
          />

          <div className={styles.navLinks}><Link href="/terminos">Términos</Link><Link href="/privacidad">Privacidad</Link><a href="mailto:nbrandoni.exe@gmail.com">Contacto</a></div>
          <p className={styles.footerText}>
            © 2026 ID Astral.
          </p>
        </div>
      </footer>
    </LandingMotion>
  );
}
