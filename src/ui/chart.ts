/** Rolling 24 h chart: glucose (line + healthy band), insulin (area), fatty acids and ketones (lines). */
import { START_CLOCK_MIN, type Sim } from '../sim/store';

const WINDOW = 24 * 60; // minutes shown

export function mountChart(host: HTMLElement, sim: Sim) {
  const canvas = document.createElement('canvas');
  canvas.className = 'chart';
  host.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(name).trim();

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const padL = 30, padR = 8, padT = 18, padB = 18;
    const now = sim.minute;
    const t0 = Math.max(sim.history[0]?.t ?? now, now - WINDOW);
    const span = Math.max(WINDOW / 4, now - t0); // grow until a full day is visible
    const x = (t: number) => padL + ((t - (now - span)) / span) * (w - padL - padR);
    const visible = sim.history.filter((p) => p.t >= now - span);
    const top = visible.some((p) => p.glucose > 290) ? 450 : 300;
    const yBg = (bg: number) => padT + (1 - Math.min(1, bg / top)) * (h - padT - padB);
    const yIns = (ins: number) => padT + (1 - Math.min(1, ins / 120)) * (h - padT - padB);
    const yKet = (k: number) => padT + (1 - Math.min(1, k / 3)) * (h - padT - padB); // mmol/L, 0-3

    // healthy band 70-140
    ctx.fillStyle = color('--band');
    ctx.fillRect(padL, yBg(140), w - padL - padR, yBg(70) - yBg(140));

    // grid labels
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = color('--muted');
    ctx.textAlign = 'right';
    for (const v of top > 300 ? [70, 180, 300, 400] : [70, 140, 200, 300]) {
      ctx.fillText(String(v), padL - 5, yBg(v) + 3);
    }
    // hour ticks
    ctx.textAlign = 'center';
    const step = span > 12 * 60 ? 360 : 120;
    const first = Math.ceil((now - span + START_CLOCK_MIN) / step) * step - START_CLOCK_MIN;
    for (let t = first; t <= now; t += step) {
      const hh = Math.floor((((t + START_CLOCK_MIN) % 1440) + 1440) % 1440 / 60);
      ctx.fillText(`${String(hh).padStart(2, '0')}:00`, x(t), h - 4);
      ctx.fillStyle = color('--grid');
      ctx.fillRect(x(t), padT, 1, h - padT - padB);
      ctx.fillStyle = color('--muted');
    }

    const pts = visible;
    if (pts.length > 1) {
      // insulin area
      ctx.beginPath();
      ctx.moveTo(x(pts[0].t), yIns(0));
      for (const p of pts) ctx.lineTo(x(p.t), yIns(p.insulin));
      ctx.lineTo(x(pts[pts.length - 1].t), yIns(0));
      ctx.closePath();
      ctx.fillStyle = color('--insulin-soft');
      ctx.fill();

      line(pts.map((p) => [x(p.t), yKet(p.fattyAcids)]), color('--fat'), 1.5);
      line(pts.map((p) => [x(p.t), yKet(p.ketones)]), color('--ketone'), 1.5);
      line(pts.map((p) => [x(p.t), yBg(p.glucose)]), color('--sugar'), 2.5);
    }

    // events
    ctx.font = '13px system-ui, sans-serif';
    for (const e of sim.events) {
      if (e.t < now - span) continue;
      ctx.fillText(e.emoji, x(e.t), 13);
    }

    requestAnimationFrame(draw);
  }

  function line(points: [number, number][], stroke: string, width: number) {
    ctx.beginPath();
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  requestAnimationFrame(draw);
}
