// Online Bullet Hell sunucusu. Ek paket gerektirmez: `node server.js`
// Gerçek zamanlı bağlantı için WebSocket'i kendimiz yazıyoruz (Node'un hazır modülleriyle).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// Ayarlar canlı: ayarlar.js ya da ortak.js kaydedilince sunucuyu kapatmadan yeniden okunur (bkz. ayarIzle)
let O = require('./ortak.js');
let A = require('./ayarlar.js');

const TICK = 1000 / 30;       // sunucu 30 kez/sn çalışır
const LEAD = 0.15;            // desenler 150ms ileriye planlanır, herkese zamanında ulaşsın
const rooms = {};

// ---------- yardımcılar ----------
function randCode() {
  const L = 'ABCDEFGHJKLMNPRSTUVYZ';
  let c;
  do { c = ''; for (let i = 0; i < 4; i++) c += L[crypto.randomInt(L.length)]; } while (rooms[c]);
  return c;
}
class GameError extends Error {}
function fail(m) { throw new GameError(m); }
const now = () => Date.now();

// ---------- WebSocket (RFC 6455, en sade hali) ----------
function wsAccept(req, socket, onText, onClose) {
  const key = req.headers['sec-websocket-key'];
  if (!key) return socket.destroy();
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  socket.setNoDelay(true);
  let buf = Buffer.alloc(0), closed = false;
  const ws = {
    send(obj) { if (!closed) socket.write(frame(Buffer.from(JSON.stringify(obj)), 1)); },
    ping() { if (!closed) socket.write(frame(Buffer.alloc(0), 9)); },
    close() { if (!closed) { closed = true; socket.end(frame(Buffer.alloc(0), 8)); } }
  };
  const done = () => { if (closed && ws._gone) return; closed = true; ws._gone = true; onClose(ws); };
  socket.on('data', d => {
    buf = Buffer.concat([buf, d]);
    if (buf.length > 1 << 20) return socket.destroy();
    for (;;) {
      if (buf.length < 2) break;
      const op = buf[0] & 15, masked = buf[1] & 128;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const mOff = off; if (masked) off += 4;
      if (buf.length < off + len) break;
      let payload = Buffer.from(buf.subarray(off, off + len));
      if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= buf[mOff + (i & 3)];
      buf = buf.subarray(off + len);
      if (op === 8) { ws.close(); done(); return; }
      if (op === 9) { socket.write(frame(payload, 10)); continue; }
      if (op === 1) { try { onText(ws, JSON.parse(payload.toString())); } catch (e) { if (!(e instanceof SyntaxError)) console.error(e); } }
    }
  });
  socket.on('close', done);
  socket.on('error', done);
  return ws;
}
function frame(p, op) {
  let h;
  if (p.length < 126) h = Buffer.from([0x80 | op, p.length]);
  else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x80 | op; h[1] = 126; h.writeUInt16BE(p.length, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2); }
  return Buffer.concat([h, p]);
}

// ---------- boss saldırıları ----------
// Bu desenleri sunucu boss'un o anki konumundan otomatik atar (OTO). Boss'u oynayan kişi sadece lazeri elle atar.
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
const aralik = r => ayarOf(r).otoAralik * A.asamaAraliklari[r.phase];   // aşama ilerledikçe saldırılar sıklaşır
// Odanın ayarları: ayarlar.js'teki varsayılanlar + oda sahibinin lobideki panelden değiştirdikleri (r.ayar)
function varsayilanAyar() {
  return { bossCani: A.bossCani, ikiGemiBossCarpani: A.ikiGemiBossCarpani, bossHiz: O.BOSS_HIZ, zorluk: A.zorluk,
    otoAralik: A.otoAralik, mermiSayisi: A.mermiSayisi, mermiBoyu: A.mermiBoyu, lazerBekleme: O.SALDIRILAR[0].cd,
    can: A.can, ikiGemiCan: A.ikiGemiCan, dokunulmazlik: A.dokunulmazlik, gemiHiz: O.GEMI_HIZ, gemiYavas: O.GEMI_YAVAS, hasar: 1 };
}
const ayarOf = r => ({ ...varsayilanAyar(), ...r.ayar });
function phaseOf(r) { const f = r.hp / r.maxHp; return f > 0.66 ? 0 : f > 0.33 ? 1 : 2; }

