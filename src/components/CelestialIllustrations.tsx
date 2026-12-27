/** Decorative editorial illustrations; no personal chart data is represented. */
export function NatalWheelIllustration() {
  const point = (degrees:number,r:number) => {
    const a=(degrees-90)*Math.PI/180;
    return {x:180+Math.cos(a)*r,y:180+Math.sin(a)*r};
  };
  const signs=['♈︎','♉︎','♊︎','♋︎','♌︎','♍︎','♎︎','♏︎','♐︎','♑︎','♒︎','♓︎'];
  const planets=[12,58,111,156,202,247,286,330];
  const chords=[[0,3],[0,5],[1,4],[2,6],[3,6],[4,7],[1,7]];
  return <svg viewBox="0 0 360 360" fill="none" aria-hidden="true" focusable="false">
    <circle cx="180" cy="180" r="164" stroke="#d3b77f" strokeOpacity=".48" strokeWidth=".8"/>
    <circle cx="180" cy="180" r="136" stroke="#d3b77f" strokeOpacity=".3" strokeWidth=".7"/>
    <circle cx="180" cy="180" r="112" stroke="#d3b77f" strokeOpacity=".26" strokeWidth=".7"/>
    {Array.from({length:72},(_,i)=>{const a=point(i*5,164),b=point(i*5,i%6===0?154:160);return <line key={'tick'+i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d3b77f" strokeOpacity={i%6===0?'.65':'.3'} strokeWidth=".7"/>;})}
    {signs.map((sign,i)=>{const a=point(i*30,136),b=point(i*30,164),label=point(i*30+15,149);return <g key={i}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d3b77f" strokeOpacity=".28" strokeWidth=".7"/>
      <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fill="#dac6a0" fontSize="16" fontFamily="Georgia, serif">{sign}</text>
    </g>;})}
    {Array.from({length:12},(_,i)=>{const a=point(i*30,112),b=point(i*30,136);return <line key={'house'+i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d3b77f" strokeOpacity=".2" strokeWidth=".7"/>;})}
    {chords.map(([a,b],i)=>{const p=point(planets[a],103),q=point(planets[b],103);return <line key={'aspect'+i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={i%3===0?'#8c7377':'#bda679'} strokeOpacity=".43" strokeWidth=".8"/>;})}
    {planets.map((degrees,i)=>{const p=point(degrees,103),q=point(degrees,124);return <g key={'planet'+i}>
      <circle cx={p.x} cy={p.y} r="3" fill="#ddc798"/>
      <circle cx={q.x} cy={q.y} r={i%3===0?'3':'2'} stroke="#ddc798" strokeWidth=".9"/>
    </g>;})}
    <circle cx="180" cy="180" r="23" fill="#0b1221" fillOpacity=".9"/>
    <path d="M180 164 Q181 179 196 180 Q181 181 180 196 Q179 181 164 180 Q179 179 180 164Z" fill="#d8c198" fillOpacity=".85"/>
  </svg>;
}
