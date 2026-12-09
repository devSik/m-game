/* 바둑알 물리: 미끄러짐(마찰), 알끼리 부딪힘, 판 밖으로 떨어짐. 알까기와 바둑알 튕기기가 함께 쓴다. */
window.Stones = (function () {
  const E = 0.9; // 부딪힐 때 튕기는 정도

  function world({ W, H, friction }) {
    const S = { W, H, friction, bodies: [] };
    S.add = (x, y, team, r) => { const b = { x, y, vx: 0, vy: 0, r, team, alive: true, fall: 0 }; S.bodies.push(b); return b; };
    S.alive = team => S.bodies.filter(b => b.alive && (team == null || b.team === team));
    S.moving = () => S.bodies.some(b => (b.alive && (b.vx * b.vx + b.vy * b.vy) > 4) || b.fall > 0);
    // 반환: {hit: 가장 센 충돌 세기, fell: 이번에 떨어진 알 목록}
    S.step = dt => {
      const sub = 6, h = dt / sub; let hit = 0; const fell = [];
      for (let k = 0; k < sub; k++) {
        for (const b of S.bodies) {
          if (!b.alive) continue;
          const sp = Math.hypot(b.vx, b.vy);
          if (sp > 0) { const ns = Math.max(0, sp - S.friction * h); b.vx *= ns / sp; b.vy *= ns / sp; b.x += b.vx * h; b.y += b.vy * h; }
        }
        const A = S.bodies;
        for (let i = 0; i < A.length; i++) {
          const a = A[i]; if (!a.alive) continue;
          for (let j = i + 1; j < A.length; j++) {
            const b = A[j]; if (!b.alive) continue;
            const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = a.r + b.r;
            if (d >= min || d === 0) continue;
            const nx = dx / d, ny = dy / d, push = (min - d) / 2;
            a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
            const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
            if (rv < 0) { const imp = -(1 + E) * rv / 2; a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny; hit = Math.max(hit, -rv); }
          }
        }
        for (const b of S.bodies) {
          if (b.alive && (b.x < 0 || b.x > S.W || b.y < 0 || b.y > S.H)) { b.alive = false; b.fall = 1; fell.push(b); }
        }
      }
      for (const b of S.bodies) {
        if (!b.alive && b.fall > 0) { b.fall = Math.max(0, b.fall - dt * 2.2); b.x += b.vx * dt * .4; b.y += b.vy * dt * .4; }
        if (b.alive && Math.hypot(b.vx, b.vy) < 2) { b.vx = 0; b.vy = 0; }
      }
      return { hit, fell };
    };
    return S;
  }

  /* 알 그리기 (team: 'black' | 'white' | 'gray') */
  function draw(ctx, b, highlight) {
    const s = b.alive ? 1 : b.fall; if (s <= 0) return;
    const r = b.r * s;
    ctx.save();
    ctx.globalAlpha = b.alive ? 1 : s;
    ctx.beginPath(); ctx.ellipse(b.x + r * .12, b.y + r * .18, r, r * .96, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fill();
    const g = ctx.createRadialGradient(b.x - r * .35, b.y - r * .4, r * .1, b.x, b.y, r);
    if (b.team === 'black') { g.addColorStop(0, '#6a6a6a'); g.addColorStop(.35, '#2a2a2a'); g.addColorStop(1, '#0b0b0b'); }
    else if (b.team === 'white') { g.addColorStop(0, '#ffffff'); g.addColorStop(.6, '#f1efe8'); g.addColorStop(1, '#c9c5b9'); }
    else { g.addColorStop(0, '#b9c3cc'); g.addColorStop(1, '#6e7a86'); }
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    if (highlight) { ctx.lineWidth = r * .16; ctx.strokeStyle = highlight; ctx.stroke(); }
    ctx.restore();
  }

  /* 손가락으로 알을 뒤로 당겼다 놓아 튕기기.
     opt: canvas, size:{w}, pick(x,y)->알|null, onShot(b,vx,vy), maxPull, maxSpeed, enabled()->bool, onTap() */
  function aim(opt) {
    const st = { b: null, x: 0, y: 0, power: 0 };
    const c = opt.canvas;
    c.addEventListener('pointerdown', e => {
      if (!opt.enabled()) return;
      const p = Kit.toLocal(c, e, opt.size.w); const b = opt.pick(p.x, p.y);
      if (!b) { opt.onMiss && opt.onMiss(); return; }
      st.b = b; st.x = p.x; st.y = p.y; st.power = 0;
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    });
    c.addEventListener('pointermove', e => {
      if (!st.b) return;
      const p = Kit.toLocal(c, e, opt.size.w); st.x = p.x; st.y = p.y;
      st.power = Math.min(1, Math.hypot(st.b.x - st.x, st.b.y - st.y) / opt.maxPull);
    });
    const end = () => {
      if (!st.b) return;
      const b = st.b, dx = b.x - st.x, dy = b.y - st.y, len = Math.hypot(dx, dy);
      st.b = null;
      if (len < b.r * .7) { opt.onTap && opt.onTap(b); return; }
      const sp = opt.maxSpeed * Math.pow(Math.min(1, len / opt.maxPull), 1.15);
      opt.onShot(b, dx / len * sp, dy / len * sp);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', () => { st.b = null; });
    return st;
  }

  /* 조준선 그리기: 당긴 반대쪽으로 화살표, 힘 표시 */
  function drawAim(ctx, st, maxLen) {
    if (!st.b) return;
    const b = st.b, dx = b.x - st.x, dy = b.y - st.y, len = Math.hypot(dx, dy);
    if (len < b.r * .7) return;
    const ux = dx / len, uy = dy / len, p = st.power, L = b.r * 1.4 + maxLen * p;
    const col = p < .5 ? '#3fbf6f' : p < .8 ? '#f2b705' : '#e5483a';
    ctx.save();
    ctx.setLineDash([b.r * .35, b.r * .35]); ctx.lineWidth = b.r * .12; ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); ctx.moveTo(b.x + ux * L, b.y + uy * L); ctx.lineTo(b.x + ux * (L + maxLen * .9), b.y + uy * (L + maxLen * .9)); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = b.r * .42; ctx.lineCap = 'round'; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(b.x + ux * b.r * 1.15, b.y + uy * b.r * 1.15); ctx.lineTo(b.x + ux * L, b.y + uy * L); ctx.stroke();
    const hx = b.x + ux * (L + b.r * .5), hy = b.y + uy * (L + b.r * .5);
    ctx.beginPath(); ctx.moveTo(hx, hy);
    ctx.lineTo(hx - ux * b.r * .9 - uy * b.r * .6, hy - uy * b.r * .9 + ux * b.r * .6);
    ctx.lineTo(hx - ux * b.r * .9 + uy * b.r * .6, hy - uy * b.r * .9 - ux * b.r * .6);
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
    // 당기는 손가락 쪽 고무줄
    ctx.lineWidth = b.r * .1; ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(st.x, st.y); ctx.stroke();
    // 힘 글자
    ctx.font = `700 ${b.r * .8}px "Noto Sans KR",sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = b.r * .18;
    const t = `힘 ${Math.round(p * 100)}`; ctx.strokeText(t, st.x, st.y - b.r * 1.3); ctx.fillText(t, st.x, st.y - b.r * 1.3);
    ctx.restore();
  }

  return { world, draw, aim, drawAim };
})();
