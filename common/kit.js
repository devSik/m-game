/* M 게임방 공통 기능: 저장, 소리, 진동, 화면 꺼짐 방지, 단계 고르기, 결과 화면.
   각 게임 페이지에는 다음 id가 있어야 한다:
   home, game, result, levels, btnContinue(contTitle, contSub), optSound, btnHome, stageName, msg,
   resTitle, resText, resBest, btnNext, btnRetry, btnToHome, (선택) btnMore */
window.Kit = (function () {
  const $ = id => document.getElementById(id);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const fmtTime = ms => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m ? `${m}분 ${s % 60}초` : `${s}초`; };

  function store(prefix) {
    return {
      get(k, d) { try { const v = localStorage.getItem(prefix + ':' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
      set(k, v) { try { localStorage.setItem(prefix + ':' + k, JSON.stringify(v)); } catch (e) {} },
      del(k) { try { localStorage.removeItem(prefix + ':' + k); } catch (e) {} }
    };
  }

  /* opt: prefix, stages, describe(cfg,i), tileSub(cfg,i), recordShort(v), recordLong(v), better(a,b), start(i,cfg), stop() */
  function create(opt) {
    const st = store(opt.prefix);
    const settings = { sound: st.get('sound', true) };
    let actx = null, wake = null, current = 0;

    function audio() {
      if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
      if (actx.state === 'suspended') actx.resume().catch(() => {});
      return actx;
    }
    function tone(f, d, t = 0, v = .15, type = 'sine') {
      if (!settings.sound) return; const a = audio(); if (!a) return;
      const o = a.createOscillator(), g = a.createGain(), s = a.currentTime + t;
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(v, s + .012); g.gain.exponentialRampToValueAtTime(.0001, s + d);
      o.connect(g); g.connect(a.destination); o.start(s); o.stop(s + d + .05);
    }
    function noise(d = .08, v = .2, t = 0) {
      if (!settings.sound) return; const a = audio(); if (!a) return;
      const len = Math.floor(a.sampleRate * d), buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      const src = a.createBufferSource(), g = a.createGain(); src.buffer = buf; g.gain.value = v;
      src.connect(g); g.connect(a.destination); src.start(a.currentTime + t);
    }
    const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
    async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} }
    function releaseAwake() { try { wake && wake.release(); } catch (e) {} wake = null; }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('game').hidden && $('result').hidden) keepAwake(); });

    const cleared = () => st.get('cleared', []);
    const nextStage = () => { const c = cleared(); const i = opt.stages.findIndex((_, k) => !c.includes(k)); return i < 0 ? 0 : i; };

    function renderHome() {
      const c = cleared(), t = nextStage(), all = opt.stages.every((_, i) => c.includes(i));
      $('contTitle').textContent = all ? '1단계부터 다시 하기' : c.length ? `${t + 1}단계 이어하기` : '1단계 시작하기';
      $('contSub').textContent = all ? '모든 단계를 끝내셨어요!' : opt.describe(opt.stages[t], t);
      $('levels').innerHTML = opt.stages.map((cfg, i) => {
        const done = c.includes(i), rec = st.get('rec' + i, null);
        const best = done ? (rec != null ? '✓ ' + opt.recordShort(rec) : '✓') : (i === t && !all ? '여기부터' : '');
        return `<button class="level${done ? ' cleared' : ''}${i === t && !all ? ' next' : ''}" data-stage="${i}" aria-label="${i + 1}단계 ${opt.describe(cfg, i)}">` +
          `<span class="name">${i + 1}</span><span class="size">${opt.tileSub(cfg, i)}</span><span class="best">${best}</span></button>`;
      }).join('');
      const s = $('optSound'); s.setAttribute('aria-pressed', settings.sound); s.lastElementChild.textContent = settings.sound ? '소리 켜짐' : '소리 꺼짐';
    }
    function showHome() {
      opt.stop && opt.stop(); releaseAwake();
      $('result').hidden = true; $('game').hidden = true; $('home').hidden = false; renderHome();
    }
    function start(i) {
      i = Math.max(0, Math.min(opt.stages.length - 1, i | 0)); current = i;
      audio(); opt.stop && opt.stop();
      $('home').hidden = true; $('result').hidden = true; $('game').hidden = false;
      $('stageName').textContent = (i + 1) + '단계';
      keepAwake();
      requestAnimationFrame(() => opt.start(i, opt.stages[i]));
    }
    function say(t, cls = '') { const m = $('msg'); m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); }

    /* finish({win, title, text, record, extra:{label, action}}) */
    function finish(r) {
      releaseAwake();
      const i = current, isLast = i === opt.stages.length - 1;
      let bestLine = '';
      if (r.win) {
        [523, 659, 784, 1047, 1319].forEach((f, k) => tone(f, .45, k * .13, .16)); buzz([60, 60, 60]);
        const c = cleared(); if (!c.includes(i)) { c.push(i); st.set('cleared', c); }
        if (r.record != null) {
          const prev = st.get('rec' + i, null), isBest = prev == null || opt.better(r.record, prev);
          if (isBest) st.set('rec' + i, r.record);
          bestLine = isBest ? (prev == null ? '첫 기록이에요!' : `최고 기록을 새로 세우셨어요! (전에는 ${opt.recordLong(prev)})`) : `최고 기록은 ${opt.recordLong(prev)}이에요`;
        }
      } else {
        [392, 349, 330].forEach((f, k) => tone(f, .35, k * .18, .12, 'triangle'));
      }
      $('resTitle').textContent = r.title || (r.win ? (isLast ? '모든 단계를 끝내셨어요!' : '성공이에요!') : '아쉬워요');
      $('resText').innerHTML = r.text || '';
      $('resBest').textContent = bestLine || (r.win ? '' : '다시 하면 분명 하실 수 있어요');
      $('btnNext').hidden = !r.win || isLast;
      if (r.win && !isLast) $('btnNext').textContent = `다음 단계로 (${i + 2}단계)`;
      $('btnRetry').textContent = r.win ? '이 단계 다시 하기' : '다시 도전하기';
      const more = $('btnMore');
      if (more) {
        more.hidden = !(r.extra && r.extra.label);
        if (r.extra && r.extra.label) { more.textContent = r.extra.label; more.onclick = () => { $('result').hidden = true; keepAwake(); r.extra.action(); }; }
      }
      setTimeout(() => {
        $('result').hidden = false;
        const f = [...document.querySelectorAll('#result .actions button')].find(b => !b.hidden); f && f.focus({ preventScroll: true });
      }, r.delay == null ? 600 : r.delay);
    }

    $('levels').addEventListener('click', e => { const b = e.target.closest('.level'); if (b) start(+b.dataset.stage); });
    $('btnContinue').addEventListener('click', () => start(nextStage()));
    $('btnHome').addEventListener('click', showHome);
    $('btnNext').addEventListener('click', () => start(current + 1));
    $('btnRetry').addEventListener('click', () => start(current));
    $('btnToHome').addEventListener('click', showHome);
    $('optSound').addEventListener('click', () => { settings.sound = !settings.sound; st.set('sound', settings.sound); renderHome(); if (settings.sound) tone(660, .15); });
    renderHome();

    return { store: st, settings, audio, tone, noise, buzz, say, finish, showHome, start, keepAwake, get stage() { return current; } };
  }

  /* 캔버스를 부모 크기에 맞춰 선명하게 그리기. 논리 좌표(w×h)를 화면에 맞춤 */
  function fitCanvas(canvas, wrap, w, h, maxScale = 3) {
    const W = wrap.clientWidth, H = wrap.clientHeight;
    if (!W || !H) return null;
    const scale = Math.min(W / w, H / h, maxScale);
    const cw = Math.floor(w * scale), ch = Math.floor(h * scale), dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    return { ctx, scale };
  }
  /* 화면 좌표 → 논리 좌표 */
  function toLocal(canvas, e, w) {
    const r = canvas.getBoundingClientRect(), s = r.width / w;
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  }

  return { create, store, shuffle, wait, fmtTime, fitCanvas, toLocal };
})();
