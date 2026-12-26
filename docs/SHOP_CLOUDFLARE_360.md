# SHOP CLOUDFLARE 360

Audyt kodu 2026-12-26. Shop używa Next.js 16.5.0, React 19.3.0 i mongodb ^6.21.0. Brak konfiguracji Cloudflare w sprawdzonym katalogu. Połączenie MongoDB korzysta z MongoClient i process.env. Sesje i liczniki logowania są trwałe w MongoDB według README.

## Bramy odbioru
- Porównać master z wcześniejszą gałęzią release; nie nadpisywać zmian.
- Przygotować przypięte zależności i lockfile dla vinext/Cloudflare; zweryfikować audyt npm i build w CI.
- Sprawdzić rzeczywiste połączenie MongoDB z runtime Workers, DNS SRV, TLS i limity. Nie otwierać bazy publicznie jako obejścia.
- Sekrety MONGODB_URI, MONGODB_DATABASE, PUBLIC_STORE_ID, SHOP_OWNER_EMAIL, SHOP_OWNER_PASSWORD_HASH, SHOP_SESSION_SECRET skonfigurować poza Git. Testować na izolowanej bazie.
- Testy katalogu, koszyka, logowania, sesji, izolacji sklepów, zamówień i błędów; bez płatności LIVE.
- Wdrożenie techniczne przed przełączeniem DNS; zachować MX i TXT poczty; przygotować rollback.

Status: audyt konfiguracji wykonany; build i wdrożenie Cloudflare tej gałęzi niepotwierdzone. Nie zmieniono DNS ani kodu aplikacji.
