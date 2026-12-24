## QUALITET ID – lokalny dostęp do paneli

Uruchamianie paneli przez npm run finance, partner lub tv otwiera teraz tę samą bramę co npm run id. Użyj jednego procesu. Wcześniejsze opisy prywatnych adresów dotyczą starszej wersji. Do wykonania testów npm test wystarcza lokalny mongod opisany poniżej. Konta testowe powstają w pamięci na potrzeby testu i wygasają z procesem.

Do interaktywnego uruchomienia w zaufanym środowisku wymagane są MONGODB_URI lokalnego shop_lab oraz QUALITET_LAB_USERS jako tablica JSON dostarczona przez prywatne środowisko procesu. Każdy profil wymaga login (2–64 małych liter ASCII, cyfr lub znaków ._-), role (owner, admin lub partner), salt i hash z passwordRecord z id.mjs oraz unikalnego secret TOTP (32 znaki Base32, SHA1, 6 cyfr co 30 sekund). Partner wymaga ownerUserId pokazanego właścicielowi w PARTNER. Minimum jeden profil owner. Używaj tylko odrębnych danych demonstracyjnych. Nie zapisuj haseł ani sekretów w repozytorium.

Właściciel ma dostęp do trzech paneli, administrator do TV, a partner do własnego profilu. Wylogowanie wszystkich sesji dotyczy bieżącego konta. Sesja wygasa po 15 minutach bezczynności lub po 8 godzinach. Pięć kolejnych błędów wstrzymuje logowanie dla całej lokalnej instancji na minutę. HTTP tylko na 127.0.0.1. To nie jest publiczna usługa OIDC. Brak odzyskiwania kont i samodzielnej rejestracji drugiego składnika. Nie uruchamiaj na współdzielonym komputerze.

# QUALITET Shop na Cloudflare – próba lokalna

W katalogu shop-lab użyj Node 24 i npm ci. npm run runtime buduje projekt i uruchamia lokalny test workerd. Wymaga systemu Linux. Skrypt prepare.mjs odtwarza kopie wybranych plików z apps/shop-qualitetmarket. Edytuj oryginały w aplikacji, a nie wygenerowane kopie.

MONGOMS_SYSTEM_BINARY=/ścieżka/do/mongod npm test uruchamia osobny test Node z tymczasowym MongoDB na 127.0.0.1. Sprawdzono MongoDB 7.0.24. Test korzysta z danych fikcyjnych oraz jsdom i usuwa bazę po zakończeniu. Nie wymaga Atlas ani danych dostępowych.

Zakres obejmuje stronę główną, katalog, dane firmy, kontakt i ikonę. Komponent spotów TV jest na stronie, ale endpoint reklam, panel sklepu, marketplace, zamówienia produkcyjne i płatności pozostają poza próbą. Zależności vinext i React 19.3.1 są izolowane od właściwego sklepu. Bez przypisanych domen.

Przed wdrożeniem sprawdź komunikację workerd z osobnym klastrem testowym przy ograniczonym dostępie sieciowym, obsługę kolejnych żądań i połączeń MongoDB, limity bezpłatnego planu oraz pełny zestaw tras. Odpowiedź 503 bez PUBLIC_STORE_ID jest oczekiwana. Nie używaj tej wersji jako zastępstwa sklepu produkcyjnego.

## Zamówienia lokalne

Test npm test ustawia własną bazę shop_lab i flagi w procesie testowym. W domyślnej kompilacji endpoint /api/public/test-orders zwraca 404. Przycisk wymaga NEXT_PUBLIC_SHOP_TEST_ORDERS=true podczas budowy. Serwer wymaga SHOP_TEST_ORDERS=true, MONGODB_DATABASE=shop_lab, MONGODB_URI lokalnego MongoDB na 127.0.0.1 oraz PUBLIC_STORE_ID aktywnego sklepu z ownerUserId. Dopuszczone są tylko lokalne żądania HTTP z tego samego źródła.

Numer QM-TEST oznacza próbę bez wysyłki i płatności. Klucz ponowienia jest przechowywany w pamięci widoku do potwierdzenia, zmiany koszyka lub odświeżenia strony. Serwer sprawdza ceny i przypisuje sprzedawcę na podstawie sklepu. Funkcje zmiany statusu i przygotowania kwoty są wewnętrzne, bez publicznych tras. Status realizacji w tej symulacji jest niezależny od płatności. Przed wykorzystaniem w sprzedaży potrzebne będą m.in. uwierzytelniony panel, weryfikacja płatności i obsługa dostępności towaru.

