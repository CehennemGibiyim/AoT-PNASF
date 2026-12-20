# 🤝 Katkı Rehberi

Katkılarınız hoş geldiniz! Bu sayfa projeye nasıl katkı vereceğinizi özetler.

## Kurulum

```bash
npm ci          # bağımlılıklar (prepare: pre-commit hook'u otomatik kurar)
npm test        # tüm doğrulama paketleri — her PR'da ZORUNLU
npm run dev     # yerel geliştirme sunucusu
npm run build   # production derleme
```

Gereksinim: **Node.js22+** (`package.json` → `engines`).

## Değişiklik Akışı

1. **Issue ile başlayın** (varsa): [.github/ISSUE_TEMPLATE](.github/ISSUE_TEMPLATE)
   içindeki şablonları kullanın — hata raporu veya özellik isteği.
2. Dal açın: `arena/<isim>-aot-pnasf` benzeri bir dal.
3. Değişikliğinizi yapın ve **`npm test` yeşilken** commit atın
   (pre-commit hook'u testi koşar).
4. PR açın — PR şablonundaki onay kutularını doldurun.
5. Review + merge (linear/merge politikası: `gh pr merge N --merge`).

## İş Akışı (Workflow) Kuralları

- Tüm `uses:` satırları **SHA-pinli** olmalıdır: `uses: actions/checkout@<40-hex> # vX`
  (Dependabot bunu otomatik günceller — `.github/dependabot.yml`).
- Workflow'ların üstünde `permissions:` (asgari yetki) ve job'larda
  `timeout-minutes:` bulunmalıdır.
- Bot commit'leri `::error::` annotation'ları ile raporlanır (log
  indirilemeyen ortamda teşhis check-runs API'den okunur).
- Veri botları ortak `bot-data-writes` concurrency grubundadır;
  `sync-info.json` çakışmaları `git pull --rebase -X theirs` ile çözülür.

## Veri & Kod Kalitesi

- Üretilen veri dosyaları (`data/`) elle düzenlenmez — botlar üretir.
- Kod tarafı değişikliklerinde `npm test` + (arayüzde) `npm run build` çalışır.
- Yeni çeviri anahtarları `locales/ui-i18n.json` içinde **14 dile** eklenir.

## Güvenlik

Güvenlik açıklarını **herkese açık issue olarak açmayın** — bkz.
[SECURITY.md](SECURITY.md).

## Topluluk

Bu projede [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) geçerlidir — katılan
herkesin saygılı, kapsayıcı ve yapıcı bir ortam sağlaması beklenir.
