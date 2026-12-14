# Plan implementacji (Beta)

Realizuj etapy wyłącznie w podanej kolejności. Każdy etap musi kończyć się działającą, klikalną aplikacją uruchamianą komendą `npm run dev` bez błędów TypeScript i budowania Vite.

## Etap 1: Szkielet aplikacji Electron i siatka walki 8x8
- [ ] Inicjalizacja projektu Electron + Vite + TypeScript (`strict: true`), pliku `.gitignore` (gotowego pod GitHub) oraz struktury folderów `electron/`, `src/core/`, `src/data/`, `src/render/`, `src/ui/`.
- [ ] Konfiguracja okna aplikacji desktopowej (`1280x720`, ukryty domyślny pasek menu, `contextIsolation: true`, `nodeIntegration: false`) oraz skryptów `npm run dev` i `npm run build`.
- [ ] Przeniesienie stałych z `docs/BALANCE.md` do `src/data/`.
- [ ] Stworzenie rendererera Canvas 2D wyświetlającego planszę 8x8 z wyraźnymi współrzędnymi i figurami (bohaterowie + 3 typy jednostek z kodem liczebności np. `K3` i paskiem HP).
- [ ] Faza rozstawienia jednostek gracza na rzędach 6–7 (kliknij jednostkę -> kliknij docelowe pole) oraz przycisk „Rozpocznij walkę”.

## Etap 2: Silnik walki, aury i Utility AI
- [ ] Implementacja naprzemiennych tur (1 jednostka na turę) wraz z zasadą anty-spamu (brak dwóch ruchów z rzędu tą samą figurą, z wyjątkiem ostatniej żywej).
- [ ] Podświetlanie zasięgu ruchu (niebieski), zasięgu ataku (czerwony) oraz pola aury 5x5 bohatera (złoty obrys).
- [ ] Działanie wszystkich 3 aur bohaterów (Wódz, Bastion, Zielarz) i skalowanie statystyk ze staku.
- [ ] Implementacja Utility AI z wagami z `docs/GDD.md`.
- [ ] Ekran wyniku testowej walki (Zwycięstwo po śmierci wrogiego bohatera / Porażka po śmierci bohatera gracza + przycisk „Zagraj ponownie”).

## Etap 3: Mapa piętra i przejście do walki
- [ ] Zdefiniowanie 3 szablonów map pięter (12x8 pól z górami, startem, 2 kupkami złota, 2 spawnerami, 2 wrogami i bossem).
- [ ] Renderer Canvas dla mapy piętra z czytelnymi ikonami/symbolami obiektów i podglądem stanu armii oraz złota w HUD.
- [ ] Poruszanie bohaterem po mapie (BFS omijający góry), zbieranie złota i jednorazowych spawnerów (z losowaniem typu jednostki na start runa).
- [ ] Przechodzenie z mapy do walki po wejściu na wroga i powrót na mapę po zwycięstwie z zachowaniem aktualnego HP jednostek oraz usunięciem pokonanego wroga.

## Etap 4: Pętla Areny i Przystanek
- [ ] Podłączenie ekranu Przystanku po pokonaniu Minibossa na Piętrze 1 i 2 (kupno posiłków z limitem, leczenie za złoto, przejście na kolejne piętro, ewakuacja ze 100% złota).
- [ ] Podłączenie Piętra 3 i Bossa Ostatecznego (z jego pasywną aurą `+10% DMG`).
- [ ] Obsługa pełnego rozliczenia złota: 30% przy śmierci, 100% przy ewakuacji, x2.0 przy wygranej Arenie oraz skalowanie Areny N.

## Etap 5: Zamek (Hub), meta-progresja i lokalny zapis `save.json`
- [ ] Ekran Zamku jako punkt startowy aplikacji: wyświetlanie Skarbca, rozbudowa 4 budynków (Koszary, Tawerna, Kuźnia, Szpital) według kosztów z `docs/BALANCE.md`.
- [ ] Wybór odblokowanego bohatera (Wódz, Bastion, Zielarz) i wybór odblokowanej Areny przed startem runa.
- [ ] Podpięcie wszystkich bonusów z budynków do startowej armii, statystyk jednostek, mocy aur, limitów w Przystanku oraz leczenia po walce.
- [ ] Automatyczny zapis i odczyt postępu Zamku do pliku `save.json` w `app.getPath('userData')` przez IPC (`electron/main.ts` + `electron/preload.ts`) + przycisk „Resetuj zapis” oraz „Wyjdź z gry” w menu Zamku.

## Etap 6: Budowanie instalatora Windows `.exe` i przygotowanie pod GitHub
- [ ] Konfiguracja `electron-builder` w `package.json` dla targetu Windows (`nsis` — instalator z wyborem folderu oraz `portable` — pojedynczy plik `.exe`) ze skryptem `npm run dist:win`.
- [ ] Weryfikacja poprawnego ładowania zasobów w zbudowanej wersji produkcyjnej (brak błędów ścieżek względnych i zapisu `save.json`).
- [ ] Wygenerowanie krótkiego pliku `README.md` z opisem gry, instrukcją uruchomienia (`npm install`, `npm run dev`) oraz budowania instalatora (`npm run dist:win`) gotowego pod publikację na GitHubie.