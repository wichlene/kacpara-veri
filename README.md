# Kaç Para? — veri sistemi

Sunucusuz, veritabanısız çalışan fiyat toplama sistemi. Her gece GitHub'da otomatik çalışır, fiyatları toplar, günün sepetini üretir ve oyunu internette yayınlar. Aylık maliyeti yoktur.

```
Her gece 05:17
  1. scripts/collect.mjs  → marketfiyati.org.tr'den kategori kategori ürün + fiyat çeker
                             sadece fiyatı değişenleri data/history/ içine yazar
  2. scripts/build.mjs    → günün 6 ürünlük sepetini seçer (ucuzdan pahalıya)
                             1 tanesi 10 yıllık kaynaklı "ikonik" ürün (simit, benzin, iPhone…)
  3. Veriler depoya kaydedilir, oyun + today.json GitHub Pages'te yayınlanır
```

Toplama bir gece başarısız olursa (site kapalı, yapı değişti) oyun bozulmaz; son veriyle sepet üretilmeye devam eder.

## Kurulum (bir kerelik, ~15 dakika)

1. github.com'da ücretsiz hesap aç.
2. **New repository** → adı `kacpara-veri` → **Public** seç → oluştur.
3. **Add file → Upload files** ile bu klasördeki her şeyi yükle (`.github` klasörü dahil).
4. `config.json` içinde `BURAYA-EPOSTA-ADRESINI-YAZ` yerine kendi e-postanı yaz. Kaynak sitenin sana ulaşabilmesi için önemli.
5. **Settings → Pages → Source: GitHub Actions** seç.
6. **Actions** sekmesi → "Gece fiyat toplama" → **Run workflow**. İlk çalışma 15–30 dakika sürer.
7. Bitince oyun şu adreste açılır: `https://KULLANICI-ADIN.github.io/kacpara-veri/`

Sonrasında her gece kendiliğinden çalışır.

## Dosyalar

| Dosya | Ne işe yarar |
|---|---|
| `config.json` | Konum (varsayılan Kadıköy), tarama hızı, ürün sınırı, sepet boyu |
| `scripts/collect.mjs` | Fiyat toplayıcı |
| `scripts/build.mjs` | Günlük sepet ve yayın klasörü (`dist/`) |
| `data/manual/ikonik.json` | Elle derlenmiş, kaynaklı 10 yıllık seriler. Yeni ürün eklemek için bu dosyaya yaz |
| `data/history/*.json` | Fiyat geçmişi (256 parçaya bölünmüş, sadece değişiklikler) |
| `data/daily/GUN.json` | Her günün sepeti, kalıcı arşiv |
| `public/index.html` | Oyunun kendisi; `today.json` okur |

## Test

Bilgisayarında Node 20 varsa: `npm test`. Sahte veriyle bütün akışı çalıştırır, internete çıkmaz.

## Önemli uyarılar

- **İzin:** marketfiyati.org.tr kamuya açık bir sitedir ama resmi açık API'si yoktur. Yayına çıkmadan önce TÜBİTAK BİLGEM / Sanayi ve Teknoloji Bakanlığı'na yazıp veri kullanım izni iste. Toplayıcı siteyi yormamak için istekler arasında 1,5 saniye bekler, gece bir kez çalışır.
- **Yurt dışı IP:** GitHub'ın makineleri yurt dışındadır. Site yurt dışı bağlantıları engellerse aynı betikler Türkiye'de bir bilgisayarda ya da ucuz bir sunucuda zamanlanmış görevle çalıştırılabilir; kod değişmez.
- **Zamanlanmış görev:** GitHub, uzun süre hareketsiz kalan depolarda zamanlanmış işleri durdurabilir. Actions sekmesinde uyarı görürsen tek tıkla yeniden etkinleştir.
- **Kaynak değişirse:** Site yapısını değiştirirse sadece `scripts/collect.mjs` içindeki `collect()` fonksiyonu güncellenir.
- **Yıllık bakım:** Play Store her yıl yeni Android sürümüne güncelleme ister.

## Play Store'a koyma

Oyun bir web sayfası olduğu için Google'ın **Bubblewrap** aracıyla "Trusted Web Activity" olarak paketlenir:

```
npm i -g @bubblewrap/cli
bubblewrap init --manifest https://KULLANICI-ADIN.github.io/kacpara-veri/manifest.json
bubblewrap build
```

`manifest.json` ve ikonlar `public/` içinde hazır. Oluşan `.aab` dosyası Play Console'a yüklenir.
