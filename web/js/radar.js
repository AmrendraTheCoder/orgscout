// Animated radar: each blip is an organization, closer to the centre = higher score.

const ACC = "212,255,58";
const TAU = Math.PI * 2;

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

export function mountRadar(canvas, items, { onPick, tip, labels = 3 } = {}) {
  if (!canvas || !items.length) return () => {};
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const max = items[0].total, min = items.at(-1).total, span = Math.max(1, max - min);
  const blips = items.map((s, i) => {
    const norm = (s.total - min) / span;
    return { slug: s.org.slug, name: s.org.name, score: Math.round(s.total), norm, i,
             a: hash(s.org.slug) * TAU, r: 0.13 + 0.82 * (1 - norm) ** 0.85, x: 0, y: 0 };
  });
  let W = 0, raf = 0, hover = null, t0 = performance.now();

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth;
    canvas.width = canvas.height = Math.round(W * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (still) draw(performance.now());
  }

  function draw(now) {
    const c = W / 2, R = W / 2 - 6;
    const sweep = still ? 5.2 : ((now - t0) / 1000) * 0.7;
    ctx.clearRect(0, 0, W, W);

    // rings and cross hairs
    ctx.lineWidth = 1;
    for (let k = 1; k <= 4; k++) {
      ctx.strokeStyle = `rgba(242,239,232,${k === 4 ? 0.16 : 0.07})`;
      ctx.beginPath(); ctx.arc(c, c, (R * k) / 4, 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(242,239,232,.05)";
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 6;
      ctx.beginPath(); ctx.moveTo(c - Math.cos(a) * R, c - Math.sin(a) * R);
      ctx.lineTo(c + Math.cos(a) * R, c + Math.sin(a) * R); ctx.stroke();
    }

    // sweep cone fading behind the leading edge
    const arc = 1.3;
    if (ctx.createConicGradient) {
      const g = ctx.createConicGradient(sweep - arc, c, c);
      const f = arc / TAU;
      g.addColorStop(0, `rgba(${ACC},0)`);
      g.addColorStop(f * 0.6, `rgba(${ACC},.05)`);
      g.addColorStop(f, `rgba(${ACC},.24)`);
      g.addColorStop(Math.min(1, f + 0.0001), `rgba(${ACC},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, sweep - arc, sweep); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = `rgba(${ACC},.9)`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(sweep) * R, c + Math.sin(sweep) * R); ctx.stroke();

    // blips
    ctx.font = '500 10.5px "Geist Mono", ui-monospace, monospace';
    ctx.textBaseline = "middle";
    const taken = [];
    for (const b of blips) {
      b.x = c + Math.cos(b.a) * b.r * R; b.y = c + Math.sin(b.a) * b.r * R;
      const behind = (((sweep - b.a) % TAU) + TAU) % TAU;
      const glow = still ? 0.5 : Math.exp(-behind * 1.1);
      const size = 2.2 + 3.2 * b.norm + (hover === b ? 2 : 0);
      const alpha = 0.3 + 0.7 * Math.max(glow, hover === b ? 1 : 0);
      if (glow > 0.25 || hover === b) {
        ctx.fillStyle = `rgba(${ACC},${0.16 * alpha})`;
        ctx.beginPath(); ctx.arc(b.x, b.y, size + 7 * glow + 3, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = `rgba(${ACC},${alpha})`;
      ctx.beginPath(); ctx.arc(b.x, b.y, size, 0, TAU); ctx.fill();
      if (b.i < labels && W > 300) {
        const right = b.x < c;
        const label = b.name.length > 22 ? b.name.slice(0, 21) + "…" : b.name;
        const w = ctx.measureText(label).width;
        const x0 = right ? b.x + size + 8 : b.x - size - 8 - w;
        const box = [x0 - 4, b.y - 9, x0 + w + 4, b.y + 9];
        const clash = taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
        if (!clash && box[0] > 0 && box[2] < W) {
          taken.push(box);
          ctx.textAlign = "left";
          ctx.fillStyle = `rgba(242,239,232,${0.5 + 0.5 * glow})`;
          ctx.fillText(label, x0, b.y);
        }
      }
    }
    ctx.fillStyle = `rgba(${ACC},1)`;
    ctx.beginPath(); ctx.arc(c, c, 3, 0, TAU); ctx.fill();
    if (!still) raf = requestAnimationFrame(draw);
  }

  function nearest(e) {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    let best = null, bd = 18 * 18;
    for (const b of blips) {
      const d = (b.x - x) ** 2 + (b.y - y) ** 2;
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  function onMove(e) {
    hover = nearest(e);
    canvas.style.cursor = hover ? "pointer" : "crosshair";
    if (tip) {
      if (hover) {
        const box = canvas.getBoundingClientRect();
        tip.innerHTML = "";
        tip.append(hover.name);
        const b = document.createElement("b"); b.textContent = hover.score; tip.append(b);
        tip.style.left = box.left + hover.x + "px"; tip.style.top = box.top + hover.y + "px";
      }
      tip.classList.toggle("on", !!hover);
    }
    if (still) draw(performance.now());
  }
  function onLeave() { hover = null; tip?.classList.remove("on"); if (still) draw(performance.now()); }
  function onClick(e) { const b = nearest(e); if (b && onPick) onPick(b.slug); }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  canvas.addEventListener("mousemove", onMove);
  canvas.addEventListener("mouseleave", onLeave);
  canvas.addEventListener("click", onClick);
  resize();
  if (!still) raf = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(raf); ro.disconnect(); tip?.classList.remove("on");
    canvas.removeEventListener("mousemove", onMove);
    canvas.removeEventListener("mouseleave", onLeave);
    canvas.removeEventListener("click", onClick);
  };
}
