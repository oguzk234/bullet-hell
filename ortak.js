// Sunucu ve tarayıcının ortak kullandığı oyun kodu.
// Mermiler "desen olayı" olarak gönderilir; herkes aynı formülle aynı mermileri hesaplar.
(function (root) {
  const W = 480, H = 640;          // oyun alanı (sanal piksel)
  const BOSS_R = 34;               // boss'un vurulma yarıçapı
  const PLAYER_R = 4;              // geminin vurulma noktası (küçük!)
  const MERMI_HITBOX = 0.6;        // boss mermisinin vurulma alanı, görünen boyunun bu katı (küçükse kenarından sıyırmak vurmaz)
  const BOSS_Y_MAX = 280;          // boss ekranın üst kısmında kalır
  const BOSS_HIZ = 158, GEMI_HIZ = 286, GEMI_YAVAS = 121;
  const GEMI_MERMI_HIZ = 2460;     // geminin mermileri (piksel/sn)
  const RENKLER = ['#ff6b9a', '#4fc3ff', '#7dff8a', '#ffd34f'];
  const MAX_GEMI = 3;              // bir odada en fazla kaç gemi (boss hep 1)
  // Görsel temalar (çizimleri temalar.js'te). Oda sahibi seçer, odadaki herkes aynısını görür.
  const TEMALAR = [
    { id: 'klasik', ad: 'Klasik' },
    { id: 'kozmik', ad: 'Kozmik Korku' },
    { id: 'cyberpunk', ad: 'Cyberpunk' },
    { id: 'synthwave', ad: 'Synthwave' },
    { id: 'retro', ad: 'Retro' },
    { id: 'zaman', ad: 'Zaman Yolculuğu' }
  ];

  // Boss'un ELLE yaptığı saldırılar (diğerleri sunucuda otomatik atılır, bkz. server.js OTO).
  // cd: bekleme (sn). Lazer: basınca 'hazirlik' sn uyarı çizgisi, sonra 'sure' sn boyunca
  // boss'un altına doğru 'genislik' piksel genişliğinde ışın. Konumu basıldığı an sabitlenir.
  const SALDIRILAR = [
    { k: 'lazer', ad: 'LAZER', tus: 'Boşluk', tus2: 'J', cd: 0, hazirlik: 0.7, sure: 0.9, genislik: 64 }
  ];

  // Oda sahibinin lobideki "Boss ve gemi ayarları" panelinden değiştirebildikleri.
  // Varsayılan değerleri sunucu ayarlar.js'ten (ve bu dosyadan) alır; panelde değiştirilen sadece o odada geçerlidir.
  const AYARLAR = [
    { k: 'bossCani', grup: 'boss', ad: 'Boss canı', min: 50, max: 5000, adim: 10 },
    { k: 'ikiGemiBossCarpani', grup: 'boss', ad: 'Can çarpanı (2-3 gemi)', min: 0.5, max: 4, adim: 0.1, bir: 'x' },
    { k: 'bossHiz', grup: 'boss', ad: 'Hareket hızı', min: 60, max: 450, adim: 2 },
    { k: 'zorluk', grup: 'boss', ad: 'Mermi hızı', min: 0.3, max: 2.5, adim: 0.05, bir: 'x' },
    { k: 'otoAralik', grup: 'boss', ad: 'Saldırı aralığı', min: 0.5, max: 10, adim: 0.1, bir: ' sn' },
    { k: 'mermiSayisi', grup: 'boss', ad: 'Mermi sayısı', min: 0.2, max: 3, adim: 0.05, bir: 'x' },
    { k: 'mermiBoyu', grup: 'boss', ad: 'Mermi boyu', min: 0.5, max: 3, adim: 0.05, bir: 'x' },
    { k: 'lazerBekleme', grup: 'boss', ad: 'Lazer bekleme', min: 0, max: 10, adim: 0.1, bir: ' sn' },
    { k: 'can', grup: 'gemi', ad: 'Can (tek gemi)', min: 1, max: 20, adim: 1 },
    { k: 'ikiGemiCan', grup: 'gemi', ad: 'Can (2-3 gemi)', min: 1, max: 20, adim: 1 },
    { k: 'dokunulmazlik', grup: 'gemi', ad: 'Vurulunca dokunulmazlık', min: 0, max: 6, adim: 0.1, bir: ' sn' },
    { k: 'gemiHiz', grup: 'gemi', ad: 'Hareket hızı', min: 100, max: 600, adim: 2 },
    { k: 'gemiYavas', grup: 'gemi', ad: 'Yavaş (Shift) hızı', min: 40, max: 400, adim: 2 },
    { k: 'hasar', grup: 'gemi', ad: 'Hasar çarpanı', min: 0.2, max: 5, adim: 0.1, bir: 'x' }
  ];

  // Bir desen olayının mermi yönleri.
  // ev: { id, t, k: 'ring'|'fan', x, y, a, n, sp, acc, vm, r, c, spread }
  function bulletsOf(ev) {
    const out = [];
    for (let i = 0; i < ev.n; i++) {
      let a;
      if (ev.k === 'ring') a = ev.a + i * 2 * Math.PI / ev.n;
      else a = ev.a + (ev.n === 1 ? 0 : (i / (ev.n - 1) - 0.5) * ev.spread);
      out.push({ cos: Math.cos(a), sin: Math.sin(a) });
    }
    return out;
  }

  // Mermi dt saniyede ne kadar yol aldı: sp hızla başlar, acc ivmeyle hızlanır.
  // vm varsa hız vm'ye ulaşınca orada sabitlenir.
  function distAt(ev, dt) {
    const acc = ev.acc || 0;
    const tc = ev.vm && acc > 0 ? (ev.vm - ev.sp) / acc : Infinity;   // en yüksek hıza ulaştığı an
    if (dt <= tc) return ev.sp * dt + 0.5 * acc * dt * dt;
    return ev.sp * tc + 0.5 * acc * tc * tc + ev.vm * (dt - tc);
  }

  // Merminin "now" anındaki konumu (düz çizgide)
  function bulletPos(ev, b, now) {
    const dt = now - ev.t;
    if (dt < 0) return null;
    const d = distAt(ev, dt);
    return { x: ev.x + b.cos * d, y: ev.y + b.sin * d };
  }

  // Olayın bütün mermileri ekrandan kaç saniyede kesin çıkar
  function eventLife(ev) {
    const D = 900, acc = ev.acc || 0;
    if (!acc) return D / ev.sp;
    const tc = ev.vm ? (ev.vm - ev.sp) / acc : Infinity;
    if (ev.vm && distAt(ev, tc) < D) return tc + (D - distAt(ev, tc)) / ev.vm;
    return (-ev.sp + Math.sqrt(ev.sp * ev.sp + 2 * acc * D)) / acc;
  }

  const api = { W, H, BOSS_R, PLAYER_R, MERMI_HITBOX, BOSS_Y_MAX, BOSS_HIZ, GEMI_HIZ, GEMI_YAVAS, GEMI_MERMI_HIZ, RENKLER, MAX_GEMI, TEMALAR, SALDIRILAR, AYARLAR, bulletsOf, bulletPos, eventLife };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ortak = api;
})(this);
