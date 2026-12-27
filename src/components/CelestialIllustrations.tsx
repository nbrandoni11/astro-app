import type { CSSProperties } from 'react';
import styles from './CelestialIllustrations.module.css';

// Stable server-rendered points: no canvas, timers, randomness or client bundle.
const stars = Array.from({length:54},(_,i) => ({
  x: 7 + ((i*47+13)%89),
  y: 5 + ((i*31+i*i*3+7)%91),
  size: i%13===0 ? 2 : i%4===0 ? 1.5 : 1,
  warm: i%8===0,
  animated: i%3===0,
  duration: 7 + i%6,
  delay: -(i*1.73)%12,
  opacity: .23 + (i%5)*.085,
}));

export function StarFieldIllustration() {
  return <div className={styles.field} aria-hidden="true">
    {stars.map((star,i)=><span key={i}
      className={star.animated ? styles.appearing : styles.still}
      style={{
        left:star.x+'%',top:star.y+'%',width:star.size,height:star.size,
        '--star-color':star.warm?'#d9c296':'#ece8de',
        '--star-opacity':star.opacity,
        '--star-duration':star.duration+'s',
        '--star-delay':star.delay+'s',
      } as CSSProperties}
    />)}
  </div>;
}
