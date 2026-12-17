import { FloorMapTemplate } from '../core/types';

export const FLOOR_MAP_WIDTH = 12;
export const FLOOR_MAP_HEIGHT = 8;

export const FLOOR_MAP_TEMPLATES: readonly [
  FloorMapTemplate,
  FloorMapTemplate,
  FloorMapTemplate,
] = [
  {
    floorNumber: 1,
    name: 'Przełęcz Cieni',
    width: FLOOR_MAP_WIDTH,
    height: FLOOR_MAP_HEIGHT,
    rows: [
      '############',
      '#U..A..G#.X#',
      '#.###.#.#..#',
      '#..##.#.##B#',
      '##..G#...#.#',
      '#..###.#...#',
      '#S..#U..####',
      '############',
    ],
  },
  {
    floorNumber: 2,
    name: 'Rozwidlenie Popiołów',
    width: FLOOR_MAP_WIDTH,
    height: FLOOR_MAP_HEIGHT,
    rows: [
      '############',
      '#S..#G...U##',
      '###.#.######',
      '#U..A..#...#',
      '#.####.B.#.#',
      '#..G#..###.#',
      '#####...#X.#',
      '############',
    ],
  },
  {
    floorNumber: 3,
    name: 'Cytadela Arcywroga',
    width: FLOOR_MAP_WIDTH,
    height: FLOOR_MAP_HEIGHT,
    rows: [
      '############',
      '#G..#..B...#',
      '###....###.#',
      '#U#.####X..#',
      '#...########',
      '###A####G..#',
      '#.....U...S#',
      '############',
    ],
  },
];