// ---------- oda ----------
function newRoom() {
  const r = { code: randCode(), players: [], host: 0, status: 'lobby', fightStart: 0, hp: 0, maxHp: 0,
    tema: 'klasik', ayar: {}, events: [], evSeq: 0, streams: [], auto: [], cd: {}, cdLen: {}, phase: 0, result: null, timer: null };
  rooms[r.code] = r;
  return r;
}
const fightTime = r => (now() - r.fightStart) / 1000;
const bossOf = r => r.players.find(p => p.role === 'boss');
const shipsOf = r => r.players.filter(p => p.role === 'ship');

function lobbyMsg(r) {
  return { t: 'lobby', room: r.code, host: r.host, status: r.status, result: r.result, tema: r.tema,
    ayar: ayarOf(r), ayarDegisen: Object.keys(r.ayar),
    players: r.players.map(p => ({ i: p.seat, name: p.name, c: p.color, r: p.role, on: !!p.ws })) };
}
function sendAll(r, msg) { for (const p of r.players) if (p.ws) p.ws.send(msg); }

function startFight(r) {
  r.status = 'fight';
  r.fightStart = now() + A.geriSayim * 1000;
  const ships = shipsOf(r), iki = ships.length >= 2, ay = ayarOf(r);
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
  sendAll(r, lobbyMsg(r));
  for (const p of r.players) if (p.ws) p.ws.send({ t: 'go', fightStart: r.fightStart, maxHp: r.maxHp, lives: can, inv: ay.dokunulmazlik, x: p.x, y: p.y });
  clearInterval(r.timer);
  r.timer = setInterval(() => tick(r), TICK);
}

// winner: 'boss' | 'ship'
function endFight(r, winner, why) {
  r.status = 'end';
  const b = bossOf(r);
  r.result = { winner, why: why || '', time: Math.max(0, fightTime(r)), hp: Math.max(0, Math.round(r.hp)), maxHp: r.maxHp,
    boss: b ? b.name : '?', bossI: b ? b.seat : -1, ships: shipsOf(r).map(s => ({ i: s.seat, name: s.name, lives: Math.max(0, s.lives), dmg: Math.round(s.dmg) })) };
  r.streams = [];
  clearInterval(r.timer); r.timer = null;
  sendAll(r, { t: 'end', ...r.result });
  sendAll(r, lobbyMsg(r));
}

