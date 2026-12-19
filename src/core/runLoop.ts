import {
  BARRACKS_BASE_REST_STOP_PURCHASE_LIMIT,
  BARRACKS_PURCHASE_LIMIT_PER_LEVEL,
  ECONOMY_CONSTANTS,
  HOSPITAL_REST_STOP_HEAL_DISCOUNT_PER_LEVEL,
  UNIT_DEFINITIONS,
} from '../data';
import { addUnitsFromSpawnerToArmy } from './floorMap';
import {
  FloorRunState,
  RestStopState,
  RunOutcomeKind,
  RunSummaryData,
  UnitType,
} from './types';

export function createRestStopState(
  floorNumberCompleted: 1 | 2,
  barracksLevel = 0,
  hospitalLevel = 0
): RestStopState {
  const nextFloorNumber: 2 | 3 = floorNumberCompleted === 1 ? 2 : 3;
  const purchaseLimit =
    BARRACKS_BASE_REST_STOP_PURCHASE_LIMIT +
    Math.max(0, barracksLevel) * BARRACKS_PURCHASE_LIMIT_PER_LEVEL;
  const discountRatio = Math.min(
    0.9,
    Math.max(0, hospitalLevel) * HOSPITAL_REST_STOP_HEAL_DISCOUNT_PER_LEVEL
  );
  const healCost = Math.floor(
    ECONOMY_CONSTANTS.baseRestStopHealCost * (1 - discountRatio)
  );

  return {
    floorNumberCompleted,
    nextFloorNumber,
    purchasesUsed: 0,
    purchaseLimit,
    healCost,
    statusMessage: `Miniboss Piętra ${floorNumberCompleted} pokonany! Przygotuj armię przed Piętrem ${nextFloorNumber} lub ewakuuj się ze 100% złota.`,
  };
}

export function getRemainingRestStopPurchases(restStop: RestStopState): number {
  return Math.max(0, restStop.purchaseLimit - restStop.purchasesUsed);
}

export function canHealPartyAtRestStop(floorState: FloorRunState): boolean {
  if (floorState.hero.currentHp < floorState.hero.maxHp) {
    return true;
  }
  return floorState.army.some((stack) => stack.currentHp < stack.maxHp);
}

export interface RestStopActionResult {
  readonly floorState: FloorRunState;
  readonly restStop: RestStopState;
  readonly succeeded: boolean;
}

export function buyUnitAtRestStop(
  floorState: FloorRunState,
  restStop: RestStopState,
  unitType: UnitType
): RestStopActionResult {
  const unitDef = UNIT_DEFINITIONS[unitType];
  const remainingPurchases = getRemainingRestStopPurchases(restStop);

  if (remainingPurchases <= 0) {
    return {
      floorState,
      restStop: {
        ...restStop,
        statusMessage: 'Wykorzystano cały limit zakupów na tym Przystanku.',
      },
      succeeded: false,
    };
  }

  if (floorState.backpackGold < unitDef.restStopCost) {
    return {
      floorState,
      restStop: {
        ...restStop,
        statusMessage: `Za mało złota w plecaku na zakup: ${unitDef.name} (${unitDef.restStopCost} złota).`,
      },
      succeeded: false,
    };
  }

  const nextArmy = addUnitsFromSpawnerToArmy(floorState.army, unitType, 1);
  const nextBackpackGold = floorState.backpackGold - unitDef.restStopCost;
  const nextPurchasesUsed = restStop.purchasesUsed + 1;
  const nextRemaining = Math.max(0, restStop.purchaseLimit - nextPurchasesUsed);

  return {
    floorState: {
      ...floorState,
      army: nextArmy,
      backpackGold: nextBackpackGold,
    },
    restStop: {
      ...restStop,
      purchasesUsed: nextPurchasesUsed,
      statusMessage: `Zwerbowano +1 ${unitDef.name} (+${unitDef.baseHp} HP) za ${unitDef.restStopCost} złota. Pozostały limit zakupów: ${nextRemaining}.`,
    },
    succeeded: true,
  };
}

