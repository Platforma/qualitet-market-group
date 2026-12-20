# QUALITET MARKET GROUP

Ekosystem cyfrowy dla handlu, producentow, hurtowni, sprzedawcow i partnerow biznesowych. Projekt w fazie rozwoju i testow beta.

## Moduly

| Modul | Przeznaczenie |
| --- | --- |
| QUALITET Market | Portal firmowy, marketplace i katalog ofert |
| QUALITET Shop | Sklep, katalog produktow i panel sprzedawcy |
| HENRYK AI | Asystent i centrum zarzadzania |
| QUALITET ID / OWNER | Docelowa tozsamosc i kontrola wlasciciela |
| PARTNER / TV / ADS / REVENUE | Planowane integracje dostawcow, reklam i rozliczen |
| BUSINESS / OS | Docelowe centrum aplikacji |

## Architektura

Market: apps/qualitet-market. Shop: apps/shop-qualitetmarket. HENRYK AI: apps/henryk-command-center-next. Backend: backend. Next.js, TypeScript, Node.js i MongoDB. Migracja hostingu do Cloudflare jest w przygotowaniu.

## Domeny docelowe

- https://qualitet-market.com
- https://shop-qualitetmarket.org

Dostepnosc produkcyjna i indeksowanie nie sa jeszcze potwierdzone.

## Testy lokalne

W katalogu aplikacji: npm ci, npm run typecheck, npm run build. Uzywaj izolowanego srodowiska i testowych danych. Nie umieszczaj kluczy API, plikow .env ani danych klientow w repozytorium.

## Zasady wydan

Zmiany wymagaja przegladu i testow. Nie uruchamiaj produkcji, platnosci LIVE ani platnych uslug bez zgody wlasciciela. Wyniki testow nalezy potwierdzac logami; nie deklarujemy funkcji jako gotowych bez weryfikacji.