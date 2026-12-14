import { ArmyComposition, BuildingDefinition, BuildingId } from '../core/types';

export const MAX_BUILDING_LEVEL = 5;

export const BARRACKS_BASE_REST_STOP_PURCHASE_LIMIT = 2;
export const BARRACKS_PURCHASE_LIMIT_PER_LEVEL = 1;

export const BARRACKS_STARTING_ARMY_BY_LEVEL: readonly [
  ArmyComposition,
  ArmyComposition,
  ArmyComposition,
  ArmyComposition,
  ArmyComposition,
  ArmyComposition,
] = [
  { dwarf: 2, elf: 1, assassin: 0 },
  { dwarf: 2, elf: 1, assassin: 1 },
  { dwarf: 3, elf: 1, assassin: 1 },
  { dwarf: 3, elf: 2, assassin: 1 },
  { dwarf: 3, elf: 2, assassin: 2 },
  { dwarf: 4, elf: 3, assassin: 3 },
];

export const FORGE_DMG_BONUS_PER_LEVEL = 0.08;
export const FORGE_MAX_HP_BONUS_PER_LEVEL = 0.08;

export const HOSPITAL_POST_BATTLE_HEAL_RATIO_PER_LEVEL = 0.1;
export const HOSPITAL_REST_STOP_HEAL_DISCOUNT_PER_LEVEL = 0.12;

export const BUILDING_DEFINITIONS: Readonly<Record<BuildingId, BuildingDefinition>> = {
  barracks: {
    id: 'barracks',
    name: 'Koszary',
    maxLevel: MAX_BUILDING_LEVEL,
    levelCosts: [100, 200, 350, 550, 800],
    description:
      'Zwiększa armię startową oraz podnosi limit kupna jednostek w Przystanku o +1 za poziom.',
  },
  tavern: {
    id: 'tavern',
    name: 'Tawerna',
    maxLevel: MAX_BUILDING_LEVEL,
    levelCosts: [100, 220, 380, 600, 900],
    description:
      'Odblokowuje Bastiona (poz. 1) i Zielarza (poz. 2), wzmacnia aury i daje +15 HP bohaterowi za poziom.',
  },
  forge: {
    id: 'forge',
    name: 'Kuźnia',
    maxLevel: MAX_BUILDING_LEVEL,
    levelCosts: [120, 250, 420, 650, 950],
    description: 'Każdy poziom daje trwałe +8% DMG oraz +8% Max HP wszystkim jednostkom gracza.',
  },
  hospital: {
    id: 'hospital',
    name: 'Szpital',
    maxLevel: MAX_BUILDING_LEVEL,
    levelCosts: [80, 180, 320, 500, 750],
    description:
      'Po wygranej walce leczy 10% Max HP za poziom i obniża koszt leczenia w Przystanku o 12% za poziom.',
  },
};

export const BUILDING_IDS_ORDER: readonly BuildingId[] = [
  'barracks',
  'tavern',
  'forge',
  'hospital',
];
