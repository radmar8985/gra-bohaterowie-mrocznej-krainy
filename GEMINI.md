# Instrukcje projektu dla agenta AI

## Cel projektu
Turowa gra strategiczna roguelite 2D jako aplikacja desktopowa (Windows `.exe`): połączenie eksploracji mapy (w stylu HoMM), progresji pięter (w stylu The Binding of Isaac) i walki taktycznej na siatce 8x8 z warunkiem wygranej z szachów (zabij wrogiego bohatera).

## Stack technologiczny
- **Aplikacja desktopowa:** Electron (bezpieczna konfiguracja: `contextIsolation: true`, `nodeIntegration: false`, komunikacja przez `preload.ts` i IPC)
- **Język:** TypeScript (tryb strict)
- **Bundler:** Vite
- **Renderowanie plansz:** HTML5 Canvas 2D (siatka walki 8x8 oraz mapa piętra)
- **Interfejs i ekrany:** czysty HTML + CSS (Zamek, wybór bohatera, Przystanek, HUD walki, ekrany końca gry)
- **Zapis stanu:** lokalny plik `save.json` w katalogu `app.getPath('userData')` obsługiwany przez proces główny Electrona (IPC)
- **Pakowanie do `.exe`:** `electron-builder` (docelowo instalator Windows NSIS oraz plik `.exe`)
- **Zakazane zależności:** nie instaluj Reacta, Phasera ani żadnych ciężkich silników gier

## Architektura katalogów
Zachowuj ścisły rozdział logiki od warstwy wizualnej i warstwy desktopowej:
- `electron/` — kod procesu głównego Electrona (`main.ts`, `preload.ts`): tworzenie okna 1280x720, odczyt/zapis pliku `save.json` przez IPC.
- `src/core/` — czysta logika gry (stan runa, silnik walki, AI, ekonomia, typy). Pliki w tym folderze NIE mogą importować `document`, `window`, Canvas ani modułów Node/Electron.
- `src/data/` — stałe konfiguracyjne i tabele balansu przepisane dokładnie z `docs/BALANCE.md`.
- `src/render/` — renderery HTML5 Canvas (rysowanie mapy piętra i siatki walki 8x8 prostymi figurami geometrycznymi).
- `src/ui/` — kontrolery DOM (Zamek, Przystanek, HUD, obsługa kliknięć i przełączania ekranów).
- `src/main.ts` — punkt startowy łączący stan gry, renderery, UI oraz mostek zapisu (`window.gameApi`).

## Zasady pisania kodu i repozytorium GitHub
- **Nie dodawaj żadnych komentarzy w kodzie źródłowym.** Pisz kod czytelny sam w sobie dzięki jasnym nazwom zmiennych, typów i małych funkcji.
- Używaj ścisłego typowania TypeScript (bez `any`).
- Stosuj wyłącznie grafikę tymczasową (placeholders): kolorowe kwadraty, koła, trójkąty, wyraźne etykiety tekstowe (np. `K3`, `E2`, `A1`, `B`) oraz paski HP. Nie generuj plików graficznych ani dźwiękowych.
- Wszystkie teksty widoczne dla gracza w interfejsie pisz po polsku.
- Utrzymuj aktualny plik `.gitignore` (musi ignorować `node_modules/`, `dist/`, `dist-electron/`, `release/`, pliki logów i tymczasowe zapisy), aby repozytorium było zawsze gotowe do wysłania na GitHub.

## Zasady pracy i weryfikacji
1. Przed rozpoczęciem pracy zawsze przeczytaj `docs/GDD.md`, `docs/BALANCE.md` oraz `docs/ROADMAP.md`.
2. Realizuj wyłącznie jeden, wskazany etap z `docs/ROADMAP.md`. Nie implementuj mechanik z kolejnych etapów na zapas.
3. Po każdej wprowadzonej zmianie zawsze uruchom `npm run verify` (`tsc --noEmit && npm run build && npm run smoke`) i napraw wszystkie błędy — zarówno kompilacji, jak i smoke-testu uruchomieniowego Electrona — przed zakończeniem zadania.
4. Po pomyślnym przejściu `npm run verify` zaktualizuj status ukończonych podpunktów (`[x]`) w `docs/ROADMAP.md`.