## Stripe w laboratorium

npm test korzysta z lokalnej symulacji Checkout oraz podpisów testowych Stripe SDK. Nie łączy się z usługą Stripe. Moduł stripe-sandbox.mjs pracuje po stronie serwera i nie udostępnia publicznego webhooka ani przycisku płatności. begin wymaga tożsamości sprzedawcy ustalonej po stronie serwera. Po przypisaniu sesji zamówienia oczekują na potwierdzenie z ponownym odczytem sesji. Wygasłe sesje i zwroty wymagają osobnej obsługi. Nie wdrażaj modułu jako usługi produkcyjnej.

VAT 23% to symulacja dla ceny brutto całego zamówienia, bez Stripe Tax. Prowizja jest domyślnie nieustalona. Wartość 500 punktów bazowych występuje tylko w teście. Brak transferów środków.

Checkout Sandbox używa allowed_payment_method_types, automatic_tax i cen brutto. Symulacja 23% w preview jest niezależna od wyliczeń Stripe Tax. Dla próbnego adresu PL 24.12.2026 Stripe zwrócił not_collecting. Nie używaj preview do księgowania.

## Lokalny odbiornik Sandbox

Uruchom node webhook.mjs w shop-lab z MONGODB_URI w formie mongodb://127.0.0.1:27017/shop_lab, STRIPE_TEST_KEY i STRIPE_TEST_WEBHOOK_SECRET ze środowiska. Nie zapisuj sekretów w repozytorium. Serwer przyjmuje POST /api/stripe/webhook na 127.0.0.1:8789. To lokalny proces Node, poza pakietem Workera. Do próby z Stripe CLI użyj przekazywania zdarzeń checkout.session.completed i checkout.session.async_payment_succeeded wyłącznie z Sandbox i sekretu tego listenera. Utwórz sesję przez begin dla zamówienia z tej samej bazy. Poprzednia ręczna sesja nie jest automatycznie przypisana.

Test npm test wykorzystuje podpisy SDK, lokalne HTTP, MongoDB i symulację odpowiedzi Checkout. Zestawienie sales zwraca sprzedaż brutto, VAT i netto w groszach dla sprzedawcy, bez obsługi zwrotów i prowizji. Brak podłączenia widoku OWNER. Nie publikuj tego odbiornika.

## OWNER Finance – podgląd lokalny
W shop-lab po npm ci ustaw MONGODB_URI w formie mongodb://127.0.0.1:27017/shop_lab i uruchom npm run finance. Otwórz prywatny adres z terminala na tym samym komputerze. Nie udostępniaj adresu. Panel czyta test_orders, nie synchronizuje historii Stripe i nie ma logowania OWNER. Używaj tylko na zaufanym komputerze lokalnym. Zatrzymanie procesu unieważnia adres.

Raport pokazuje płatności według daty lokalnego potwierdzenia w strefie Europe/Warsaw. Kwota netto to brutto pomniejszone o zapisany VAT. Prowizja z payment.preview jest symulacją. Duplikat identyfikatora płatności blokuje raport. Test npm test obejmuje tymczasową bazę, lokalny HTTP i jsdom.

## PARTNER 360
W shop-lab po npm ci ustaw MONGODB_URI na lokalną bazę w formie mongodb://127.0.0.1:27017/shop_lab i uruchom npm run partner. Otwórz adres z terminala. Jest to lokalna symulacja bez logowania. Każdy prywatny link daje dostęp do odpowiedniego panelu do końca procesu. Nie udostępniaj adresów.

Dodaj profil hurtowni lub producenta, wprowadź produkt i SKU. W panelu sprzedawcy wybierz dostawcę i zaimportuj katalog. Ponowienie odświeża nazwy i ceny, bez usuwania brakujących pozycji. Dane pozostają w partner_demo_stores i partner_demo_products. Import obejmuje wyłącznie lokalne szkice demonstracyjne, bez zewnętrznych API. Kolejność promocji liczy tylko profile sprzedawców. Rabat 60% trwa trzy miesiące kalendarzowe od utworzenia profilu w UTC. Panel nie zmienia opłat ani prowizji.

## Import demonstracyjny DMR
Po uruchomieniu panelu PARTNER dodaj hurtownię dmr-demo. W drugim terminalu z tym samym lokalnym MONGODB_URI uruchom w shop-lab polecenie `node supplier.mjs /ścieżka/demo.json 2300 2000 500 --watch`. Argumenty w punktach bazowych to przykładowy VAT, docelowa marża na sprzedaży netto i prowizja liczona od brutto. To wyłącznie symulacja bez rozliczeń. Korzystaj z fikcyjnego formatu items z ETAPU 10. Nie podłączono API DMR.

