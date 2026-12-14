export interface EconomyConstants {
  readonly baseRestStopHealCost: number;
  readonly deathGoldRetentionRatio: number;
  readonly evacuationGoldRetentionRatio: number;
  readonly victoryGoldMultiplier: number;
}

export const ECONOMY_CONSTANTS: EconomyConstants = {
  baseRestStopHealCost: 40,
  deathGoldRetentionRatio: 0.3,
  evacuationGoldRetentionRatio: 1.0,
  victoryGoldMultiplier: 2.0,
};
