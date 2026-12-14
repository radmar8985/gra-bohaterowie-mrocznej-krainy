import { HeroDefinition, HeroId } from '../core/types';

export const HERO_AURA_RADIUS_CHEBYSHEV = 2;
export const TAVERN_HERO_HP_BONUS_PER_LEVEL = 15;

export const HERO_DEFINITIONS: Readonly<Record<HeroId, HeroDefinition>> = {
  warlord: {
    id: 'warlord',
    name: 'Wódz',
    code: 'BW',
    color: '#D4A017',
    baseHp: 90,
    baseDmg: 10,
    speed: 2,
    range: 1,
    auraType: 'ally_dmg_bonus',
    auraBaseValue: 0.2,
    auraPerTavernLevel: 0.05,
    auraDescription: '+20% DMG dla sojuszników w aurze (+5% DMG / poziom Tawerny)',
    unlockTavernLevel: 0,
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion',
    code: 'BB',
    color: '#C97A2B',
    baseHp: 120,
    baseDmg: 8,
    speed: 2,
    range: 1,
    auraType: 'ally_max_hp_bonus',
    auraBaseValue: 0.25,
    auraPerTavernLevel: 0.05,
    auraDescription: '+25% Max HP dla sojuszników w aurze (+5% Max HP / poziom Tawerny)',
    unlockTavernLevel: 1,
  },
  herbalist: {
    id: 'herbalist',
    name: 'Zielarz',
    code: 'BZ',
    color: '#2E9E7B',
    baseHp: 100,
    baseDmg: 8,
    speed: 2,
    range: 2,
    auraType: 'ally_turn_heal',
    auraBaseValue: 0.05,
    auraPerTavernLevel: 0.02,
    auraDescription: 'Sojusznicy w aurze leczą 5% Max HP po turze (+2% / poziom Tawerny)',
    unlockTavernLevel: 2,
  },
};

export const HERO_IDS_ORDER: readonly HeroId[] = ['warlord', 'bastion', 'herbalist'];
