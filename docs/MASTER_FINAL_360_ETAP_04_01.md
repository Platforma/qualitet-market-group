# ETAP 04.1 — Cloudflare

2026-12-26. Odczyt API: obie strefy aktywne Free Website. Market apex i www przypisane do qualitet-market. Shop apex i www nadal wskazują na Render. TV wskazuje na ChatGPT Sites. MX obu domen wskazują na Zoho. Trzy istniejące Workery: qualitet-market, qualitet-market-group, qualitet-market-platform; odczyt settings nie wykazał bindings ani compatibility flags. Nie potwierdzono funkcji dwóch dodatkowych Workerów.

## Kolejność migracji
1. Zweryfikować kod i przeznaczenie istniejących Workerów.
2. Przygotować powtarzalny build Shop dla Cloudflare, sprawdzić kompatybilność MongoDB i bezpieczne sekrety.
3. Testować na adresie technicznym przed zmianą DNS.
4. Zabezpieczyć kopię DNS, zachować MX/TXT poczty, przełączyć Shop po testach HTTPS i funkcji.
5. Uruchamiać kolejne subdomeny wyłącznie dla gotowych aplikacji; prywatne panele wymagają autoryzacji.

Status: częściowo wykonany, odczyt bez zmian. Nie wykonano testów runtime ani zmian DNS. Plan Free Website nie potwierdza wszystkich limitów rozliczeniowych Workers. ETAP 01 pozostaje otwarty.