// Desen olaylarını boss'un şu anki konumundan üret
function spawn(r, et, fire) {
  const b = bossOf(r), live = shipsOf(r).filter(s => s.alive);
  const g = live.length ? live[crypto.randomInt(live.length)] : { x: O.W / 2, y: O.H };   // nişanlı atışlar rastgele bir gemiye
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

function tick(r) {
  const t = fightTime(r);
  if (t < -0.5) { snapshot(r); return; }
  for (const p of r.players) {   // çok uzun süre bağlantısız kalan: boss'sa gemiler kazanır, gemiyse düşmüş sayılır
    if (p.ws || !p.offAt || now() - p.offAt <= A.kopmaSuresi * 1000) continue;
    if (p.role === 'boss') return endFight(r, 'ship', p.name + ' oyundan düştü');
    if (p.alive) { p.alive = false; sendAll(r, { t: 'dead', i: p.seat }); }
  }
  if (!shipsOf(r).some(s => s.alive)) return endFight(r, 'boss');
  if (r.hp <= 0) return endFight(r, 'ship');
  const ph = phaseOf(r);
  if (ph !== r.phase) { // aşama değişince ekrandaki mermileri temizle (gemiye nefes)
    r.phase = ph; r.events = []; r.streams = [];
    r.auto = r.auto.map(v => Math.max(v, t + 1.2));
    sendAll(r, { t: 'phase', ph, clear: t });
  }
  const fresh = [];
  OTO.forEach((k, i) => {
    while (r.auto[i] <= t + LEAD) {
      const et = r.auto[i];
      if (AKIS[k]) r.streams.push({ k, next: et, until: et + AKIS[k].dur, every: AKIS[k].every });
      else fresh.push(...spawn(r, et, FIRE[k]));
      r.auto[i] = Math.max(et + aralik(r), t - 0.2);
    }
  });
  for (const s of r.streams) {
    while (s.next <= t + LEAD && s.next < s.until) { fresh.push(...spawn(r, s.next, FIRE[s.k])); s.next += s.every; }
  }
  r.streams = r.streams.filter(s => s.next < s.until);
  r.events = r.events.filter(ev => ev.t + O.eventLife(ev) > t);
  if (fresh.length) sendAll(r, { t: 'e', evs: fresh });
  snapshot(r);
}

function snapshot(r) {
  const n = now(), t = fightTime(r);
  sendAll(r, { t: 's', hp: Math.max(0, Math.round(r.hp)), ph: r.phase,
    cd: O.SALDIRILAR.map(s => [Math.max(0, +((r.cd[s.k] || 0) - t).toFixed(2)), +(r.cdLen[s.k] || s.cd).toFixed(2)]),
    ps: r.players.map(p => ({ i: p.seat, x: Math.round(p.x), y: Math.round(p.y), f: p.focus ? 1 : 0, l: p.lives, a: p.alive ? 1 : 0, v: n < p.invUntil ? 1 : 0 })) });
}

// ---------- oyuncudan gelenler ----------
function onMsg(r, p, m) {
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
      if (!fighting || p.role !== 'ship' || !p.alive || fightTime(r) < 0) break;
      const v = Math.max(0, Math.min(15, +m.v || 0)) * ayarOf(r).hasar;
      r.hp -= v; p.dmg += v;
      break;
    }
    case 'hit': {
      if (!fighting || p.role !== 'ship' || !p.alive || now() < p.invUntil) break;
      p.lives--; p.invUntil = now() + ayarOf(r).dokunulmazlik * 1000;
      if (p.lives <= 0) { p.alive = false; sendAll(r, { t: 'dead', i: p.seat }); }
      break;
    }
    case 'atk': { // boss elle saldırdı (şimdilik sadece lazer)
      const s = O.SALDIRILAR.find(q => q.k === m.k);
      if (!fighting || p.role !== 'boss' || !s) break;
      const t = fightTime(r);
      if (t < 0 || t < r.cd[s.k]) break;
      r.cd[s.k] = t + (r.cdLen[s.k] != null ? r.cdLen[s.k] : s.cd);
      // Lazer boss'un şu anki yerine sabitlenir; uyarıdan sonra ateşlenir. Vurulmayı gemi kendisi hesaplar.
      sendAll(r, { t: 'lazer', x: Math.round(p.x), y: Math.round(p.y), at: t + LEAD + s.hazirlik });
      break;
    }
    case 'tema': // oda sahibi görsel temayı seçti, herkeste değişir
      if (p.seat !== r.host || !O.TEMALAR.some(q => q.id === m.id)) break;
      r.tema = m.id;
      sendAll(r, lobbyMsg(r));
      break;
    case 'ayar': { // oda sahibi lobideki panelden boss / gemi ayarını değiştirdi (sınırlar ortak.js AYARLAR'da)
      if (p.seat !== r.host || fighting) break;
      if (m.sifirla) r.ayar = {};
      else {
        const a = O.AYARLAR.find(q => q.k === m.k), v = +m.v;
        if (!a || !isFinite(v)) break;
        r.ayar[a.k] = +Math.min(a.max, Math.max(a.min, Math.round(v / a.adim) * a.adim)).toFixed(3);
      }
      sendAll(r, lobbyMsg(r));
      break;
    }
    case 'bossYap': { // oda sahibi kimin boss olacağını seçer, diğerleri gemi olur
      const q = r.players.find(x => x.seat === m.i);
      if (p.seat !== r.host || fighting || !q) break;
      for (const x of r.players) x.role = x === q ? 'boss' : 'ship';
      sendAll(r, lobbyMsg(r));
      break;
    }
    case 'start':
      if (p.seat !== r.host || fighting) break;
      if (r.players.length < 2) break;
      startFight(r);
      break;
  }
}

