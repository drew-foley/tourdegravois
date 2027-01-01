const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function fireworks(canvas) {
  const ctx = canvas.getContext('2d');
  const colors = ['#ffc845', '#ff4d63', '#ffffff', '#6fb1ff'];
  let bits = [], raf = 0, last = 0;
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2), r = canvas.getBoundingClientRect();
    canvas.width = r.width * d; canvas.height = r.height * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    return r;
  }
  function frame(now) {
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    bits = bits.filter((b) => (b.life -= dt) > 0);
    for (const b of bits) {
      const drag = Math.exp(-1.7 * dt);
      b.vx *= drag; b.vy = b.vy * drag + 42 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      ctx.globalAlpha = Math.min(1, b.life / .9);
      ctx.strokeStyle = b.c; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * .09, b.y - b.vy * .09); ctx.stroke();
    }
    raf = bits.length ? requestAnimationFrame(frame) : 0;
  }
  return {
    size,
    burst(x, y, power = 190, count = 64) {
      if (calm) return;
      const c = colors[Math.random() * colors.length | 0];
      for (let i = 0; i < count; i++) {
        const a = i / count * Math.PI * 2, v = power * (i % 2 ? 1 : .6) * (.9 + Math.random() * .2);
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life: 1.3 + Math.random() * .7 });
      }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    },
  };
}

const skyCanvas = document.getElementById('sky'), sky = fireworks(skyCanvas);
let skyBox = sky.size(), skyOn = true;
addEventListener('resize', () => { skyBox = sky.size(); });
new IntersectionObserver(([e]) => { skyOn = e.isIntersecting; }).observe(skyCanvas);
const pop = () => {
  if (skyOn && !document.hidden) sky.burst(skyBox.width * (.08 + Math.random() * .84), skyBox.height * (.08 + Math.random() * .3), 130 + Math.random() * 110);
};
pop(); setTimeout(pop, 350); setInterval(pop, 1500);

function celebrate() {
  const c = document.getElementById('party'), show = fireworks(c), r = show.size();
  for (let i = 0; i < 6; i++) setTimeout(() => show.burst(r.width * (.15 + Math.random() * .7), r.height * (.15 + Math.random() * .5), 260, 80), i * 260);
}
