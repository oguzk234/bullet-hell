// HAKEM: oyunun kurallarını yürüten kısım (odalar, boss'un canı, mermi desenleri, kim kazandı).
// Eskiden server.js'te Node.js ile çalışıyordu. Artık odayı kuran kişinin tarayıcı sekmesinde çalışıyor.
// Kurallar aynı; sadece mesajların nasıl taşındığı değişti (bkz. index.html, PeerJS bölümü).
// Hakem oyunculara 'ws' adlı bir nesnenin send(mesaj) fonksiyonuyla konuşur:
// odayı kuranın kendisi için bu doğrudan bir fonksiyon çağrısı, diğerleri için PeerJS bağlantısı.
(function (root) {
  const O = root.Ortak, A = root.Ayarlar;
  const TICK = 1000 / 30;       // hakem saniyede 30 kez çalışır
  const LEAD = 0.15;            // desenler 150ms ileriye planlanır, herkese zamanında ulaşsın
  const now = () => Date.now();
  const rastgele = n => Math.floor(Math.random() * n);
  const yeniToken = () => (root.crypto && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + now().toString(36));

  // Sekme arka plana geçince tarayıcı normal zamanlayıcıları saniyede 1 kereye düşürür.
  // Ayrı bir iş parçacığındaki (Worker) zamanlayıcı yavaşlamaz: hakem onunla çalışır.
  function zamanlayici(fn, ms) {
    try {
      const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms});`], { type: 'text/javascript' }));
      const w = new Worker(url);
      w.onmessage = fn;
      return { dur() { w.terminate(); URL.revokeObjectURL(url); } };
    } catch (e) {   // Worker açılamazsa normal zamanlayıcı
      const h = setInterval(fn, ms);
      return { dur() { clearInterval(h); } };
    }
  }

  // ---------- boss saldırıları ----------
  // Bu desenleri hakem boss'un o anki konumundan otomatik atar (OTO). Boss'u oynayan kişi sadece lazeri elle atar.
  // b: boss'un konumu, g: geminin konumu, ph: aşama (boss'un canı azaldıkça 0 → 2, saldırılar sertleşir)
  // sp: zorluk 1'deki hız; odanın 'zorluk' çarpanı spawn'da uygulanır
  const aim = (b, g) => Math.atan2(g.y - b.y, g.x - b.x);
  const FIRE = {
    ring: (t, b, g, ph) => [{ k: 'ring', a: Math.random() * 6.283, n: 18 + ph * 5, sp: 115, r: 7, c: '#ff4f6d' }],
    fan: (t, b, g, ph) => [{ k: 'fan', a: aim(b, g), n: 5 + ph * 2, spread: 0.6 + ph * 0.2, sp: 190, r: 5, c: '#ffd34f' }],
    // spiral: 1.5 sn boyunca sürekli akar (bkz. AKIS)
    spiral: (t, b, g, ph) => [
      { k: 'ring', a: t * 2.6, n: 3 + ph, sp: 160, r: 5, c: '#c58cff' },
      ...(ph ? [{ k: 'ring', a: -t * 2.6, n: 3, sp: 160, r: 5, c: '#7dff8a' }] : [])
    ],
    bomba: (t, b, g, ph) => [
      { k: 'ring', a: Math.random() * 6.283, n: 34 + ph * 6, sp: 55, acc: 75, r: 8, c: '#4fc3ff' },
      { k: 'fan', a: aim(b, g), n: 9, spread: 1.3, sp: 85, acc: 160, r: 6, c: '#ff6b9a' }
    ]
  };
  const AKIS = { spiral: { dur: 1.5, every: 0.09 } };      // sürekli akan saldırılar
  // Otomatik saldırılar: hepsi aynı aralıkla, araya eşit boşluk koyarak sırayla atılır
  const OTO = ['ring', 'fan', 'spiral', 'bomba'];
  // Odanın ayarları: ayarlar.js'teki varsayılanlar + oda sahibinin lobideki panelden değiştirdikleri (r.ayar)
  function varsayilanAyar() {
    return { bossCani: A.bossCani, ikiGemiBossCarpani: A.ikiGemiBossCarpani, bossHiz: O.BOSS_HIZ, zorluk: A.zorluk,
      otoAralik: A.otoAralik, mermiSayisi: A.mermiSayisi, mermiBoyu: A.mermiBoyu, lazerBekleme: O.SALDIRILAR[0].cd,
      can: A.can, ikiGemiCan: A.ikiGemiCan, dokunulmazlik: A.dokunulmazlik, gemiHiz: O.GEMI_HIZ, gemiYavas: O.GEMI_YAVAS, hasar: 1 };
  }
  const ayarOf = r => ({ ...varsayilanAyar(), ...r.ayar });
  const aralik = r => ayarOf(r).otoAralik * A.asamaAraliklari[r.phase];   // aşama ilerledikçe saldırılar sıklaşır
  function phaseOf(r) { const f = r.hp / r.maxHp; return f > 0.66 ? 0 : f > 0.33 ? 1 : 2; }

  // ---------- oda ----------
  // Bir hakem tek bir odayı yönetir (odayı kuran sekme = o odanın hakemi).
  function yeni(code, tema) {
    const r = { code, players: [], host: 0, status: 'lobby', fightStart: 0, hp: 0, maxHp: 0,
      tema: O.TEMALAR.some(q => q.id === tema) ? tema : 'klasik', ayar: {}, events: [], evSeq: 0, streams: [], auto: [],
      cd: {}, cdLen: {}, phase: 0, result: null, timer: null };

    const fightTime = () => (now() - r.fightStart) / 1000;
    const bossOf = () => r.players.find(p => p.role === 'boss');
    const shipsOf = () => r.players.filter(p => p.role === 'ship');

    function lobbyMsg() {
      return { t: 'lobby', room: r.code, host: r.host, status: r.status, result: r.result, tema: r.tema,
        ayar: ayarOf(r), ayarDegisen: Object.keys(r.ayar),
        players: r.players.map(p => ({ i: p.seat, name: p.name, c: p.color, r: p.role, on: !!p.ws })) };
    }
    function sendAll(msg) { for (const p of r.players) if (p.ws) p.ws.send(msg); }
    function goMsg(p) { return { t: 'go', fightStart: r.fightStart, maxHp: r.maxHp, lives: p.lives, inv: ayarOf(r).dokunulmazlik, x: p.x, y: p.y }; }

    function startFight() {
      r.status = 'fight';
      r.fightStart = now() + A.geriSayim * 1000;
      const ships = shipsOf(), iki = ships.length >= 2, ay = ayarOf(r);
      r.maxHp = r.hp = Math.round(ay.bossCani * (iki ? ay.ikiGemiBossCarpani : 1));
      const can = iki ? ay.ikiGemiCan : ay.can;
      r.events = []; r.streams = []; r.phase = 0; r.result = null;
      r.auto = OTO.map((k, i) => 1 + i * ay.otoAralik / OTO.length);   // her otomatik saldırının bir sonraki zamanı
      r.cd = {}; r.cdLen = {};
      for (const s of O.SALDIRILAR) { r.cd[s.k] = 0; r.cdLen[s.k] = s.k === 'lazer' ? ay.lazerBekleme : s.cd; }
      for (const p of r.players) {
        const boss = p.role === 'boss', k = ships.indexOf(p);
        Object.assign(p, { x: boss ? O.W / 2 : O.W / 2 + (k - (ships.length - 1) / 2) * 90, y: boss ? 120 : O.H - 80,
          lives: boss ? 0 : can, alive: true, invUntil: r.fightStart + 1500, focus: false, dmg: 0, offAt: 0 });
      }
      sendAll(lobbyMsg());
      for (const p of r.players) if (p.ws) p.ws.send(goMsg(p));
      if (r.timer) r.timer.dur();
      r.timer = zamanlayici(tick, TICK);
    }

    // winner: 'boss' | 'ship'
    function endFight(winner, why) {
      r.status = 'end';
      const b = bossOf();
      r.result = { winner, why: why || '', time: Math.max(0, fightTime()), hp: Math.max(0, Math.round(r.hp)), maxHp: r.maxHp,
        boss: b ? b.name : '?', bossI: b ? b.seat : -1, ships: shipsOf().map(s => ({ i: s.seat, name: s.name, lives: Math.max(0, s.lives), dmg: Math.round(s.dmg) })) };
      r.streams = [];
      if (r.timer) r.timer.dur();
      r.timer = null;
      sendAll({ t: 'end', ...r.result });
      sendAll(lobbyMsg());
    }

    // Desen olaylarını boss'un şu anki konumundan üret
    function spawn(et, fire) {
      const b = bossOf(), live = shipsOf().filter(s => s.alive);
      const g = live.length ? live[rastgele(live.length)] : { x: O.W / 2, y: O.H };   // nişanlı atışlar rastgele bir gemiye
      const ay = ayarOf(r);
      return fire(et, b, g, r.phase).map(e => {
        // ayarlardaki çarpanlar: mermi sayısı ve boyu (vurulma alanı da boyla birlikte büyür)
        e.sp = +(e.sp * ay.zorluk).toFixed(1);
        e.n = Math.max(1, Math.round(e.n * ay.mermiSayisi));
        e.r = +(e.r * ay.mermiBoyu).toFixed(1);
        // Kendi ivmesi olmayan mermiler boss'un yanında yavaş çıkıp kısa sürede hızlanır
        // (gemi boss'a çok yaklaşınca mermiler dibinde anında çarpmasın diye)
        if (!e.acc && A.hizlanmaSuresi > 0) {
          const v = e.sp;
          e.sp = +(v * A.baslangicHizi).toFixed(1);
          e.vm = +(v * A.sonHiz).toFixed(1);
          e.acc = +((e.vm - e.sp) / A.hizlanmaSuresi).toFixed(1);
        }
        const ev = Object.assign({ id: ++r.evSeq, t: et, x: Math.round(b.x), y: Math.round(b.y) }, e);
        r.events.push(ev);
        return ev;
      });
    }

    function tick() {
      if (r.status !== 'fight') return;
      const t = fightTime();
      if (t < -0.5) { snapshot(); return; }
      for (const p of r.players) {   // çok uzun süre bağlantısız kalan: boss'sa gemiler kazanır, gemiyse düşmüş sayılır
        if (p.ws || !p.offAt || now() - p.offAt <= A.kopmaSuresi * 1000) continue;
        if (p.role === 'boss') return endFight('ship', p.name + ' oyundan düştü');
        if (p.alive) { p.alive = false; sendAll({ t: 'dead', i: p.seat }); }
      }
      if (!shipsOf().some(s => s.alive)) return endFight('boss');
      if (r.hp <= 0) return endFight('ship');
      const ph = phaseOf(r);
      if (ph !== r.phase) { // aşama değişince ekrandaki mermileri temizle (gemiye nefes)
        r.phase = ph; r.events = []; r.streams = [];
        r.auto = r.auto.map(v => Math.max(v, t + 1.2));
        sendAll({ t: 'phase', ph, clear: t });
      }
      const fresh = [];
      OTO.forEach((k, i) => {
        while (r.auto[i] <= t + LEAD) {
          const et = r.auto[i];
          if (AKIS[k]) r.streams.push({ k, next: et, until: et + AKIS[k].dur, every: AKIS[k].every });
          else fresh.push(...spawn(et, FIRE[k]));
          r.auto[i] = Math.max(et + aralik(r), t - 0.2);
        }
      });
      for (const s of r.streams) {
        while (s.next <= t + LEAD && s.next < s.until) { fresh.push(...spawn(s.next, FIRE[s.k])); s.next += s.every; }
      }
      r.streams = r.streams.filter(s => s.next < s.until);
      r.events = r.events.filter(ev => ev.t + O.eventLife(ev) > t);
      if (fresh.length) sendAll({ t: 'e', evs: fresh });
      snapshot();
    }

    function snapshot() {
      const n = now(), t = fightTime();
      sendAll({ t: 's', hp: Math.max(0, Math.round(r.hp)), ph: r.phase,
        cd: O.SALDIRILAR.map(s => [Math.max(0, +((r.cd[s.k] || 0) - t).toFixed(2)), +(r.cdLen[s.k] || s.cd).toFixed(2)]),
        ps: r.players.map(p => ({ i: p.seat, x: Math.round(p.x), y: Math.round(p.y), f: p.focus ? 1 : 0, l: p.lives, a: p.alive ? 1 : 0, v: n < p.invUntil ? 1 : 0 })) });
    }

    // ---------- oyuncudan gelenler ----------
    function onMsg(p, m) {
      if (!m || typeof m !== 'object') return;
      const fighting = r.status === 'fight';
      switch (m.t) {
        case 'ping': p.ws.send({ t: 'pong', c: m.c, s: now() }); break;
        case 'p': // konum
          if (!fighting || !p.alive) break;
          p.x = Math.max(0, Math.min(O.W, +m.x || 0));
          p.y = Math.max(0, Math.min(p.role === 'boss' ? O.BOSS_Y_MAX : O.H, +m.y || 0));
          p.focus = !!m.fo;
          break;
        case 'd': { // gemiden boss'a verilen hasar
          if (!fighting || p.role !== 'ship' || !p.alive || fightTime() < 0) break;
          const v = Math.max(0, Math.min(15, +m.v || 0)) * ayarOf(r).hasar;
          r.hp -= v; p.dmg += v;
          break;
        }
        case 'hit': {
          if (!fighting || p.role !== 'ship' || !p.alive || now() < p.invUntil) break;
          p.lives--; p.invUntil = now() + ayarOf(r).dokunulmazlik * 1000;
          if (p.lives <= 0) { p.alive = false; sendAll({ t: 'dead', i: p.seat }); }
          break;
        }
        case 'atk': { // boss elle saldırdı (şimdilik sadece lazer)
          const s = O.SALDIRILAR.find(q => q.k === m.k);
          if (!fighting || p.role !== 'boss' || !s) break;
          const t = fightTime();
          if (t < 0 || t < r.cd[s.k]) break;
          r.cd[s.k] = t + (r.cdLen[s.k] != null ? r.cdLen[s.k] : s.cd);
          // Lazer boss'un şu anki yerine sabitlenir; uyarıdan sonra ateşlenir. Vurulmayı gemi kendisi hesaplar.
          sendAll({ t: 'lazer', x: Math.round(p.x), y: Math.round(p.y), at: t + LEAD + s.hazirlik });
          break;
        }
        case 'tema': // oda sahibi görsel temayı seçti, herkeste değişir
          if (p.seat !== r.host || !O.TEMALAR.some(q => q.id === m.id)) break;
          r.tema = m.id;
          sendAll(lobbyMsg());
          break;
        case 'ayar': { // oda sahibi lobideki panelden boss / gemi ayarını değiştirdi (sınırlar ortak.js AYARLAR'da)
          if (p.seat !== r.host || fighting) break;
          if (m.sifirla) r.ayar = {};
          else {
            const a = O.AYARLAR.find(q => q.k === m.k), v = +m.v;
            if (!a || !isFinite(v)) break;
            r.ayar[a.k] = +Math.min(a.max, Math.max(a.min, Math.round(v / a.adim) * a.adim)).toFixed(3);
          }
          sendAll(lobbyMsg());
          break;
        }
        case 'bossYap': { // oda sahibi kimin boss olacağını seçer, diğerleri gemi olur
          const q = r.players.find(x => x.seat === m.i);
          if (p.seat !== r.host || fighting || !q) break;
          for (const x of r.players) x.role = x === q ? 'boss' : 'ship';
          sendAll(lobbyMsg());
          break;
        }
        case 'start':
          if (p.seat !== r.host || fighting) break;
          if (r.players.length < 2) break;
          startFight();
          break;
      }
    }

    // ---------- odaya girme / çıkma ----------
    // Biri bağlanınca çağrılır. token, daha önce bu odada olan birinin (sayfayı yenileyen, bağlantısı kopan) kimliği.
    // Dönen { p } ile o kişinin mesajları mesaj(p, ws, m) ile hakeme verilir. Hata varsa { error }.
    function katil(name, token, ws) {
      let p = token ? r.players.find(q => q.token === token) : null;
      if (!p) {
        const nm = String(name || '').trim().slice(0, 16);
        if (!nm) return { error: 'İsim yaz.' };
        if (r.status === 'fight') return { error: 'Bu odada oyun sürüyor, bitince katılabilirsin.' };
        if (r.players.length >= 1 + O.MAX_GEMI) return { error: `Oda dolu (en fazla ${1 + O.MAX_GEMI} kişi: 1 boss, ${O.MAX_GEMI} gemi).` };
        const used = r.players.map(q => q.color);
        const color = O.RENKLER.find(c => !used.includes(c)) || O.RENKLER[0];
        // Odayı kuran boss olur, katılanlar gemi. Odayı kuran lobide başka birini boss yapabilir.
        const role = bossOf() ? 'ship' : 'boss';
        p = { name: nm, color, role, token: yeniToken(), seat: r.players.length, ws: null, x: 0, y: 0, alive: false, lives: 0, dmg: 0, invUntil: 0, offAt: 0 };
        r.players.push(p);
      }
      p.ws = ws; p.offAt = 0;   // eski bağlantısı varsa artık o dinlenmez (bkz. mesaj, koptu)
      ws.send({ t: 'hello', you: p.seat, token: p.token });
      sendAll(lobbyMsg());
      if (r.status === 'fight') { // yeniden bağlanan: sürmekte olan dövüşe katıl
        ws.send(goMsg(p));
        ws.send({ t: 'e', evs: r.events });
      }
      return { p };
    }
    // Sadece kişinin güncel bağlantısından gelen mesajlar sayılır
    function mesaj(p, ws, m) { if (p.ws === ws) onMsg(p, m); }
    function koptu(p, ws) {
      if (p.ws !== ws) return;
      p.ws = null; p.offAt = now();
      sendAll(lobbyMsg());
    }

    return { r, katil, mesaj, koptu };
  }

  root.Hakem = { yeni };
})(this);
