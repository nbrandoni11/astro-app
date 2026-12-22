// Stylized, projected 3D illustration. The distances, sizes and phases are
// art-directed, not an astronomical ephemeris. No data or network requests.
const TAU = Math.PI * 2;

type Planet = {
  r: number;
  size: number;
  angle: number;
  rate: number;
  p: [number, number, number];
  type: number;
  ring?: boolean;
};

type Stop = [number, string];

const PLANETS: Planet[] = [
  { r: 58, size: 5.5, angle: 3.9, rate: 1.85, p: [147, 130, 112], type: 0 },
  { r: 83, size: 9.5, angle: 1.05, rate: 1.28, p: [218, 174, 119], type: 1 },
  { r: 110, size: 12.5, angle: 4.5, rate: 1, p: [61, 97, 142], type: 2 },
  { r: 137, size: 8.5, angle: 2.29, rate: 0.82, p: [177, 87, 53], type: 0 },
  { r: 174, size: 24, angle: 3.31, rate: 0.44, p: [196, 151, 111], type: 3 },
  { r: 212, size: 19.5, angle: 0.75, rate: 0.27, p: [203, 174, 122], type: 4, ring: true },
  { r: 244, size: 12, angle: 5.55, rate: 0.19, p: [116, 183, 184], type: 1 },
  { r: 275, size: 11, angle: 2.48, rate: 0.13, p: [61, 91, 174], type: 1 },
];

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Render textured, directionally lit spheres once; composite them in depth order.
function sphere(p: Pick<Planet, "p" | "type">) {
  const sz = 160;
  const off = document.createElement("canvas");
  off.width = off.height = sz;
  const context = off.getContext("2d");
  if (!context) return off;
  const img = context.createImageData(sz, sz);
  const d = img.data;
  function noise(x: number, y: number, z: number) {
    return Math.sin(x * 8.7 + Math.cos(y * 7.1 + z * 4) * 1.7) * 0.38
      + Math.cos(y * 19.5 + Math.sin(z * 10.4 + x * 5.7) * 4) * 0.22
      + Math.sin(x * 38.3 + y * 24.7 + z * 18) * 0.13
      + Math.cos(x * 83 + y * 73 - z * 65) * 0.05;
  }
  for (let y = 0; y < sz; y++) {
    for (let x = 0; x < sz; x++) {
      const a = (x - sz / 2) / (sz / 2 - 2);
      const b = (y - sz / 2) / (sz / 2 - 2);
      const q = a * a + b * b;
      if (q > 1) continue;
      const i = (y * sz + x) * 4;
      const z = Math.sqrt(1 - q);
      const n = noise(a, b, z);
      const band = Math.sin(b * 23 + Math.sin(a * 3.9) * 0.75 + n * 1.9) * 0.5
        + Math.sin(b * 68 + n * 2) * 0.17;
      let col = [...p.p];
      let grain = 1 + 0.22 * n;
      if (p.type === 3 || p.type === 4) {
        grain = 1 + band * 0.28 + n * 0.11;
        col[2] *= 1 + band * 0.22;
      }
      if (p.type === 2) {
        const continent = noise(a * 1.7, b * 1.7, z * 1.7) + Math.sin(a * 12 + b * 5) * 0.18;
        if (continent > 0.25) col = [108, 130, 92];
        const cloud = Math.max(0, noise(a * 3.7, b * 3.7, z * 3.7) - 0.28) * 1.3;
        col = col.map(v => v + (235 - v) * cloud);
      }
      if (p.type === 5) {
        grain = 1 + 0.36 * n + Math.sin(a * 99 + b * 82) * 0.055;
        col = [255, 182, 82];
      }
      const lighting = p.type === 5 ? 0.85 + 0.15 * z
        : Math.max(0.10, 0.16 + 0.87 * Math.max(0, z * 0.68 - a * 0.58 - b * 0.46));
      const rim = Math.pow(1 - z, 4) * 0.24;
      for (let k = 0; k < 3; k++) {
        d[i + k] = Math.min(255, col[k] * grain * lighting + (p.type === 5 ? 30 : 0) + rim * col[k]);
      }
      d[i + 3] = Math.min(255, (1 - q) * 23000);
    }
  }
  context.putImageData(img, 0, 0);
  return off;
}

export type SceneControls = {
  setPaused: (paused: boolean) => void;
  destroy: () => void;
};

