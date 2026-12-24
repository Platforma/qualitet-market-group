# QUALITET Shop na Cloudflare – próba lokalna

W katalogu shop-lab użyj Node 24 i npm ci. npm run runtime buduje projekt i uruchamia lokalny test workerd. Wymaga systemu Linux. Skrypt prepare.mjs odtwarza kopie wybranych plików z apps/shop-qualitetmarket. Edytuj oryginały w aplikacji, a nie wygenerowane kopie.

MONGOMS_SYSTEM_BINARY=/ścieżka/do/mongod npm test uruchamia osobny test Node z tymczasowym MongoDB na 127.0.0.1. Sprawdzono MongoDB 7.0.24. Test korzysta z danych fikcyjnych oraz jsdom i usuwa bazę po zakończeniu. Nie wymaga Atlas ani danych dostępowych.

Zakres obejmuje stronę główną, katalog, dane firmy, kontakt i ikonę. Komponent spotów TV jest na stronie, ale endpoint reklam, panel sklepu, marketplace, zamówienia i płatności pozostają poza próbą. Zależności vinext i React 19.3.1 są izolowane od właściwego sklepu. Bez przypisanych domen.

Przed wdrożeniem sprawdź komunikację workerd z osobnym klastrem testowym przy ograniczonym dostępie sieciowym, obsługę kolejnych żądań i połączeń MongoDB, limity bezpłatnego planu oraz pełny zestaw tras. Odpowiedź 503 bez PUBLIC_STORE_ID jest oczekiwana. Nie używaj tej wersji jako zastępstwa sklepu produkcyjnego.
