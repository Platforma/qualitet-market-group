# Próba lokalna Cloudflare

W katalogu hosting z Node.js 24 wykonaj npm ci oraz npm test. Skrypt odtwarza wyłącznie generowany katalog .market-assets. Projekt nie przypisuje domen i nie zawiera polecenia wdrożenia.

Market buduje osobnego Workera testowego i pięć zasobów. Testy Node symulują ASSETS oraz izolują trzy funkcje API Shop od bazy. Nie uruchamiają Next.js ani prawdziwej poczty. Nie udostępniaj podglądu publicznie. Strona zawiera rzeczywiste adresy API Shop.

Przed migracją sprawdź na środowisku testowym obsługę adresu www, koszt wykonywania Workera przed zasobami oraz dostępność panelu administratora. Shop wymaga osobnego środowiska Next.js z obsługą API, testową bazą MongoDB i testowym PUBLIC_STORE_ID. Pozostaw PUBLIC_CONTACT_ENABLED wyłączone do testów zapisu. Nie zmieniaj DNS do czasu potwierdzenia działania sklepu i zgody właściciela.
