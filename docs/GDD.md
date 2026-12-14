# Game Design Document (Wersja Beta)

## 1. Rdzeń i pętla gry
Aplikacja desktopowa (domyślne okno `1280x720`, bez górnego paska menu systemowego) składająca się z dwóch warstw:
1. **Zamek (Hub):** trwała baza meta-progresji zapisywana w lokalnym pliku `save.json`. Gracz wydaje tu bezpieczne złoto ze Skarbca na rozbudowę 4 budynków, wybiera 1 z 3 bohaterów oraz numer odblokowanej Areny (Arena 1, 2, 3...), a następnie rozpoczyna run.
2. **Arena (1 Run):** seria 3 kolejnych plansz (Pięter). Każde piętro kończy się walką z Minibossem (Piętra 1 i 2) lub Bossem Ostatecznym (Piętro 3). Nie można cofać się na poprzednie piętra.

### Przebieg runa
- Gracz startuje na Piętrze 1 z wybranym bohaterem i armią startową (zależną od poziomu Koszar).
- Na mapie piętra zbiera złoto (Złoto w plecaku), odwiedza spawnery jednostek i pokonuje wrogów blokujących drogę.
- Po pokonaniu Minibossa na Piętrze 1 lub 2 otwiera się ekran **Przystanku**:
  1. **Kup posiłki** — dokupienie jednostek do posiadanych staków za Złoto w plecaku.
  2. **Ulecz armię** — odnowienie HP rannych jednostek i bohatera za Złoto w plecaku.
  3. **Idź na kolejne piętro** — przejście na Piętro 2 lub 3.
  4. **Ewakuacja do Zamku** — bezpieczne zakończenie runa; 100% Złota w plecaku trafia do Skarbca.
- **Wygrana Areny:** pokonanie Bossa Ostatecznego na Piętrze 3 kończy run zwycięstwem. Całe Złoto w plecaku jest mnożone przez premię zwycięstwa (x2.0) i trafia do Skarbca. Odblokowuje się kolejna Arena.
- **Przegrana (Śmierć):** śmierć bohatera gracza w dowolnej walce natychmiast kończy run. Gracz traci 70% Złota w plecaku (30% trafia do Skarbca) i wraca do Zamku.

## 2. Mapa piętra (Eksploracja)
- Siatka 12x8 pól rysowana na Canvas.
- Rodzaje pól:
  - `Teren` (przechodni),
  - `Góry` (przeszkoda nieprzechodnia),
  - `Start` (pozycja startowa bohatera na piętrze),
  - `Złoto` (jednorazowa kupka złota),
  - `Spawner` (jednorazowy punkt dodający jednostki do armii; na początku runa losuje się typ jednostki w każdym spawnerze: Krasnoludy, Elfowie lub Asasyn),
  - `Wróg` (zwykły oddział przeciwnika),
  - `Boss` (Miniboss na Piętrze 1 i 2; Boss Ostateczny na Piętrze 3).
- Brak licznika dni i brak odnawiania się spawnerów.
- Ruch bohatera: kliknięcie pola wyznacza najkrótszą ścieżkę (BFS) i przenosi bohatera. Wejście na pole ze złotem lub spawnerem od razu je zbiera; wejście na pole z wrogiem lub bossem uruchamia ekran walki.

## 3. System walki (Siatka 8x8)
- **Faza rozstawienia:** przed rozpoczęciem bitwy gracz ustawia swojego bohatera i swoje staki jednostek (maks. 4 jednostki + bohater) na dolnych dwóch rzędach planszy (rzędy 6 i 7). Wróg jest rozstawiony na górnych dwóch rzędach (rzędy 0 i 1). Walkę startuje przycisk „Rozpocznij walkę”.
- **Warunek zwycięstwa:** natychmiastowa wygrana po zbiciu HP wrogiego bohatera do 0. Natychmiastowa porażka (koniec runa) po zbiciu HP bohatera gracza do 0.
- **System tur (szachowy z zabezpieczeniem):**
  - Gracz i AI wykonują ruchy na przemian — po 1 wybranej jednostce (lub bohaterze) na turę.
  - **Zasada anty-spamu:** ta sama jednostka nie może wykonać akcji w dwóch kolejnych turach tego samego gracza, chyba że jest jedyną pozostałą jednostką swojej strony na planszy.
- **Akcja w turze:** wybrana jednostka może:
  - przemieścić się o maksymalnie `speed` pól (metryka Manhattan, bez przechodzenia przez zajęte pola),
  - oraz zaatakować wroga w zasięgu `range` (metryka Manhattan).
  - Gracz może również wykonać sam ruch bez ataku lub sam atak bez ruchu.
- **Stakowanie jednostek:**
  - Wszystkie jednostki tego samego typu w armii łączą się w jeden stak na planszy (np. 3 Krasnoludy = jeden obiekt `Krasnolud x3`).
  - `MaxHP staku = BazoweHP * liczebność * mnożniki`
  - `DMG staku = BazoweDMG * liczebność * mnożniki`
  - W wersji Beta ranny stak zachowuje swoją liczebność po walce, ale zachowuje aktualne (obniżone) HP pomiędzy walkami w tym samym runie. Całkowite zbicie HP staku do 0 usuwa ten stak z armii do końca runa.
- **Bohater i aura:**
  - Bohater działa na planszy jak jednostka (może się ruszać i wykonać podstawowy atak).
  - Posiada pasywną aurę działającą na wszystkie sojusznicze jednostki w promieniu 2 pól (metryka Czebyszewa, czyli obszar 5x5 wokół bohatera). Zasięg aury jest podświetlany wizualnie na planszy.

## 4. Sztuczna Inteligencja (Utility AI)
W turze AI algorytm ocenia wszystkie legalne ruchy (wyłączając jednostkę zablokowaną zasadą anty-spamu) dla każdej żywej jednostki i bohatera AI, przyznając punkty za akcję (pozycja docelowa + ewentualny cel ataku):
- Zabicie bohatera gracza: `+1000`
- Atak na bohatera gracza (bez zabicia): `+60`
- Atak na jednostkę gracza stojącą w odległości <= 2 od bohatera AI (obrona): `+80`
- Zabicie dowolnej jednostki gracza: `+50`
- Zadanie obrażeń zwykłej jednostce: `+25`
- Zbliżenie się do najbliższego wroga lub bohatera gracza: `+10` za każdy krok bliżej
- Kara za zagrożenie: `-30` za każdą jednostkę gracza, która po ruchu może dosięgnąć tę figurę AI (dla samego bohatera AI kara wynosi `-120`, aby uciekał przed zagrożeniem).
AI wybiera akcję z najwyższą liczbą punktów (remisy rozstrzygane losowo).

## 5. Poza zakresem wersji Beta (NIE implementować)
- Dźwięki, muzyka i animacje szkieletowe/sprite'y.
- Dodatkowe surowce poza Złotem oraz budynek Targowiska.
- Trwała utrata liczebności staku przy częściowych obrażeniach (model HoMM).
- Proceduralny generator korytarzy — użyć 3 ręcznie zdefiniowanych szablonów map pięter (losujących tylko typy spawnerów).
- Tryb multiplayer, automatyczne aktualizacje (auto-updater) i podpisywanie certyfikatem kodu.