# Online Bullet Hell

Bullet hell: biri **boss**'u, diğerleri **gemi**yi oynar (1, 2 ya da 3 gemi, odada en fazla 4 kişi).
Odayı kuran boss olur, katılanlar gemi. Odayı kuran lobide başka birinin yanındaki "Boss yap" ile boss'u değiştirebilir.
Birden fazla gemi varsa her gemi kendi 5 canıyla başlar (`ayarlar.js`: `ikiGemiBossCarpani`, `ikiGemiCan`).
Gemilerden biri düşerse diğerleri devam eder; hepsi düşünce boss kazanır.
101 Okey ile aynı altyapı: ek paket yok, sadece Node.js.

## Çalıştırma
`baslat.bat`'a çift tıkla. Tek pencere açılır: sunucu ve internet tüneli ikisi de onun içinde çalışır.
10-20 saniye içinde pencerede **OYUNUN LİNKİ** diye `https://....trycloudflare.com` adresi çıkar, arkadaşına onu at.
Pencereyi kapatınca oyun da link de kapanır.

Arkadaşın linke girince ana ekranda **Açık odalar** listesini görür, tek tıkla katılır (oda kodu yazmaya gerek yok).
Kimsenin bağlı olmadığı odalar 3 dakika sonra kendiliğinden silinir.

Sadece kendi bilgisayarında denemek için: `node server.js`, sonra tarayıcıda `http://localhost:3001`.

## Temalar
Odayı kuran lobideki **Tema** listesinden seçer, odadaki herkeste aynı tema görünür (oyun sırasında da değiştirilebilir):
Klasik, Kozmik Korku, Cyberpunk, Synthwave, Retro, Zaman Yolculuğu.
Temalar sadece görünüşü değiştirir; hızlar ve vurulma alanları her temada aynıdır.
Son seçtiğin tema hatırlanır, yeni oda kurunca o temayla açılır. Temaların çizimleri `temalar.js` içinde.

## Kontroller
**Gemi** (boss'un canını bitirirse kazanır)
- Ok tuşları / WASD: hareket
- Shift: yavaş ve hassas hareket (vurulma noktası görünür)
- Ateş otomatik (düz yukarı)

**Boss** (geminin canlarını bitirirse kazanır)
- Ok tuşları / WASD: hareket (ekranın üst kısmında; yana kaçarak mermilerden kurtulabilir)
- Mermi desenleri (halka, gemiye nişanlı yelpaze, spiral, bomba) kendiliğinden, sırayla atılır.
- Boşluk / J: **Lazer** (bekleme yok). Boss'un o anki yerine sabitlenir, 0.7 sn yanıp sönen uyarıdan sonra aşağıya doğru dev bir ışın olur. Boss'un tek elle yaptığı şey bu: doğru anda geminin üstüne gelip basmak.
- Boss'un canı azaldıkça (aşama 2, 3) otomatik saldırılar sıklaşır ve güçlenir.

Telefonda: parmağını ekranda kaydırarak hareket et; boss saldırı düğmelerine dokunur.

## Ayarlar
Ayarları değiştirmek için oyunu kapatmana gerek yok: `ayarlar.js` ya da `ortak.js` kaydedilince sunucu yeniden okur,
oyundaki tarayıcılar da yenisini kendiliğinden alır (ekranda "Ayarlar güncellendi" yazar). Dosyada yazım hatası olursa
sunucu penceresinde hatayı yazar ve eski ayarlarla devam eder. Can, dokunulmazlık ve boss canı sonraki maçta değişir;
`port` için sunucuyu yeniden açmak gerekir.

`ayarlar.js`: geminin canı, dokunulmazlık süresi, boss canı, zorluk (mermi hızı), otomatik saldırıların sıklığı (`otoAralik`).
Lazerin bekleme süresi, uyarı süresi ve genişliği `ortak.js` içindeki `SALDIRILAR`'da.

## Dosyalar
- `server.js`: odalar, WebSocket bağlantısı, boss'un canı ve saldırıların mermileri (`FIRE`)
- `ortak.js`: saldırı listesi (ad, tuş, bekleme) ve mermi formülleri (sunucu ve tarayıcı aynı kodu kullanır)
- `index.html`: oyun ekranı (hareket, ateş, çarpışma, çizimin iskeleti)
- `temalar.js`: temaların görünüşü (arka plan, boss, gemi, mermi tarzı, renkler)
- `ayarlar.js`: ayarlar

## Nasıl çalışıyor (değiştirmek istersen)
- Sunucu mermileri tek tek göndermez. "Şu anda, şu noktadan, şu açıyla 20 mermilik halka at" gibi bir **desen olayı** gönderir.
  Herkes aynı formülle aynı mermileri hesaplar. Bu yüzden yüzlerce mermi olsa da internet yükü çok azdır.
- Yeni otomatik desen eklemek için `server.js` içindeki `FIRE`'a bir fonksiyon, `OTO` listesine de adını ekle.
  Desen türleri: `ring` (çevreye halka) ve `fan` (nişanlı yelpaze). Yeni bir tür eklersen `ortak.js` içindeki `bulletsOf`'a da ekle.
- Gemi kendi konumunu ve vurulup vurulmadığını kendisi hesaplar, sunucuya bildirir. Böylece gecikme olsa da mermiden kaçmak adil olur.
- Otomatik desenler boss'un o anki konumundan atılır. Lazere basınca sunucu bekleme süresini kontrol eder, lazerin yerini herkese bildirir; gemi lazerin içinde mi diye kendisi bakar.
