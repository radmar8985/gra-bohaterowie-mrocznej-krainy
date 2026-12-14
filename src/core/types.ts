export type UnitType = 'dwarf' | 'elf' | 'assassin';

export type UnitBoardCode = 'K' | 'E' | 'A';

export type HeroId = 'warlord' | 'bastion' | 'herbalist';

export type HeroBoardCode = 'BW' | 'BB' | 'BZ';

export type HeroAuraType = 'ally_dmg_bonus' | 'ally_max_hp_bonus' | 'ally_turn_heal';

export type BuildingId = 'barracks' | 'tavern' | 'forge' | 'hospital';

export type BattleSide = 'player' | 'enemy';

export type BattlePhase = 'deployment' | 'combat';

export interface GridPosition {
  readonly x: number;
  readonly y: number;
}

export interface UnitDefinition {
  readonly type: UnitType;
  readonly name: string;
  readonly code: UnitBoardCode;
  readonly color: string;
  readonly baseHp: number;
  readonly baseDmg: number;
  readonly speed: number;
  readonly range: number;
  readonly restStopCost: number;
}

export interface HeroDefinition {
  readonly id: HeroId;
  readonly name: string;
  readonly code: HeroBoardCode;
  readonly color: string;
  readonly baseHp: number;
  readonly baseDmg: number;
  readonly speed: number;
  readonly range: number;
  readonly auraType: HeroAuraType;
  readonly auraBaseValue: number;
  readonly auraPerTavernLevel: number;
  readonly auraDescription: string;
  readonly unlockTavernLevel: number;
}

export interface ArmyComposition {
  readonly dwarf: number;
  readonly elf: number;
  readonly assassin: number;
}

export interface BuildingDefinition {
  readonly id: BuildingId;
  readonly name: string;
  readonly maxLevel: number;
  readonly levelCosts: readonly [number, number, number, number, number];
  readonly description: string;
}

export interface EnemyUnitStackSpec {
  readonly unitType: UnitType;
  readonly count: number;
}

export interface EnemyHeroSpec {
  readonly name: string;
  readonly code: string;
  readonly hp: number;
  readonly dmg: number;
  readonly speed: number;
  readonly range: number;
  readonly auraDmgBonus: number;
}

export interface EnemyEncounterSpec {
  readonly id: string;
  readonly label: string;
  readonly isBoss: boolean;
  readonly isFinalBoss: boolean;
  readonly hero: EnemyHeroSpec;
  readonly units: readonly EnemyUnitStackSpec[];
  readonly goldReward: number;
}

export interface FloorBalanceSpec {
  readonly floorNumber: 1 | 2 | 3;
  readonly goldPileCount: number;
  readonly goldPerPile: number;
  readonly spawnerCount: number;
  readonly unitsPerSpawner: number;
  readonly regularEnemies: readonly [EnemyEncounterSpec, EnemyEncounterSpec];
  readonly boss: EnemyEncounterSpec;
}

export interface BoardPiece {
  readonly id: string;
  readonly side: BattleSide;
  readonly kind: 'hero' | 'unit';
  readonly unitType: UnitType | null;
  readonly heroId: HeroId | null;
  readonly name: string;
  readonly code: string;
  readonly label: string;
  readonly color: string;
  readonly count: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly dmg: number;
  readonly speed: number;
  readonly range: number;
  readonly position: GridPosition;
}

export interface BattleState {
  readonly gridSize: number;
  readonly phase: BattlePhase;
  readonly encounterTitle: string;
  readonly pieces: readonly BoardPiece[];
  readonly selectedPieceId: string | null;
  readonly statusMessage: string;
}
