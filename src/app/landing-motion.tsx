"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./landing.module.css";
import { mountPlanetarium, type SceneControls } from "./planetarium-scene";

const MotionContext = createContext({ paused: false, toggle: () => {} });

export function LandingMotion({ children, className }: { children: ReactNode; className: string }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPaused(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <MotionContext.Provider value={{ paused, toggle: () => setPaused(value => !value) }}>
      <div className={className} data-motion-paused={paused}>{children}</div>
    </MotionContext.Provider>
  );
}

export function PlanetaryVisual() {
  const { paused, toggle } = useContext(MotionContext);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<SceneControls | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!canvas.current) return;
    const instance = mountPlanetarium(canvas.current, () => setReady(true));
    scene.current = instance;
    return () => { instance?.destroy(); scene.current = null; };
  }, []);
  useEffect(() => { scene.current?.setPaused(paused); }, [paused]);
  return (
    <figure className={styles.planetarium} aria-label="Ilustración del sistema solar con perspectiva tridimensional, no a escala ni con posiciones astronómicas actuales">
      <div className={styles.planetariumScene} data-ready={ready}>
        <div className={styles.planetariumFallback} aria-hidden="true"><i/><i/><i/><i/><i/><b/></div>
        <canvas ref={canvas} className={styles.planetariumCanvas} aria-hidden="true" />
      </div>
      <figcaption className={styles.planetariumCaption}>
        <span>El cielo de cada día, leído para vos.</span>
        <button type="button" className={styles.planetariumPause} aria-label={paused ? "Reanudar animaciones" : "Pausar animaciones"} aria-pressed={paused} onClick={toggle}>{paused ? "▶" : "Ⅱ"}</button>
      </figcaption>
    </figure>
  );
}

const ZODIAC = [
  ["♈︎", "Aries"], ["♉︎", "Tauro"], ["♊︎", "Géminis"], ["♋︎", "Cáncer"],
  ["♌︎", "Leo"], ["♍︎", "Virgo"], ["♎︎", "Libra"], ["♏︎", "Escorpio"],
  ["♐︎", "Sagitario"], ["♑︎", "Capricornio"], ["♒︎", "Acuario"], ["♓︎", "Piscis"],
];

export function ZodiacStrip() {
  return (
    <section className={styles.zodiacStrip} aria-label="Los doce signos del zodíaco">
      <div className={styles.zodiacTrack}>
        {[0, 1].map(copy => <ul className={styles.zodiacGroup} key={copy} aria-hidden={copy === 1 || undefined}>
          {ZODIAC.map(([symbol, name]) => <li className={styles.zodiacSign} key={name}><span aria-hidden="true">{symbol}</span><span className={styles.zodiacAccessibleName}>{name}</span></li>)}
        </ul>)}
      </div>
    </section>
  );
}