W panelu sprzedawcy zaimportuj hurtownię. Proces sprawdza zmiany pliku co minutę, aktualizuje istniejące kopie po SKU. Nowe SKU wymagają ponownego importu w panelu. Odśwież stronę po aktualizacji. Brak produktu w pliku nie usuwa wpisu. Błąd formatu zatrzymuje proces przed zapisem. Operacje MongoDB nie są transakcją, po błędzie zapisu ponów synchronizację. Nie używaj starych stanów do sprzedaży. Bez opcji --watch program wykonuje pojedynczy import.

## Oferty producentów
Po npm run partner dodaj profil Producent. Podaj cenę bazową brutto za sztukę, minimum i maksymalnie 12 kolejnych progów w formacie 50=18,50; 100=16,00. Cena maleje wraz z ilością. Osiągnięty próg obowiązuje całą partię. Zapis tego samego SKU zastępuje wcześniejsze warunki.

Sprzedawca importuje katalog producenta. Podgląd progów i wyróżnienie to kopia z chwili importu. Ponów import po zmianach. Każda wycena weryfikuje aktualną ofertę źródłową i pozwolenie na własną markę. Opcjonalna prowizja liczona jest od brutto całej partii i zaokrąglana raz do grosza. Wycena nie składa zamówienia, nie rezerwuje stanu i nie pobiera opłat. Wyróżnienie obowiązuje tylko w widoku demonstracyjnym.

## QUALITET TV i reklamy
W shop-lab po npm ci użyj tej samej lokalnej bazy shop_lab, co w PARTNER. Dodaj profil producenta lub sprzedawcy i produkt, następnie uruchom npm run tv. Otwórz adres z terminala tylko na zaufanym komputerze. Prywatny link daje uprawnienia operatora do końca procesu. Brak logowania i publicznego wdrożenia.

Dodaj własny plik MP4 do 8 MiB z ceną testową. Pakiet trwa jeden miesiąc od utworzenia według UTC. Zatwierdzenie włącza spot w lokalnym podglądzie, a wstrzymanie zatrzymuje jego udostępnianie. Brak aktywnych spotów uruchamia planszę QUALITET. Przycisk produktu odczytuje szkic z PARTNER. Odtworzenia mierzy zdarzenie playing, z jednym identyfikatorem na odtworzenie i bez rozliczeń reklamowych. Wartość aktywnych pakietów nie oznacza otrzymanych płatności.

Test npm test przyjmuje opcjonalnie TV_TEST_CLIP ze ścieżką do MP4. Sprawdza lokalne HTTP i MongoDB. Odtwarzacz oraz API korzystają z lokalnego prefiksu sesji. Włączenie w publicznym Shop wymaga osobnego podłączenia. Nie wystawiaj lokalnego panelu w internecie.

## REVENUE 360
Uruchom npm run finance z lokalną bazą shop_lab. W dolnej części panelu podaj testowe stawki miesięczne abonamentów sprzedawców i producentów oraz wyróżnień. Model obejmuje profile demonstracyjne poza zawieszonymi. Rabat obejmuje wyłącznie abonament sprzedawcy. Promocje są współdzielone z PARTNER. Wyróżnienie producenta jest liczone raz, bez kopii u sprzedawców.

Model łączy prognozę pełnych stawek bieżących z prowizjami od początku miesiąca według czasu polskiego oraz wartością aktywnych pakietów TV. Nie jest to raport księgowy. Filtry sprzedaży nie zmieniają symulacji całej platformy. Brak stawki dla aktywnej kategorii lub prowizji dla płatności blokuje wyświetlenie łącznej sumy. Stawki z formularza nie są utrwalane i nie uruchamiają obciążeń.

## MASTER CONTROL 360
Po uruchomieniu npm run id i zalogowaniu kontem owner pulpit pobiera podsumowanie lokalnej bazy co minutę bez przedłużania sesji. Zakres 7 lub 30 dni obejmuje dzień bieżący według czasu polskiego. Liczniki partnerów i kampanii pokazują stan bieżący. Sprawdzenie Ollama odczytuje listę modeli z lokalnego portu 11434. Nie wysyła zapytań do modelu. Alerty widać na otwartym pulpicie.