// ---------- HTTP ----------
const FILES = { '/': 'index.html', '/index.html': 'index.html', '/ortak.js': 'ortak.js', '/temalar.js': 'temalar.js' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function readBody(req) {
  return new Promise((res, rej) => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 1e4) { rej(new Error('büyük')); req.destroy(); } });
    req.on('end', () => { try { res(d ? JSON.parse(d) : {}); } catch (e) { rej(e); } });
  });
}
function handleApi(a) {
  const nm = String(a.name || '').trim().slice(0, 16);
  if (!nm) fail('İsim yaz.');
  let r;
  if (a.type === 'create') {
    r = newRoom();
    if (O.TEMALAR.some(q => q.id === a.tema)) r.tema = a.tema;   // oda sahibinin son seçtiği tema
  }
  else if (a.type === 'join') {
    r = rooms[String(a.room || '').toUpperCase()];
    if (!r) fail('Oda bulunamadı.');
    if (r.status === 'fight') fail('Bu odada oyun sürüyor, bitince katılabilirsin.');
    if (r.players.length >= 1 + O.MAX_GEMI) fail(`Oda dolu (en fazla ${1 + O.MAX_GEMI} kişi: 1 boss, ${O.MAX_GEMI} gemi).`);
  } else fail('Bilinmeyen istek.');
  const used = r.players.map(p => p.color);
  const color = O.RENKLER.find(c => !used.includes(c)) || O.RENKLER[0];
  // Odayı kuran boss olur, katılanlar gemi. Odayı kuran lobide başka birini boss yapabilir.
  const role = bossOf(r) ? 'ship' : 'boss';
  const p = { name: nm, color, role, token: crypto.randomUUID(), seat: r.players.length, ws: null, x: 0, y: 0, alive: false, lives: 0, dmg: 0, invUntil: 0, offAt: 0 };
  r.players.push(p);
  sendAll(r, lobbyMsg(r));
  return { room: r.code, token: p.token };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/api') {
    let out;
    try { out = { ok: true, ...handleApi(await readBody(req)) }; }
    catch (e) { out = { ok: false, error: e instanceof GameError ? e.message : 'Sunucu hatası' }; if (!(e instanceof GameError)) console.error(e); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(out));
  }
  if (url.pathname === '/odalar') { // ana ekrandaki oda listesi: içinde en az bir bağlı kişi olan odalar
    const list = Object.values(rooms).filter(r => r.players.some(p => p.ws)).map(r => ({
      code: r.code, host: (r.players[r.host] || r.players[0] || {}).name || '?', tema: r.tema,
      n: r.players.length, max: 1 + O.MAX_GEMI, status: r.status
    }));
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(list));
  }
  if (url.pathname === '/check') { // eski oturum hâlâ geçerli mi
    const r = rooms[String(url.searchParams.get('room') || '').toUpperCase()];
    const ok = !!(r && r.players.some(p => p.token === url.searchParams.get('token')));
    res.writeHead(ok ? 200 : 404); return res.end();
  }
  const f = FILES[url.pathname];
  if (f) {
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': 'no-cache' });
    return fs.createReadStream(path.join(__dirname, f)).pipe(res);
  }
  res.writeHead(404); res.end('Yok');
});

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url, 'http://x');
  const r = rooms[String(url.searchParams.get('room') || '').toUpperCase()];
  const p = r && r.players.find(q => q.token === url.searchParams.get('token'));
  if (url.pathname !== '/ws' || !p) return socket.destroy();
  if (p.ws) p.ws.close();
  const ws = wsAccept(req, socket, (w, m) => { if (p.ws === w) onMsg(r, p, m); }, w => {
    if (p.ws === w) { p.ws = null; p.offAt = now(); sendAll(r, lobbyMsg(r)); }
  });
  p.ws = ws; p.offAt = 0;
  ws.send({ t: 'hello', you: p.seat });
  sendAll(r, lobbyMsg(r));
  if (r.status === 'fight') { // yeniden bağlanan: sürmekte olan dövüşe katıl
    ws.send({ t: 'go', fightStart: r.fightStart, maxHp: r.maxHp, lives: p.lives, inv: ayarOf(r).dokunulmazlik, x: p.x, y: p.y });
    ws.send({ t: 'e', evs: r.events });
  }
});

// ---------- ayarları canlı yenile ----------
// Dosya kaydedilince yeniden okunur. Yazım hatası varsa eski ayarlarla devam edilir.
// Hemen etki edenler: hızlar, mermiler, saldırı aralıkları, lazer. Can, dokunulmazlık, boss canı: sonraki maçta.
// port ve kopmaSuresi dışında her şey yeniden başlatmadan değişir (port için sunucuyu yeniden aç).
function ayarIzle(file) {
  const full = require.resolve('./' + file);
  let last = fs.statSync(full).mtimeMs;
  fs.watchFile(full, { interval: 400 }, st => {
    if (st.mtimeMs === last) return;
    last = st.mtimeMs;
    try {
      delete require.cache[full];
      const m = require(full);
      if (file === 'ayarlar.js') A = m; else O = m;
      console.log(`  ${file} değişti, yeni ayarlar kullanılıyor.`);
      // Tarayıcılar da ortak.js'i kullanıyor: yenisini almalarını söyle
      if (file === 'ortak.js') for (const r of Object.values(rooms)) sendAll(r, { t: 'ortak' });
    } catch (e) {
      console.log(`  ${file} okunamadı, eski ayarlarla devam ediliyor. Hata: ${e.message}`);
    }
  });
}