export function healPartyAtRestStop(
  floorState: FloorRunState,
  restStop: RestStopState
): RestStopActionResult {
  if (!canHealPartyAtRestStop(floorState)) {
    return {
      floorState,
      restStop: {
        ...restStop,
        statusMessage: 'Bohater i wszystkie oddziały mają już pełne HP.',
      },
      succeeded: false,
    };
  }

  if (floorState.backpackGold < restStop.healCost) {
    return {
      floorState,
      restStop: {
        ...restStop,
        statusMessage: `Za mało złota w plecaku na leczenie armii (${restStop.healCost} złota).`,
      },
      succeeded: false,
    };
  }

  const healedArmy = floorState.army.map((stack) => ({
    ...stack,
    currentHp: stack.maxHp,
  }));

  return {
    floorState: {
      ...floorState,
      hero: {
        ...floorState.hero,
        currentHp: floorState.hero.maxHp,
      },
      army: healedArmy,
      backpackGold: floorState.backpackGold - restStop.healCost,
    },
    restStop: {
      ...restStop,
      statusMessage: `Uleczono całą armię i bohatera do pełnego HP za ${restStop.healCost} złota.`,
    },
    succeeded: true,
  };
}

export interface BuildRunSummaryOptions {
  readonly outcome: RunOutcomeKind;
  readonly floorState: FloorRunState;
  readonly vaultGoldBefore: number;
  readonly finalBossRewardGold?: number | null;
  readonly defeatEncounterLabel?: string | null;
}

export function buildRunSummary(options: BuildRunSummaryOptions): RunSummaryData {
  const baseBackpackGold = options.floorState.backpackGold;

  if (options.outcome === 'victory') {
    const goldMultiplier = ECONOMY_CONSTANTS.victoryGoldMultiplier;
    const transferredGold = Math.round(baseBackpackGold * goldMultiplier);
    const bonusGold = transferredGold - baseBackpackGold;

    return {
      outcome: 'victory',
      arenaNumber: options.floorState.arenaNumber,
      reachedFloor: options.floorState.floorNumber,
      heroId: options.floorState.hero.heroId,
      baseBackpackGold,
      goldMultiplier,
      bonusGold,
      transferredGold,
      lostGold: 0,
      vaultGoldBefore: options.vaultGoldBefore,
      vaultGoldAfter: options.vaultGoldBefore + transferredGold,
      unlockedNextArenaNumber: options.floorState.arenaNumber + 1,
      finalBossRewardGold: options.finalBossRewardGold ?? null,
      defeatEncounterLabel: null,
    };
  }

  if (options.outcome === 'evacuation') {
    const goldMultiplier = ECONOMY_CONSTANTS.evacuationGoldRetentionRatio;
    const transferredGold = Math.round(baseBackpackGold * goldMultiplier);

    return {
      outcome: 'evacuation',
      arenaNumber: options.floorState.arenaNumber,
      reachedFloor: options.floorState.floorNumber,
      heroId: options.floorState.hero.heroId,
      baseBackpackGold,
      goldMultiplier,
      bonusGold: 0,
      transferredGold,
      lostGold: 0,
      vaultGoldBefore: options.vaultGoldBefore,
      vaultGoldAfter: options.vaultGoldBefore + transferredGold,
      unlockedNextArenaNumber: null,
      finalBossRewardGold: null,
      defeatEncounterLabel: null,
    };
  }

  const goldMultiplier = ECONOMY_CONSTANTS.deathGoldRetentionRatio;
  const transferredGold = Math.floor(baseBackpackGold * goldMultiplier);
  const lostGold = Math.max(0, baseBackpackGold - transferredGold);

  return {
    outcome: 'defeat',
    arenaNumber: options.floorState.arenaNumber,
    reachedFloor: options.floorState.floorNumber,
    heroId: options.floorState.hero.heroId,
    baseBackpackGold,
    goldMultiplier,
    bonusGold: 0,
    transferredGold,
    lostGold,
    vaultGoldBefore: options.vaultGoldBefore,
    vaultGoldAfter: options.vaultGoldBefore + transferredGold,
    unlockedNextArenaNumber: null,
    finalBossRewardGold: null,
    defeatEncounterLabel: options.defeatEncounterLabel ?? null,
  };
}
