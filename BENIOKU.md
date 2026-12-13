# Online Bullet Hell

Bullet hell: biri **boss**'u, diğerleri **gemi**yi oynar (1, 2 ya da 3 gemi, odada en fazla 4 kişi).
Odayı kuran boss olur, katılanlar gemi. Odayı kuran lobide başka birinin yanındaki "Boss yap" ile boss'u değiştirebilir.
Birden fazla gemi varsa her gemi kendi canıyla başlar (`ayarlar.js`: `ikiGemiBossCarpani`, `ikiGemiCan`).
Gemilerden biri düşerse diğerleri devam eder; hepsi düşünce boss kazanır.

## Nasıl oynanır
Sunucu yok, bir şey açmana gerek yok. Oyunun linkine gir:
1. Adını yaz, **Yeni Oda Kur**'a bas. Sana 3 rakamlı bir oda kodu ve davet linki çıkar.
2. Linki arkadaşlarına at. Onlar linke girip adını yazar ve **Katıl**'a basar.
3. Herkes gelince **Başlat**.

**Önemli:** Odayı kuran kişinin sekmesi odanın hakemidir. O sekme kapanırsa oda da kapanır.
Katılan biri sayfayı yenilerse aynı yerine geri döner.

## Nasıl çalışıyor (değiştirmek istersen)
- **Hakem** (odalar, boss'un canı, mermi desenleri, kim kazandı) `hakem.js`'te. Odayı kuranın tarayıcısında çalışır.
- Oyuncular birbirine **PeerJS** ile bağlanır. PeerJS'in ücretsiz tanıştırıcısı sadece ilk buluşmayı sağlar,
  sonra mesajlar iki tarayıcı arasında doğrudan gider (P2P).
- Bazı okul, iş yeri ya da mobil internetleri doğrudan bağlantıyı engelleyebilir. O zaman "Odaya bağlanılamadı" yazar.
- Hakem mermileri tek tek göndermez. "Şu anda, şu noktadan, şu açıyla 20 mermilik halka at" gibi bir **desen olayı** gönderir.
  Herkes aynı formülle aynı mermileri hesaplar. Bu yüzden yüzlerce mermi olsa da internet yükü çok azdır.
- Yeni otomatik desen eklemek için `hakem.js` içindeki `FIRE`'a bir fonksiyon, `OTO` listesine de adını ekle.
  Desen türleri: `ring` (çevreye halka) ve `fan` (nişanlı yelpaze). Yeni bir tür eklersen `ortak.js` içindeki `bulletsOf`'a da ekle.
- Gemi kendi konumunu ve vurulup vurulmadığını kendisi hesaplar, hakeme bildirir. Böylece gecikme olsa da mermiden kaçmak adil olur.

## Temalar
Odayı kuran lobideki **Tema** listesinden seçer, odadaki herkeste aynı tema görünür:
Klasik, Kozmik Korku, Cyberpunk, Synthwave, Retro, Zaman Yolculuğu.
Temalar sadece görünüşü değiştirir; hızlar ve vurulma alanları her temada aynıdır. Çizimleri `temalar.js` içinde.

## Kontroller
**Gemi** (boss'un canını bitirirse kazanır)
- Ok tuşları / WASD: hareket
- Shift: yavaş ve hassas hareket (vurulma noktası görünür)
- Ateş otomatik (düz yukarı)

**Boss** (geminin canlarını bitirirse kazanır)
- Ok tuşları / WASD: hareket (ekranın üst kısmında)
- Mermi desenleri (halka, gemiye nişanlı yelpaze, spiral, bomba) kendiliğinden, sırayla atılır.
- Boşluk / J: **Lazer** (7 sn'de bir). Boss'un o anki yerine sabitlenir, 0.7 sn yanıp sönen uyarıdan sonra aşağıya doğru dev bir ışın olur.
- Boss'un canı azaldıkça (aşama 2, 3) otomatik saldırılar sıklaşır ve güçlenir.

Telefonda: parmağını ekranda kaydırarak hareket et; boss saldırı düğmelerine dokunur.

## Ayarlar
`ayarlar.js`: geminin canı, dokunulmazlık süresi, boss canı, zorluk (mermi hızı), otomatik saldırıların sıklığı (`otoAralik`).
Lazerin bekleme süresi (`cd`), uyarı süresi ve genişliği `ortak.js` içindeki `SALDIRILAR`'da.
**Bir dosyayı değiştirip yayınlamadan önce `index.html`'in başındaki `SURUM` sayısını 1 artır.**
Yoksa bazı oyuncuların tarayıcısı eski dosyaları 10 dakikaya kadar kullanmaya devam edebilir.

Odayı kuran, lobideki **Boss ve gemi ayarları** panelinden bunları sadece kendi odası için de değiştirebilir.

## Dosyalar
- `index.html`: oyun ekranı (hareket, ateş, çarpışma, çizim) ve PeerJS bağlantısı
- `hakem.js`: oyunun kuralları (odayı kuranın tarayıcısında çalışır)
- `ortak.js`: saldırı listesi ve mermi formülleri (hakem ve oyuncular aynı kodu kullanır)
- `temalar.js`: temaların görünüşü
- `ayarlar.js`: ayarlar

Eski Node.js sunuculu sürüm (`server.js`, `baslat.bat`) Git geçmişindeki ilk kayıtta duruyor.
