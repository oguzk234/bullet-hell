// ====== OYUN AYARLARI ======
// Kaydedince oyun açıkken bile hemen geçerli olur, sunucuyu kapatmaya gerek yok.
// Hız, mermi ve saldırı ayarları anında; can, dokunulmazlık ve boss canı sonraki maçta değişir.
// Sadece 'port' ve 'cloudflared' için sunucuyu kapatıp yeniden açmak gerekir.
// Buradaki değerler varsayılandır: oda sahibi lobideki "Boss ve gemi ayarları" panelinden kendi odası için değiştirebilir.

module.exports = {
  port: 3001,              // Okey 3000'de, ikisi aynı anda açık olabilsin diye
  cloudflared: 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe',   // internet linki için

  can: 5,                  // Geminin canı
  dokunulmazlik: 2,        // Gemi vurulunca kaç saniye dokunulmaz

  bossCani: 504,           // Boss'un canı (tek gemiye karşı)
  ikiGemiBossCarpani: 1,   // 2 ya da 3 gemi varsa boss'un canı bu katı olur
  ikiGemiCan: 5,           // 2 ya da 3 gemi varsa her geminin kendi canı (tek gemide 'can' geçerli)
  zorluk: 0.87,            // Boss mermilerinin hız çarpanı (1.2 = %20 daha hızlı)
  otoAralik: 3.56,         // Boss'un otomatik saldırılarından her biri kaç saniyede bir atılır
  asamaAraliklari: [1, 0.9, 0.8],   // 1., 2., 3. aşamada otoAralik'ın kaç katı (küçük = daha sık saldırı)
  mermiSayisi: 0.8,        // Boss desenlerindeki mermi sayısı çarpanı (0.8 = %20 daha az)
  mermiBoyu: 1.25,         // Boss mermilerinin boyu çarpanı (1.25 = %25 daha büyük)
  // Mermiler yavaş çıkıp hızlanır: normal hızın 'baslangicHizi' katıyla başlar,
  // 'hizlanmaSuresi' saniyede 'sonHiz' katına çıkar ve orada kalır. (hizlanmaSuresi: 0 = kapalı)
  baslangicHizi: 0.45,
  sonHiz: 1.1,
  hizlanmaSuresi: 0.6,
  geriSayim: 3,            // Başlarken kaç saniye geri sayım
  kopmaSuresi: 15          // Biri bu kadar saniye bağlantısız kalırsa diğeri kazanır
};
