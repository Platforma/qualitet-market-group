# ETAP 01.5 — audyt struktury i CI

2026-12-26. Odczyt master: pełne drzewo, 812 wpisów, 5 katalogów aplikacji (Market, Shop, Henryk AI, Mobile, TV), backend i infra/qualitet-id. Nie jest to potwierdzenie działania aplikacji.

## Ustalenia
- Shop i Henryk AI: Next.js, MongoDB, skrypty build/typecheck. Henryk AI deklaruje ExcelJS.
- Root build obejmuje Shop, Henryk AI i backend.
- deploy.yml nadal zawiera warunkowy deploy Render po udanym Build na master; stan zmiennej aktywującej niepotwierdzony.
- public-apps-check.yml sprawdza pliki Market i kompilację/typecheck Shop.
- Do przeglądu: śledzone node_modules, backup, deploy.log, konfiguracje Render. Nie usuwać bez oceny i kopii.

## Zadania
1. Zweryfikować wszystkie workflow i ich ostatnie wyniki.
2. Przygotować zmianę CI eliminującą Render, bez automatycznego wdrożenia.
3. Porównać master z gałęzią release i stanem lokalnym po odzyskaniu połączenia.
4. Sprawdzić zależności, testy, autoryzację, konfigurację Cloudflare oraz dokumentację każdej aplikacji.

Status: częściowo wykonany. Dowód: drzewo master i pliki package.json oraz .github/workflows/deploy.yml i public-apps-check.yml. Brak nowych testów runtime. Nie zmieniono produkcji.
