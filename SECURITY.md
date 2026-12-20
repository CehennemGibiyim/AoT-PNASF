# 🔒 Güvenlik Politikası

## Bildirim Kanalı

Bu depodaki bir güvenlik açığı **herkese açık issue olarak açılmamalıdır**.
Lütfen şu yolu kullanın:

1. Depo sayfasındaki **Security** sekmesini açın
2. **Report a vulnerability** (Güvenlik açığı bildir) düğmesine basın
3. Açığı mümkünse şu bilgilerle tarif edin:
   - Etkilenen sayfa/aracı (ör. PvP Feed, deploy iş akışı)
   - Yeniden üretme adımları
   - Olası etki (veri sızıntısı, yetki genişleme, site manipülasyonu vb.)

GitHub Güvenlik Açığı Bildirimi doğrudan depo sahibine iletilir ve
**gizli tutulur**; düzeltme yayınlanana kadar ayrıntı kamuya açıklanmaz.

## Kapsam

Bu proje statik bir web uygulaması + GitHub Actions veri botlarından oluşur.
Güvenlik ilgili olabilecek alanlar:

- **İstemci tarafı kod** (`js/`, `lib/`, `locales/`) — XSS/veri enjeksiyonu
- **Veri botları ve iş akışları** (`.github/workflows/`) — token/izin suistimali,
  üçüncü taraf kaynaklardan gelen verinin doğrulanması
- **Bağımlılıklar** — Dependabot haftalık tarama yapar; bildirimler
  otomatik PR olarak gelir

## Yanıt Süresi

Bildirimler en geç **72 saat** içinde incelenir; düzeltme gerektiren
açıklar için yama yayınlandıktan sonra bildirimciyle koordinasyon yapılır.
