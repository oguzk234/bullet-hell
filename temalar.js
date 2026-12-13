// Görsel temalar. Sadece görünüşü değiştirir; oynanış (hızlar, vurulma alanları) her temada aynı.
// Her tema şunları verir:
//   css    : lobi panelinin renkleri ve yazı tipi
//   font   : oyun içi yazı tipi,  buyuk: yazılar büyük harf mi
//   hud    : oyun içi yazı/çubuk renkleri
//   renk   : boss mermilerinin renkleri (sunucunun 6 rengi sırayla bunlara çevrilir, bkz. KAYNAK)
//   mermi  : boss mermisi çizim tarzı: 'glow' | 'pixel' | 'eye' | 'diamond'
//   cekirdek: 'glow' mermilerin iç rengi,  atis: geminin mermi rengi
//   lazer  : uyarı ve ışın rengi ('r,g,b'), piksel: düz blok mu
//   arka(ctx, rt, dt)          : arka plan (rt: gerçek saniye, oyun dışında da akar)
//   boss(ctx, b, t, ph, hedef) : boss (hedef: geminin konumu ya da null)
//   gemi(ctx, x, y, renk, alfa, rt)
//   ust(ctx, rt)               : en üste efekt (tarama çizgisi, kararma), isteğe bağlı
(function (root) {
  const W = 480, H = 640, BR = 34;   // ortak.js ile aynı (oyun alanı, boss yarıçapı)
  const TAU = Math.PI * 2;
  // Sunucunun kullandığı mermi renkleri (server.js FIRE). Temalar bunları sırayla kendi renklerine çevirir.
  const KAYNAK = ['#ff4f6d', '#ffd34f', '#c58cff', '#7dff8a', '#4fc3ff', '#ff6b9a'];

  // ---------- yardımcılar ----------
  function yildizlar(n) { return Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() })); }
  function yildizAk(list, dt, hiz) { for (const s of list) { s.y += (hiz[0] + s.z * hiz[1]) * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } } }
  function dikey(ctx, renkler) {   // yukarıdan aşağı renk geçişi: [[konum, renk], ...]
    const g = ctx.createLinearGradient(0, 0, 0, H);
    for (const [k, c] of renkler) g.addColorStop(k, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function hale(ctx, x, y, r, renk) {   // yumuşak parlama
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, renk); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function ucgenGemi(ctx, x, y, s) {   // klasik ok ucu gemi şekli
    ctx.beginPath(); ctx.moveTo(x, y - 13 * s); ctx.lineTo(x + 10 * s, y + 10 * s); ctx.lineTo(x, y + 5 * s); ctx.lineTo(x - 10 * s, y + 10 * s); ctx.closePath();
  }
  function sprite(ctx, satirlar, x, y, px, renk) {   // piksel çizim: 'X' dolu, '.' boş
    const w = satirlar[0].length, h = satirlar.length;
    const x0 = Math.round(x - w * px / 2), y0 = Math.round(y - h * px / 2);
    ctx.fillStyle = renk;
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (satirlar[r][c] === 'X') ctx.fillRect(x0 + c * px, y0 + r * px, px, px);
  }
  function taramaCizgisi(ctx, aralik, alfa) {
    ctx.fillStyle = `rgba(0,0,0,${alfa})`;
    for (let y = 0; y < H; y += aralik) ctx.fillRect(0, y, W, 1);
  }
  function simsek(ctx, x0, y0, x1, y1, sapma, adim) {   // zikzak çizgi
    ctx.beginPath(); ctx.moveTo(x0, y0);
    for (let i = 1; i < adim; i++) {
      const k = i / adim;
      ctx.lineTo(x0 + (x1 - x0) * k + (Math.random() - .5) * sapma, y0 + (y1 - y0) * k + (Math.random() - .5) * sapma);
    }
    ctx.lineTo(x1, y1); ctx.stroke();
  }

  // ======================= KLASİK =======================
  const klasikYildiz = yildizlar(140);
  const klasik = {
    ad: 'Klasik',
    css: { bg: '#05040b', panel: 'rgba(14,11,32,.92)', border: '#3a3470', glow: 'rgba(120,90,255,.25)', title1: '#ff6b9a', title2: '#ffd34f',
      text: '#eef', muted: '#a9a4d8', kbd: '#2a2552', btn: '#e8e6ff', btnText: '#120f2a', p1: '#ffd34f', p2: '#ff9f2e', pText: '#120f2a', radius: '16px', font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    font: 'system-ui, sans-serif',
    hud: { text: '#ffffff', accent: '#ff6b9a', muted: '#a9a4d8', hp1: '#ff4f6d', hp2: '#ffd34f', countdown: '#ffd34f' },
    renk: KAYNAK, mermi: 'glow', cekirdek: '#ffffff', atis: 'rgba(255,240,170,.9)',
    lazer: { uyari: '255,60,90', isin: '255,40,90' },
    arka(ctx, rt, dt) {
      yildizAk(klasikYildiz, dt, [20, 60]);
      dikey(ctx, [[0, '#120c2e'], [1, '#070611']]);
      for (const s of klasikYildiz) { ctx.fillStyle = `rgba(200,210,255,${.25 + s.z * .6})`; ctx.fillRect(s.x, s.y, 1 + s.z, 1 + s.z); }
    },
    boss(ctx, b, t, ph) {
      const bc = ['#ff4f6d', '#c58cff', '#ff6b9a'][ph] || '#ff4f6d';
      ctx.globalCompositeOperation = 'lighter'; hale(ctx, b.x, b.y, BR * 2.2, bc); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#1a1030'; ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, TAU); ctx.fill();
      ctx.strokeStyle = bc; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(b.x, b.y, BR - 6 - i * 8, t * (1.5 + i) + i, t * (1.5 + i) + i + 4); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, 6 + Math.sin(t * 6) * 2, 0, TAU); ctx.fill();
    },
    gemi(ctx, x, y, renk, alfa) {
      ctx.globalAlpha = alfa;
      ctx.fillStyle = renk; ucgenGemi(ctx, x, y, 1); ctx.fill();
      ctx.fillStyle = 'rgba(255,200,120,.8)'; ctx.beginPath(); ctx.arc(x, y + 9 + Math.random() * 3, 3, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  };

  // ======================= KOZMİK KORKU =======================
  // Karanlık boşluk, yeşil-mor sis, dev bir göz ve kıvranan dokunaçlar.
  const sis = Array.from({ length: 6 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, r: 160 + Math.random() * 140, f: Math.random() * TAU, mor: i % 2 }));
  const toz = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() }));
  let kirpma = { sonraki: 4, kapali: 0 };   // göz kırpma zamanlaması
  const kozmik = {
    ad: 'Kozmik Korku',
    css: { bg: '#030504', panel: 'rgba(8,14,10,.93)', border: '#2f4a35', glow: 'rgba(90,255,120,.12)', title1: '#9dff9a', title2: '#d8c8a0',
      text: '#dfe8d8', muted: '#8fa58f', kbd: '#1c2a20', btn: '#d8d2b8', btnText: '#0b120d', p1: '#7dff6a', p2: '#3a9a40', pText: '#06100a', radius: '6px', font: 'Georgia, "Times New Roman", serif' },
    font: 'Georgia, serif',
    hud: { text: '#d8e8d0', accent: '#7dff6a', muted: '#7f9a80', hp1: '#3a7a40', hp2: '#b9ff9a', countdown: '#b9ff9a' },
    renk: ['#7dff6a', '#e8dcb0', '#b35cff', '#4dffc3', '#ff3b5c', '#c9ff3b'], mermi: 'eye', atis: 'rgba(232,226,200,.85)',
    lazer: { uyari: '120,255,140', isin: '90,255,120' },
    arka(ctx, rt, dt) {
      dikey(ctx, [[0, '#040705'], [1, '#0b0910']]);
      ctx.globalCompositeOperation = 'lighter';
      for (const s of sis) {
        const x = s.x + Math.sin(rt * 0.07 + s.f) * 60, y = s.y + Math.cos(rt * 0.05 + s.f) * 40;
        hale(ctx, x, y, s.r, s.mor ? 'rgba(90,40,120,.10)' : 'rgba(50,110,60,.10)');
      }
      ctx.globalCompositeOperation = 'source-over';
      for (const d of toz) {
        d.y -= (4 + d.z * 10) * dt; d.x += Math.sin(rt + d.z * 9) * 4 * dt;
        if (d.y < 0) { d.y = H; d.x = Math.random() * W; }
        ctx.fillStyle = `rgba(170,220,160,${.12 + d.z * .25})`; ctx.fillRect(d.x, d.y, 1.5, 1.5);
      }
    },
    boss(ctx, b, t, ph, hedef) {
      const rt = performance.now() / 1000;
      ctx.globalCompositeOperation = 'lighter'; hale(ctx, b.x, b.y, BR * 2.4, ['rgba(80,255,110,.22)', 'rgba(170,80,255,.25)', 'rgba(255,50,70,.28)'][ph]); ctx.globalCompositeOperation = 'source-over';
      // dokunaçlar
      const N = 9;
      for (let i = 0; i < N; i++) {
        const a0 = i * TAU / N + rt * 0.15;
        let x = b.x, y = b.y;
        const pts = [[x, y]];
        for (let s = 1; s <= 14; s++) {
          const a = a0 + Math.sin(rt * 2 + s * 0.5 + i) * 0.35 * s / 14;
          x += Math.cos(a) * BR * 0.17; y += Math.sin(a) * BR * 0.17;
          pts.push([x, y]);
        }
        for (let s = 1; s < pts.length; s++) {
          const w = 9 * (1 - s / pts.length) + 1;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#3d5e40'; ctx.lineWidth = w + 2;
          ctx.beginPath(); ctx.moveTo(pts[s - 1][0], pts[s - 1][1]); ctx.lineTo(pts[s][0], pts[s][1]); ctx.stroke();
          ctx.strokeStyle = '#0d140f'; ctx.lineWidth = w;
          ctx.beginPath(); ctx.moveTo(pts[s - 1][0], pts[s - 1][1]); ctx.lineTo(pts[s][0], pts[s][1]); ctx.stroke();
        }
      }
      // göz (ara sıra kırpar)
      if (rt > kirpma.sonraki) { kirpma.kapali = rt; kirpma.sonraki = rt + 3 + Math.random() * 4; }
      const kapanma = Math.max(0, 1 - Math.abs(rt - kirpma.kapali - 0.08) / 0.08);
      const ry = 22 * (1 - kapanma) + 1;
      ctx.save();
      ctx.beginPath(); ctx.ellipse(b.x, b.y, 30, ry, 0, 0, TAU);
      ctx.fillStyle = '#d9d4b8'; ctx.fill(); ctx.clip();
      ctx.strokeStyle = 'rgba(160,40,55,.55)'; ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3;
        ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a) * 30, b.y + Math.sin(a) * 22);
        ctx.quadraticCurveTo(b.x + Math.cos(a + .3) * 20, b.y + Math.sin(a + .3) * 14, b.x + Math.cos(a) * 14, b.y + Math.sin(a) * 10); ctx.stroke();
      }
      let ix = 0, iy = 0;
      if (hedef) { const a = Math.atan2(hedef.y - b.y, hedef.x - b.x); ix = Math.cos(a) * 10; iy = Math.sin(a) * 7; }
      ctx.fillStyle = ['#5fbf5a', '#9b5fd0', '#d04040'][ph] || '#5fbf5a';
      ctx.beginPath(); ctx.arc(b.x + ix, b.y + iy, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = '#050505'; ctx.beginPath(); ctx.ellipse(b.x + ix, b.y + iy, 3 + ph, 10, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(b.x + ix - 5, b.y + iy - 5, 2.5, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#1b2a1e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(b.x, b.y, 30, ry, 0, 0, TAU); ctx.stroke();
    },
    gemi(ctx, x, y, renk, alfa) {
      ctx.globalAlpha = alfa;
      ctx.fillStyle = renk; ucgenGemi(ctx, x, y, 1); ctx.fill();
      ctx.strokeStyle = '#e8e2c8'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(150,255,140,.6)'; ctx.beginPath(); ctx.arc(x, y + 9 + Math.random() * 2, 2.5, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    },
    ust(ctx) {   // kenarları karart
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.7)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  };

  // ======================= CYBERPUNK =======================
  // Neon şehir silueti, yağmur, ara sıra görüntü bozulması, altıgen boss.
  const binalar = [];
  for (let x = -10; x < W;) {
    const w = 24 + Math.random() * 40, h = 70 + Math.random() * 170;
    const pencere = [];
    for (let py = H - h + 8; py < H - 6; py += 9) for (let px = x + 4; px < x + w - 5; px += 7)
      if (Math.random() < .35) pencere.push([px, py, ['0,240,255', '255,43,214', '255,242,0'][Math.floor(Math.random() * 3)], Math.random()]);
    binalar.push({ x, w, h, pencere, neon: Math.random() < .3 ? ['#ff2bd6', '#00f0ff'][Math.floor(Math.random() * 2)] : null });
    x += w + 2;
  }
  const yagmur = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() }));
  let glitch = { son: 0, sonraki: 2 };
  const glitchVar = rt => rt - glitch.son < 0.12;
  const cyberpunk = {
    ad: 'Cyberpunk',
    css: { bg: '#07040f', panel: 'rgba(10,6,24,.93)', border: '#ff2bd6', glow: 'rgba(0,240,255,.25)', title1: '#00f0ff', title2: '#ff2bd6',
      text: '#e0fbff', muted: '#9a8cc0', kbd: '#22113f', btn: '#00f0ff', btnText: '#07040f', p1: '#ff2bd6', p2: '#a01bff', pText: '#ffffff', radius: '2px', font: 'Consolas, "Courier New", monospace' },
    font: 'Consolas, "Courier New", monospace',
    hud: { text: '#e0fbff', accent: '#00f0ff', muted: '#8a7aa8', hp1: '#ff2bd6', hp2: '#00f0ff', countdown: '#00f0ff' },
    renk: ['#ff2bd6', '#fff200', '#00f0ff', '#39ff14', '#9b7bff', '#ff6b2b'], mermi: 'diamond', atis: 'rgba(0,240,255,.95)',
    lazer: { uyari: '255,43,214', isin: '255,43,214' },
    arka(ctx, rt, dt) {
      if (rt > glitch.sonraki) { glitch.son = rt; glitch.sonraki = rt + 2 + Math.random() * 4; }
      dikey(ctx, [[0, '#0a0418'], [0.6, '#140524'], [1, '#1d0730']]);
      for (const b of binalar) {
        ctx.fillStyle = '#0c0620'; ctx.fillRect(b.x, H - b.h, b.w, b.h);
        for (const [px, py, c, f] of b.pencere) {
          const yan = Math.sin(rt * 0.7 + f * 40) > -0.9;   // ara sıra sönen pencereler
          if (yan) { ctx.fillStyle = `rgba(${c},.28)`; ctx.fillRect(px, py, 3, 4); }
        }
        if (b.neon) { ctx.fillStyle = b.neon; ctx.globalAlpha = .55 + Math.sin(rt * 3 + b.x) * .25; ctx.fillRect(b.x, H - b.h, b.w, 2); ctx.globalAlpha = 1; }
      }
      ctx.strokeStyle = 'rgba(0,240,255,.22)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const r of yagmur) {
        r.y += (520 + r.z * 380) * dt; r.x -= 60 * dt;
        if (r.y > H) { r.y = -20; r.x = Math.random() * (W + 60); }
        ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 2, r.y + 10 + r.z * 8);
      }
      ctx.stroke();
    },
    boss(ctx, b, t, ph) {
      const rt = performance.now() / 1000;
      const gx = glitchVar(rt) ? (Math.random() - .5) * 10 : 0;
      const neon = ['#ff2bd6', '#fff200', '#ff3b3b'][ph] || '#ff2bd6';
      const altigen = (x, y, r, a) => { ctx.beginPath(); for (let i = 0; i < 6; i++) { const q = a + i * TAU / 6; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * r, y + Math.sin(q) * r); } ctx.closePath(); };
      ctx.globalCompositeOperation = 'lighter'; hale(ctx, b.x, b.y, BR * 2.2, neon === '#ff2bd6' ? 'rgba(255,43,214,.35)' : neon === '#fff200' ? 'rgba(255,242,0,.3)' : 'rgba(255,59,59,.35)'); ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,40,90,.6)'; altigen(b.x - 3 + gx, b.y, BR, t * 0.4); ctx.stroke();   // renk kayması
      ctx.strokeStyle = 'rgba(0,240,255,.6)'; altigen(b.x + 3 + gx, b.y, BR, t * 0.4); ctx.stroke();
      ctx.fillStyle = '#0a0618'; altigen(b.x + gx, b.y, BR, t * 0.4); ctx.fill();
      ctx.strokeStyle = neon; ctx.stroke();
      ctx.strokeStyle = '#00f0ff'; ctx.lineWidth = 2;
      ctx.beginPath(); for (let i = 0; i < 3; i++) { const q = -t * 1.6 + i * TAU / 3; ctx[i ? 'lineTo' : 'moveTo'](b.x + gx + Math.cos(q) * 18, b.y + Math.sin(q) * 18); } ctx.closePath(); ctx.stroke();
      ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(224,251,255,.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(b.x + gx, b.y, BR + 9, t, t + TAU); ctx.stroke(); ctx.setLineDash([]);
      const k = 5 + Math.sin(t * 8) * 2;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(b.x + gx - k / 2, b.y - k / 2, k, k);
    },
    gemi(ctx, x, y, renk, alfa) {
      ctx.globalAlpha = alfa;
      ctx.shadowColor = renk; ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(5,3,15,.85)'; ucgenGemi(ctx, x, y, 1.05); ctx.fill();
      ctx.strokeStyle = renk; ctx.lineWidth = 2; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff2bd6'; ctx.fillRect(x - 1.5, y + 7 + Math.random() * 3, 3, 4);
      ctx.globalAlpha = 1;
    },
    ust(ctx, rt) {
      taramaCizgisi(ctx, 3, .16);
      if (glitchVar(rt)) {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i % 2 ? 'rgba(0,240,255,.12)' : 'rgba(255,43,214,.14)';
          ctx.fillRect(0, Math.random() * H, W, 4 + Math.random() * 14);
        }
      }
    }
  };

  // ======================= SYNTHWAVE =======================
  // Mor gökyüzü, çizgili gün batımı güneşi, dağ silueti ve kayan neon zemin ızgarası.
  const UFUK = 400;
  const dag = [];
  for (let x = 0; x <= W; x += 24) dag.push([x, UFUK - 10 - Math.abs(Math.sin(x * 0.021) * 40 + Math.sin(x * 0.057) * 22)]);
  const synthYildiz = yildizlar(70).map(s => ({ ...s, y: s.y * 0.55 }));
  const synthwave = {
    ad: 'Synthwave',
    css: { bg: '#12002b', panel: 'rgba(28,6,48,.92)', border: '#ff3fa4', glow: 'rgba(255,63,164,.3)', title1: '#ff3fa4', title2: '#ffb347',
      text: '#fff0fb', muted: '#c8a2e8', kbd: '#3b0f62', btn: '#00e5ff', btnText: '#12002b', p1: '#ffb347', p2: '#ff3fa4', pText: '#12002b', radius: '12px', font: '"Trebuchet MS", "Segoe UI", sans-serif' },
    font: '"Trebuchet MS", sans-serif',
    hud: { text: '#fff0fb', accent: '#00e5ff', muted: '#c8a2e8', hp1: '#ff3fa4', hp2: '#ffb347', countdown: '#ffb347' },
    renk: ['#ff3fa4', '#ffb347', '#00e5ff', '#b967ff', '#ff71ce', '#fffb96'], mermi: 'glow', cekirdek: '#ffffff', atis: 'rgba(0,229,255,.95)',
    lazer: { uyari: '255,63,164', isin: '255,63,164' },
    arka(ctx, rt) {
      dikey(ctx, [[0, '#0d0221'], [0.4, '#240845'], [UFUK / H, '#6a1259'], [UFUK / H + 0.001, '#0d0221'], [1, '#12002b']]);
      for (const s of synthYildiz) { ctx.fillStyle = `rgba(255,230,255,${.2 + s.z * .5 * (0.6 + 0.4 * Math.sin(rt * 2 + s.x))})`; ctx.fillRect(s.x, s.y, 1.5, 1.5); }
      // güneş (soluk tutuluyor ki mermiler seçilsin)
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, UFUK); ctx.clip();
      const sx = W / 2, sy = 318, sr = 100;
      const g = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
      g.addColorStop(0, 'rgba(255,215,80,.4)'); g.addColorStop(1, 'rgba(255,50,150,.4)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4a0d52';
      for (let i = 0; i < 7; i++) { const y = sy + 10 + i * 13 + (rt * 8) % 13, h = 2 + i * 1.3; ctx.fillRect(sx - sr, y, sr * 2, h); }
      ctx.restore();
      // dağlar
      ctx.fillStyle = '#1a0638'; ctx.beginPath(); ctx.moveTo(0, UFUK);
      for (const [x, y] of dag) ctx.lineTo(x, y);
      ctx.lineTo(W, UFUK); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,63,164,.5)'; ctx.lineWidth = 1; ctx.stroke();
      // zemin ızgarası
      ctx.strokeStyle = 'rgba(255,63,164,.4)'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let i = -12; i <= 12; i++) { ctx.moveTo(W / 2 + i * 14, UFUK); ctx.lineTo(W / 2 + i * 120, H); }
      const kay = (rt * 0.5) % 1;
      for (let i = 0; i < 10; i++) { const k = (i + kay) / 10, y = UFUK + (H - UFUK) * k * k; ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,63,164,.8)'; ctx.fillRect(0, UFUK, W, 1.5);
    },
    boss(ctx, b, t, ph) {
      const kenar = ['#00e5ff', '#ffb347', '#ff3fa4'][ph] || '#00e5ff';
      ctx.globalCompositeOperation = 'lighter'; hale(ctx, b.x, b.y, BR * 2.2, ph === 2 ? 'rgba(255,63,164,.4)' : ph === 1 ? 'rgba(255,179,71,.35)' : 'rgba(0,229,255,.32)'); ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(0, b.y - BR, 0, b.y + BR);
      g.addColorStop(0, '#f2fbff'); g.addColorStop(0.45, '#8c7cff'); g.addColorStop(0.5, '#2a0a4a'); g.addColorStop(1, '#ff3fa4');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, TAU); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, TAU); ctx.clip();
      ctx.fillStyle = '#12002b';
      for (let i = 0; i < 5; i++) ctx.fillRect(b.x - BR, b.y + 4 + i * 6, BR * 2, 1 + i * 0.6);
      ctx.restore();
      ctx.strokeStyle = kenar; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(b.x, b.y, BR + 12, 8, Math.sin(t) * 0.2, 0, TAU); ctx.stroke();
    },
    gemi(ctx, x, y, renk, alfa) {
      ctx.globalAlpha = alfa;
      ctx.globalCompositeOperation = 'lighter'; hale(ctx, x, y + 9, 12, 'rgba(255,63,164,.7)'); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = renk; ucgenGemi(ctx, x, y, 1); ctx.fill();
      ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };

  // ======================= RETRO =======================
  // Siyah ekran, piksel piksel çizim, sınırlı renkler.
  const UFO1 = [
    '.....XXX.....',
    '...XXXXXXX...',
    '..XXXXXXXXX..',
    '.XX..XXX..XX.',
    'XXXXXXXXXXXXX',
    'X.XXX.X.XXX.X',
    '.XXXXXXXXXXX.',
    '..X..X.X..X..',
    '.X...X.X...X.'
  ];
  const UFO2 = UFO1.slice(0, 7).concat(['..X..X.X..X..', '..X.X...X.X..']);
  const GEMI = [
    '.....X.....',
    '....XXX....',
    '....XXX....',
    '.XXXXXXXXX.',
    'XXXXXXXXXXX',
    'XXXXXXXXXXX',
    'XX.......XX'
  ];
  const retroYildiz = yildizlar(60).map(s => ({ ...s, x: Math.round(s.x / 2) * 2 }));
  const retro = {
    ad: 'Retro',
    css: { bg: '#000000', panel: '#000000', border: '#33ff33', glow: 'rgba(51,255,51,.15)', title1: '#33ff33', title2: '#ffffff',
      text: '#ffffff', muted: '#33cc33', kbd: '#113311', btn: '#ffffff', btnText: '#000000', p1: '#33ff33', p2: '#33ff33', pText: '#000000', radius: '0px', font: '"Courier New", Consolas, monospace' },
    font: '"Courier New", monospace', buyuk: true,
    hud: { text: '#ffffff', accent: '#33ff33', muted: '#1fa01f', hp1: '#33ff33', hp2: '#33ff33', countdown: '#33ff33' },
    renk: ['#ff3333', '#ffff33', '#33ffff', '#33ff33', '#ffffff', '#ff33ff'], mermi: 'pixel', atis: '#ffffff',
    lazer: { uyari: '255,255,255', isin: '255,51,51', piksel: true },
    arka(ctx, rt, dt) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      yildizAk(retroYildiz, dt, [10, 25]);
      for (const s of retroYildiz) {
        if (Math.sin(rt * 3 + s.x) < -0.6) continue;   // göz kırpan yıldızlar
        ctx.fillStyle = s.z > .7 ? '#ffffff' : '#666666'; ctx.fillRect(s.x, Math.round(s.y / 2) * 2, 2, 2);
      }
      ctx.fillStyle = '#33ff33'; ctx.fillRect(0, H - 3, W, 2);
    },
    boss(ctx, b, t, ph) {
      const renk = ['#33ff33', '#ffff33', '#ff3333'][ph] || '#33ff33';
      sprite(ctx, Math.floor(t / 0.4) % 2 ? UFO2 : UFO1, b.x, b.y, 5, renk);
    },
    gemi(ctx, x, y, renk, alfa) {
      ctx.globalAlpha = alfa; sprite(ctx, GEMI, x, y + 2, 2, renk); ctx.globalAlpha = 1;
    },
    ust(ctx) { taramaCizgisi(ctx, 2, .22); }
  };

  // ======================= ZAMAN YOLCULUĞU =======================
  // 80'ler gece yolu: alevli lastik izleri, çakan şimşekler, saat kadranı şeklinde bir zaman makinesi.
  let simsekZaman = { son: -9, sonraki: 4, x: 0 };
  const zaman = {
    ad: 'Zaman Yolculuğu',
    css: { bg: '#05070d', panel: 'rgba(10,14,24,.93)', border: '#ff7a1a', glow: 'rgba(79,216,255,.22)', title1: '#ff7a1a', title2: '#4fd8ff',
      text: '#f3ead2', muted: '#8f9bb3', kbd: '#1b2336', btn: '#d9dee6', btnText: '#0a0e18', p1: '#ffc93c', p2: '#ff7a1a', pText: '#1a0d00', radius: '4px', font: 'Consolas, "Courier New", monospace' },
    font: 'Consolas, monospace',
    hud: { text: '#f3ead2', accent: '#ff7a1a', muted: '#7d8aa0', hp1: '#ff7a1a', hp2: '#ffc93c', countdown: '#ff7a1a' },
    renk: ['#ff7a1a', '#ffc93c', '#4fd8ff', '#bff4ff', '#ff3d3d', '#f3ead2'], mermi: 'glow', cekirdek: '#fff7e0', atis: 'rgba(255,201,60,.95)',
    lazer: { uyari: '79,216,255', isin: '79,216,255' },
    arka(ctx, rt) {
      dikey(ctx, [[0, '#060a18'], [1, '#0b0d14']]);
      // yol ve şerit çizgileri
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(110, 0, 260, H);
      ctx.fillStyle = 'rgba(243,234,210,.12)';
      for (let y = -40 + (rt * 260) % 60; y < H; y += 60) ctx.fillRect(W / 2 - 2, y, 4, 28);
      // iki alevli iz
      ctx.globalCompositeOperation = 'lighter';
      for (const x of [170, 310]) {
        for (let y = 0; y < H; y += 10) {
          const f = Math.sin(y * 0.15 + rt * 18 + x) * .5 + .5;
          ctx.fillStyle = `rgba(255,${100 + f * 80},20,${.06 + f * .08})`;
          ctx.fillRect(x - 3 - f * 3, y, 6 + f * 6, 10);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      // ara sıra şimşek
      if (rt > simsekZaman.sonraki) { simsekZaman.son = rt; simsekZaman.sonraki = rt + 4 + Math.random() * 5; simsekZaman.x = 60 + Math.random() * (W - 120); }
      const s = rt - simsekZaman.son;
      if (s < 0.18) {
        ctx.fillStyle = `rgba(190,240,255,${.1 * (1 - s / .18)})`; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = `rgba(220,248,255,${1 - s / .18})`; ctx.lineWidth = 2;
        simsek(ctx, simsekZaman.x, 0, simsekZaman.x + (Math.random() - .5) * 80, 230, 30, 9);
      }
    },
    boss(ctx, b, t, ph) {
      const ark = ['#4fd8ff', '#ffc93c', '#ff3d3d'][ph] || '#4fd8ff';
      ctx.globalCompositeOperation = 'lighter'; hale(ctx, b.x, b.y, BR * 2.2, ph === 2 ? 'rgba(255,61,61,.35)' : ph === 1 ? 'rgba(255,201,60,.3)' : 'rgba(79,216,255,.3)'); ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(b.x - BR, b.y - BR, b.x + BR, b.y + BR);
      g.addColorStop(0, '#e6ebf2'); g.addColorStop(0.5, '#7d8794'); g.addColorStop(1, '#cfd5de');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, b.y, BR, 0, TAU); ctx.fill();
      ctx.fillStyle = '#121828'; ctx.beginPath(); ctx.arc(b.x, b.y, BR - 6, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        const a = i * TAU / 12, r1 = BR - 9, r2 = i % 3 ? BR - 12 : BR - 15;
        ctx.beginPath(); ctx.moveTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1); ctx.lineTo(b.x + Math.cos(a) * r2, b.y + Math.sin(a) * r2); ctx.stroke();
      }
      const ibre = (a, l, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + Math.cos(a) * l, b.y + Math.sin(a) * l); ctx.stroke(); };
      ibre(t * 0.8 - Math.PI / 2, 12, 3, '#ff7a1a');
      ibre(t * 6 - Math.PI / 2, 19, 2, '#4fd8ff');
      ctx.fillStyle = '#f3ead2'; ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = ark; ctx.lineWidth = 1.5;   // etrafında çakan elektrik
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU, a2 = a + 0.6 + Math.random() * 0.6;
        simsek(ctx, b.x + Math.cos(a) * (BR + 2), b.y + Math.sin(a) * (BR + 2), b.x + Math.cos(a2) * (BR + 4), b.y + Math.sin(a2) * (BR + 4), 14, 5);
      }
    },
    gemi(ctx, x, y, renk, alfa) {
      ctx.globalAlpha = alfa;
      ctx.globalCompositeOperation = 'lighter';
      for (const dx of [-6, 6]) {   // arkada iki alev
        const l = 10 + Math.random() * 8;
        ctx.fillStyle = 'rgba(255,140,30,.8)'; ctx.beginPath(); ctx.moveTo(dx + x - 2.5, y + 8); ctx.lineTo(dx + x + 2.5, y + 8); ctx.lineTo(dx + x, y + 8 + l); ctx.closePath(); ctx.fill();
      }
      hale(ctx, x, y + 4, 16, 'rgba(79,216,255,.45)');
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(x - 10, 0, x + 10, 0);
      g.addColorStop(0, '#7d8794'); g.addColorStop(0.5, '#eef2f7'); g.addColorStop(1, '#7d8794');
      ctx.fillStyle = g; ucgenGemi(ctx, x, y, 1.05); ctx.fill();
      ctx.fillStyle = renk; ctx.fillRect(x - 1.5, y - 6, 3, 10);
      ctx.globalAlpha = 1;
    }
  };

  const Temalar = { klasik, kozmik, cyberpunk, synthwave, retro, zaman };
  for (const th of Object.values(Temalar)) {   // sunucu renklerini tema renklerine çeviren tablo
    th.renkOf = {};
    KAYNAK.forEach((c, i) => th.renkOf[c] = th.renk[i] || c);
  }
  root.Temalar = Temalar;
})(this);