export function mountPlanetarium(canvas: HTMLCanvasElement, onReady: () => void): SceneControls | null {
  const context = canvas.getContext("2d");
  if (!context) return null;
  const ctx = context;
  const rnd = random(362819);
  const stars = Array.from({ length: 260 }, () => ({ x: rnd(), y: rnd(), r: rnd() < 0.045 ? 1.15 : 0.2 + rnd() * 0.6, a: 0.12 + rnd() * 0.46 }));
  const planets = PLANETS.map(p => ({ ...p, sprite: sphere(p) }));
  const sun = sphere({ type: 5, p: [255, 185, 80] });
  const orbitSamples = Array.from({ length: 145 }, (_, i) => ({ x: Math.cos(i / 144 * TAU), z: Math.sin(i / 144 * TAU) }));
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = reduced.matches, phase = 0, last = 0, yaw = 0.12, tilt = 0.61;
  let targetYaw = yaw, targetTilt = tilt, width = 0, height = 0, dpr = 1;
  let visible = true, frame = 0, destroyed = false, ready = false;
  let drag: { x: number; y: number; yaw: number; tilt: number } | null = null;
  let cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw), cosTilt = Math.cos(tilt), sinTilt = Math.sin(tilt);

  function glow(x: number, y: number, r: number, stops: Stop[]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([n, col]) => g.addColorStop(n, col));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function project(x: number, z: number, cx: number, cy: number, scale: number) {
    const X = x * cosYaw - z * sinYaw;
    const Z = x * sinYaw + z * cosYaw;
    const depth = Z * cosTilt;
    const f = 950 / (950 - depth);
    return { x: cx + X * f * scale, y: cy + Z * sinTilt * scale * f, d: depth, f };
  }
  function orbit(r: number, cx: number, cy: number, scale: number, front: boolean) {
    ctx.beginPath();
    let pen = false;
    for (const sample of orbitSamples) {
      const p = project(sample.x * r, sample.z * r, cx, cy, scale);
      if ((p.d >= 0) !== front) { pen = false; continue; }
      if (!pen) { ctx.moveTo(p.x, p.y); pen = true; }
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  function rings(x: number, y: number, r: number, front: boolean) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.35); ctx.scale(1, 0.36);
    for (let j = 0; j < 12; j++) {
      const ring = r * (1.3 + j * 0.092);
      ctx.beginPath();
      ctx.ellipse(0, 0, ring, ring, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
      ctx.strokeStyle = `rgba(222,190,137,${0.16 + 0.30 * Math.sin((j + 1) / 13 * Math.PI)})`;
      ctx.lineWidth = r * 0.046; ctx.stroke();
    }
    ctx.restore();
  }
  function draw() {
    if (!width || !height || destroyed) return;
    cosYaw = Math.cos(yaw); sinYaw = Math.sin(yaw); cosTilt = Math.cos(tilt); sinTilt = Math.sin(tilt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, width, height);
    const scale = Math.min(width / 665, height / 475), cx = width * 0.47, cy = height * 0.48;
    glow(cx, cy, Math.max(width, height) * 0.52, [[0, "rgba(144,106,83,.12)"], [0.3, "rgba(90,62,109,.085)"], [1, "rgba(0,0,0,0)"]]);
    for (const star of stars) {
      const dx = star.x - 0.5, dy = star.y - 0.5;
      const fade = Math.max(0.15, 1 - (dx * dx + dy * dy) * 1.75);
      ctx.fillStyle = `rgba(230,219,207,${star.a * fade})`;
      ctx.beginPath(); ctx.arc(star.x * width, star.y * height, star.r, 0, TAU); ctx.fill();
    }
    ctx.lineWidth = 0.65; ctx.strokeStyle = "rgba(190,160,113,.27)";
    planets.forEach(p => orbit(p.r, cx, cy, scale, false));
    ctx.setLineDash([1, 3]); ctx.strokeStyle = "rgba(183,155,110,.24)";
    orbit(304, cx, cy, scale, false); ctx.setLineDash([]);
    for (let j = 0; j < 72; j++) {
      const a = j * TAU / 72;
      const p = project(Math.cos(a) * 287, Math.sin(a) * 287, cx, cy, scale);
      const q = project(Math.cos(a) * (j % 6 === 0 ? 297 : 291), Math.sin(a) * (j % 6 === 0 ? 297 : 291), cx, cy, scale);
      ctx.strokeStyle = j % 6 === 0 ? "rgba(218,188,137,.40)" : "rgba(218,188,137,.19)";
      ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    const objects = planets.map(p => {
      const a = p.angle + phase * p.rate;
      return { ...p, ...project(Math.cos(a) * p.r, Math.sin(a) * p.r, cx, cy, scale) };
    }).sort((a, b) => a.d - b.d);
    function drawPlanet(p: typeof objects[number]) {
      const size = p.size * scale * p.f;
      glow(p.x, p.y, size * 2.35, [[0, "rgba(200,169,130,.12)"], [0.45, "rgba(160,132,120,.055)"], [1, "rgba(0,0,0,0)"]]);
      if (p.ring) rings(p.x, p.y, size, false);
      ctx.drawImage(p.sprite, p.x - size, p.y - size, 2 * size, 2 * size);
      if (p.ring) rings(p.x, p.y, size, true);
    }
    objects.filter(p => p.d < 0).forEach(drawPlanet);
    const rr = 35 * scale;
    glow(cx, cy, rr * 4.7, [[0, "rgba(255,188,87,.32)"], [0.19, "rgba(255,157,72,.16)"], [0.38, "rgba(217,120,58,.07)"], [1, "rgba(255,154,73,0)"]]);
    glow(cx, cy, rr * 1.52, [[0, "rgba(255,231,166,.55)"], [0.66, "rgba(255,200,115,.21)"], [1, "rgba(255,174,65,0)"]]);
    ctx.drawImage(sun, cx - rr, cy - rr, rr * 2, rr * 2);
    ctx.strokeStyle = "rgba(222,185,123,.36)"; ctx.lineWidth = 0.7;
    planets.forEach(p => orbit(p.r, cx, cy, scale, true));
    ctx.setLineDash([1, 3]); ctx.strokeStyle = "rgba(195,166,111,.32)";
    orbit(304, cx, cy, scale, true); ctx.setLineDash([]);
    objects.filter(p => p.d >= 0).forEach(drawPlanet);
    if (!ready) { ready = true; onReady(); }
  }
  function resize() {
    const rect = canvas.getBoundingClientRect(); width = rect.width; height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(width * dpr)); canvas.height = Math.max(1, Math.round(height * dpr));
    draw();
  }
  function schedule() {
    const moving = Math.abs(targetYaw - yaw) + Math.abs(targetTilt - tilt) > 0.0001;
    if (!destroyed && !frame && visible && !document.hidden && (!paused || moving)) {
      frame = requestAnimationFrame(tick);
    }
  }
  function tick(t: number) {
    frame = 0;
    if (destroyed || !visible || document.hidden) { last = 0; return; }
    // Limit painting to roughly 30 fps; advance in real elapsed time.
    if (last && t - last < 30) { schedule(); return; }
    const dt = last ? Math.min((t - last) / 1000, 0.075) : 0;
    last = t;
    yaw += (targetYaw - yaw) * 0.15; tilt += (targetTilt - tilt) * 0.15;
    if (!paused) phase += dt * 0.085;
    draw(); schedule();
  }
  function onMove(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    if (drag) {
      targetYaw = drag.yaw + (e.clientX - drag.x) * 0.008;
      targetTilt = Math.max(0.22, Math.min(1.2, drag.tilt + (e.clientY - drag.y) * 0.005));
    } else if (e.pointerType === "mouse" && !reduced.matches) {
      targetYaw = 0.12 + ((e.clientX - rect.left) / rect.width - 0.5) * 0.55;
      targetTilt = 0.61 + ((e.clientY - rect.top) / rect.height - 0.5) * 0.32;
    }
    schedule();
  }
  function onDown(e: PointerEvent) {
    if (e.pointerType !== "mouse" || reduced.matches) return;
    drag = { x: e.clientX, y: e.clientY, yaw: targetYaw, tilt: targetTilt };
    canvas.setPointerCapture(e.pointerId);
  }
  function onRelease() { drag = null; }
  function onLeave() { if (!drag) { targetYaw = 0.12; targetTilt = 0.61; schedule(); } }
  function visibilityChange() { last = 0; if (!document.hidden) schedule(); }
  const resizer = new ResizeObserver(resize); resizer.observe(canvas);
  const observer = new IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? false; last = 0; if (visible) schedule();
  }, { rootMargin: "80px" });
  observer.observe(canvas);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onRelease);
  canvas.addEventListener("pointercancel", onRelease);
  canvas.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", visibilityChange);
  resize(); schedule();
  return {
    setPaused(value) { paused = value || reduced.matches; last = 0; if (!paused) schedule(); },
    destroy() {
      destroyed = true; cancelAnimationFrame(frame); resizer.disconnect(); observer.disconnect();
      canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onRelease); canvas.removeEventListener("pointercancel", onRelease);
      canvas.removeEventListener("pointerleave", onLeave); document.removeEventListener("visibilitychange", visibilityChange);
    },
  };
}
