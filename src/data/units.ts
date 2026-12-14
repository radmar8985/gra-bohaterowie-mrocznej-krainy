import { UnitDefinition, UnitType } from '../core/types';

export const DISTANCE_METRIC_MANHATTAN = 'manhattan' as const;

export const UNIT_DEFINITIONS: Readonly<Record<UnitType, UnitDefinition>> = {
  dwarf: {
    type: 'dwarf',
    name: 'Krasnolud',
    code: 'K',
    color: '#4A90D9',
    baseHp: 40,
    baseDmg: 10,
    speed: 2,
    range: 1,
    restStopCost: 30,
  },
  elf: {
    type: 'elf',
    name: 'Elf',
    code: 'E',
    color: '#4CAF50',
    baseHp: 20,
    baseDmg: 12,
    speed: 3,
    range: 4,
    restStopCost: 35,
  },
  assassin: {
    type: 'assassin',
    name: 'Asasyn',
    code: 'A',
    color: '#9C27B0',
    baseHp: 24,
    baseDmg: 16,
    speed: 4,
    range: 1,
    restStopCost: 40,
  },
};

export const UNIT_TYPES_ORDER: readonly UnitType[] = ['dwarf', 'elf', 'assassin'];
