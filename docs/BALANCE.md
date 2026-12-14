# Tabela balansu (Wersja Beta)

## 1. Jednostki
Wszystkie odległości ruchu i ataku liczone są w metryce Manhattan (`|x1 - x2| + |y1 - y2|`).

| Typ | Kod na planszy | Kolor | Bazowe HP | Bazowe DMG | Ruch (`speed`) | Zasięg (`range`) | Cena +1 w Przystanku |
|---|---|---|---|---|---|---|---|
| Krasnolud | `K` | `#4A90D9` | 40 | 10 | 2 | 1 | 30 złota |
| Elf | `E` | `#4CAF50` | 20 | 12 | 3 | 4 | 35 złota |
| Asasyn | `A` | `#9C27B0` | 24 | 16 | 4 | 1 | 40 złota |

## 2. Bohaterowie gracza
Aura obejmuje obszar 5x5 wokół bohatera (metryka Czebyszewa: `max(|x1 - x2|, |y1 - y2|) <= 2`).

| Bohater | Kod | Bazowe HP | Bazowe DMG | Ruch | Zasięg | Pasywna aura (Poz. 0 Tawerny) | Skalowanie z Tawerną |
|---|---|---|---|---|---|---|---|
| Wódz | `BW` | 90 | 10 | 2 | 1 | `+20% DMG` dla sojuszników w aurze | `+5% DMG` / poziom |
| Bastion | `BB` | 120 | 8 | 2 | 1 | `+25% Max HP` dla sojuszników w aurze | `+5% Max HP` / poziom |
| Zielarz | `BZ` | 100 | 8 | 2 | 2 | Sojusznicy w aurze leczą `5% Max HP` po każdej turze gracza | `+2% leczenia` / poziom |

Każdy poziom Tawerny daje dodatkowo `+15` bazowego HP wybranemu bohaterowi.

## 3. Budynki w Zamku (Meta-progresja)
Maksymalny poziom każdego budynku w wersji Beta to `5`.

| Budynek | Koszty poziomów (1 / 2 / 3 / 4 / 5) | Efekt |
|---|---|---|
| **Koszary** | 100 / 200 / 350 / 550 / 800 | Poz. 0 start: `Krasnolud x2`, `Elf x1`. Poz. 1: dodaje `Asasyn x1`. Poz. 2: `+1 Krasnolud`. Poz. 3: `+1 Elf`. Poz. 4: `+1 Asasyn`. Poz. 5: `+1` do wszystkich trzech typów. Dodatkowo każdy poziom zwiększa limit kupna jednostek na 1 Przystanku o `+1` (baza: 2 zakupy). |
| **Tawerna** | 100 / 220 / 380 / 600 / 900 | Poz. 0: odblokowany tylko `Wódz`. Poz. 1: odblokowuje `Bastiona`. Poz. 2: odblokowuje `Zielarza`. Każdy poziom wzmacnia aury i daje `+15 HP` bohaterowi. |
| **Kuźnia** | 120 / 250 / 420 / 650 / 950 | Każdy poziom daje trwałe `+8% DMG` oraz `+8% Max HP` wszystkim jednostkom gracza. |
| **Szpital** | 80 / 180 / 320 / 500 / 750 | Po każdej wygranej walce żywe jednostki i bohater automatycznie odzyskują `10% * poziom` Max HP. Koszt leczenia w Przystanku spada o `12% * poziom`. |

## 4. Ekonomia Przystanku i runa
- **Leczenie w Przystanku:** pełne uleczenie całej armii i bohatera kosztuje bazowo `40` złota (pomniejszane przez zniżkę ze Szpitala; zaokrąglane w dół).
- **Śmierć bohatera:** gracz zachowuje `30%` Złota w plecaku (zaokrąglone w dół), reszta przepada.
- **Ewakuacja w Przystanku:** gracz zachowuje `100%` Złota w plecaku.
- **Wygrana na Piętrze 3:** Złoto w plecaku mnożone przez `2.0` i przelewane do Skarbca.

## 5. Struktura Areny 1 (Wartości bazowe)

### Piętro 1
- **Kupki złota:** 2 sztuki po `25` złota
- **Spawnery:** 2 sztuki (każdy daje `+1` do losowego typu jednostki)
- **Zwykli wrogowie (2 oddziały):**
  - Wróg 1A: Władca (HP 60, DMG 6, speed 2, range 1) + `Krasnolud x1` + `Elf x1`. Nagroda: `40` złota.
  - Wróg 1B: Władca (HP 65, DMG 7, speed 2, range 1) + `Krasnolud x2`. Nagroda: `45` złota.
- **Miniboss Piętra 1:** Dowódca (HP 110, DMG 10, speed 2, range 1) + `Krasnolud x2` + `Elf x2` + `Asasyn x1`. Nagroda: `80` złota.

### Piętro 2
- **Kupki złota:** 2 sztuki po `40` złota
- **Spawnery:** 2 sztuki (każdy daje `+2` do losowego typu jednostki)
- **Zwykli wrogowie (2 oddziały):**
  - Wróg 2A: Władca (HP 85, DMG 8, speed 2, range 1) + `Krasnolud x2` + `Asasyn x2`. Nagroda: `60` złota.
  - Wróg 2B: Władca (HP 90, DMG 9, speed 2, range 1) + `Elf x3` + `Krasnolud x1`. Nagroda: `65` złota.
- **Miniboss Piętra 2:** Generał (HP 150, DMG 12, speed 2, range 1) + `Krasnolud x3` + `Elf x2` + `Asasyn x2`. Nagroda: `120` złota.

### Piętro 3
- **Kupki złota:** 2 sztuki po `60` złota
- **Spawnery:** 2 sztuki (każdy daje `+2` do losowego typu jednostki)
- **Zwykli wrogowie (2 oddziały):**
  - Wróg 3A: Władca (HP 110, DMG 10, speed 2, range 1) + `Krasnolud x3` + `Elf x2` + `Asasyn x1`. Nagroda: `85` złota.
  - Wróg 3B: Władca (HP 115, DMG 11, speed 2, range 1) + `Krasnolud x2` + `Asasyn x3`. Nagroda: `90` złota.
- **Boss Ostateczny:** Arcywróg (HP 220, DMG 16, speed 2, range 2, aura `+10% DMG` dla własnych jednostek) + `Krasnolud x4` + `Elf x3` + `Asasyn x3`. Nagroda: `200` złota.

## 6. Skalowanie kolejnych Aren (Arena N >= 1)
Dla Areny o numerze `N`:
- HP i DMG wrogiego bohatera: `baza * (1 + 0.35 * (N - 1))`
- Liczebność każdego staku wroga: `baza + (N - 1)`
- Wszystkie nagrody w złocie (kupki i walki): `baza * (1 + 0.5 * (N - 1))`