// Bağlantılar boşta kapanmasın diye ara sıra ping
setInterval(() => { for (const r of Object.values(rooms)) for (const p of r.players) if (p.ws) p.ws.ping(); }, 20000).unref();

// Kimsenin bağlı olmadığı odalar 3 dakika sonra silinir (listeyi ve belleği eski odalar doldurmasın)
const BOS_ODA_MS = 3 * 60 * 1000;
setInterval(() => {
  for (const r of Object.values(rooms)) {
    if (r.players.some(p => p.ws)) { r.bosSince = 0; continue; }
    if (!r.bosSince) r.bosSince = now();
    else if (now() - r.bosSince > BOS_ODA_MS) { clearInterval(r.timer); delete rooms[r.code]; }
  }
}, 15000).unref();

if (require.main === module) {
  const port = process.env.PORT || A.port;
  server.on('error', e => {
    if (e.code === 'EADDRINUSE') console.log(`\n  Oyun zaten açık (port ${port} kullanımda). Bu pencereyi kapatabilirsin.\n`);
    else console.error(e);
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(`\n  Bullet Hell sunucusu AÇIK (http://localhost:${port})\n  Bu pencere açık kaldığı sürece oyun çalışır.\n`);
    if (process.argv.includes('--tunel')) startTunnel(port);
    ayarIzle('ayarlar.js'); ayarIzle('ortak.js');
  });
}

// Yeni tünel adresi internette hemen bulunamaz. Erken açılırsa bilgisayar "böyle bir adres yok" cevabını
// birkaç dakika hatırlar ve link hazır olsa bile açılmaz. Bu yüzden linki ancak gerçekten açılınca yazarız.
// Kontrolü Windows'un DNS'i yerine doğrudan 1.1.1.1 / 8.8.8.8'e sorarak yaparız ki o "yok" cevabı bilgisayarda kalmasın.
function linkHazirBekle(url, hazir) {
  const dns = require('dns'), https = require('https');
  const host = new URL(url).hostname;
  const res = new dns.Resolver(); res.setServers(['1.1.1.1', '8.8.8.8']);
  const basla = now();
  const dene = () => {
    if (now() - basla > 120000) { console.log('  Link 2 dakikadır açılmadı; yine de deneyebilirsin. Olmazsa pencereyi kapatıp baslat.bat\'ı yeniden aç.\n'); return hazir(); }
    res.resolve4(host, (err, ips) => {
      if (err || !ips || !ips.length) return setTimeout(dene, 2000);
      const req = https.get({ host: ips[0], servername: host, headers: { Host: host }, path: '/', timeout: 8000 }, r => {
        r.resume();
        if (r.statusCode === 200) hazir(); else setTimeout(dene, 2000);
      });
      req.on('timeout', () => req.destroy());
      req.on('error', () => setTimeout(dene, 2000));
    });
  };
  dene();
}

// İnternet linki için cloudflared'ı bu pencerenin içinde başlatır ve linki ayıklayıp yazar.
function startTunnel(port) {
  const { spawn } = require('child_process');
  const exe = [A.cloudflared, 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe']
    .find(f => f && fs.existsSync(f)) || 'cloudflared';
  console.log('  İnternet linki hazırlanıyor (10-20 saniye sürebilir)...\n');
  const cf = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://localhost:' + port], { windowsHide: true });
  let found = false, log = '';
  const read = d => {
    log = (log + d).slice(-4000);
    const m = !found && log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m) {
      found = true;
      console.log('  Link oluştu, internette açılması bekleniyor (yarım dakika kadar sürebilir)...\n');
      linkHazirBekle(m[0], () => {
        console.log('  ==================================================');
        console.log('  OYUNUN LİNKİ (hazır, arkadaşına bunu at):');
        console.log('\n     ' + m[0] + '\n');
        console.log('  ==================================================\n');
      });
    }
  };
  cf.stdout.on('data', read);
  cf.stderr.on('data', read);
  cf.on('error', () => console.log('  cloudflared bulunamadı, internet linki açılamadı. Oyun sadece bu bilgisayarda çalışıyor.\n'));
  cf.on('exit', code => {
    if (process.exitCode === undefined) console.log(`  Tünel kapandı (kod ${code}). Link artık çalışmıyor; pencereyi kapatıp baslat.bat'ı yeniden aç.\n` + (found ? '' : log.slice(-800)));
  });
  const kill = () => { try { cf.kill(); } catch (e) {} };
  process.on('exit', kill);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) process.on(sig, () => { kill(); process.exit(0); });
}
module.exports = { server, rooms };
