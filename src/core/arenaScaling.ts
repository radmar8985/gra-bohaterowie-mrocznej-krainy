import { ARENA_1_FLOORS, ARENA_SCALING_CONSTANTS } from '../data';
import { EnemyEncounterSpec, FloorBalanceSpec, FloorNumber } from './types';

function scaleEnemyEncounterForArena(
  encounter: EnemyEncounterSpec,
  arenaNumber: number
): EnemyEncounterSpec {
  const arenaStep = Math.max(0, arenaNumber - 1);
  if (arenaStep === 0) {
    return encounter;
  }

  const heroStatMultiplier =
    1 + ARENA_SCALING_CONSTANTS.enemyHeroStatMultiplierPerArenaStep * arenaStep;
  const stackCountBonus =
    ARENA_SCALING_CONSTANTS.enemyStackCountBonusPerArenaStep * arenaStep;
  const goldMultiplier =
    1 + ARENA_SCALING_CONSTANTS.goldRewardMultiplierPerArenaStep * arenaStep;

  return {
    ...encounter,
    hero: {
      ...encounter.hero,
      hp: Math.round(encounter.hero.hp * heroStatMultiplier),
      dmg: Math.round(encounter.hero.dmg * heroStatMultiplier),
    },
    units: encounter.units.map((unitStack) => ({
      unitType: unitStack.unitType,
      count: unitStack.count + stackCountBonus,
    })),
    goldReward: Math.round(encounter.goldReward * goldMultiplier),
  };
}

export function getScaledFloorBalance(
  floorNumber: FloorNumber,
  arenaNumber: number
): FloorBalanceSpec {
  const normalizedArena = Math.max(1, Math.floor(arenaNumber));
  const baseFloor = ARENA_1_FLOORS[floorNumber - 1];
  const arenaStep = normalizedArena - 1;

  if (arenaStep === 0) {
    return baseFloor;
  }

  const goldMultiplier =
    1 + ARENA_SCALING_CONSTANTS.goldRewardMultiplierPerArenaStep * arenaStep;

  return {
    floorNumber: baseFloor.floorNumber,
    goldPileCount: baseFloor.goldPileCount,
    goldPerPile: Math.round(baseFloor.goldPerPile * goldMultiplier),
    spawnerCount: baseFloor.spawnerCount,
    unitsPerSpawner: baseFloor.unitsPerSpawner,
    regularEnemies: [
      scaleEnemyEncounterForArena(baseFloor.regularEnemies[0], normalizedArena),
      scaleEnemyEncounterForArena(baseFloor.regularEnemies[1], normalizedArena),
    ],
    boss: scaleEnemyEncounterForArena(baseFloor.boss, normalizedArena),
  };
}
