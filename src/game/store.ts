import { newMagazines } from './magazine';
import type { CoastalScope, FinaleState, RelicId, SkyCombo, ZiplineId } from './worldActivities';
import * as THREE from 'three';
import { AIM_MODES, RETICLES, type AimMode, type Reticle } from './aim';
import type { LobbyFocusId, LobbyTabId, LobbyThemeId } from './lobbyThemes';
import { getTravelHeight, type RouletteOutcome, type VehicleMode, type AmusementRideId } from './worldMath';
import type { Discovery, PostcardId, Prize } from './quirky';
import type { Tumble } from './motion';
import { grandPrixGates } from './grandPrix';
import type { VehicleSweep } from './vehicleContact';

export type GamePlayMode = 'FREE_ROAM' | 'BATTLE_ROYALE' | 'GRAND_PRIX' | 'WORLD_TOUR';

export type WeaponId = 'AR' | 'SHOTGUN' | 'SNIPER' | 'MINIGUN' | 'RPG';

export type CharacterArchetype =
  | 'CHLOE_REED_BASE'
  | 'CHLOE_REED_CLUB'
  | 'LOLA_QUINN_BASE'
  | 'LOLA_QUINN_STREET'
  | 'MARCUS_VANCE'
  | 'LIAM_STERLING'
  | 'TRIPO_NIKE_BRUNETTE'
  | 'TRIPO_NIKE_BLONDE'
  | 'TRIPO_NIKE_BRUNETTE_MOTO'
  | 'TRIPO_NIKE_BLONDE_VARSITY'
  | 'TRIPO_SPIDER_BLONDE'
  | 'TRIPO_SANTA_BLONDE'
  | 'TRIPO_SANTA_BRUNETTE'
  | 'TRIPO_CYBER_PINK'
  | 'TRIPO_CYBER_SILVER_GIRL'
  | 'TRIPO_RIVIERA_GOLD_GIRL'
  | 'TRIPO_TACTICAL_BLONDE'
  | 'TRIPO_TACTICAL_REDHEAD'
  | 'TRIPO_ROBOT_TITANIUM'
  | 'TRIPO_ROBOT_OBSIDIAN_GOLD'
  | 'CIVILIAN_MAN'
  | 'CIVILIAN_WOMAN'
  | 'COAST_NAVIGATOR'
  | 'RESCUE_PILOT'
  | 'XBOT_CYBER'
  | 'HIGH_ROLLER_VIP'
  | 'COMMANDER_OPS'
  | 'SPEC_OPS_MEDIC'
  | 'RPM_CUSTOM'
  | 'MICHELLE_VIP'
  | 'VANGUARD_SOLDIER';
export const COASTAL_CHARACTERS = {
  CHLOE_REED_BASE: { label: 'Chloe Reed · Nike Pro', url: '/models/characters/chloe-reed-v31-base.glb', height: 1.72 },
  CHLOE_REED_CLUB: { label: 'Chloe Reed · Emerald Club', url: '/models/characters/chloe-reed-v31-club.glb', height: 1.72 },
  LOLA_QUINN_BASE: { label: 'Lola Quinn · Nike Pro', url: '/models/characters/lola-quinn-v31-base.glb', height: 1.72 },
  LOLA_QUINN_STREET: { label: 'Lola Quinn · Bomber Street', url: '/models/characters/lola-quinn-v31-street.glb', height: 1.72 },
  MARCUS_VANCE: { label: 'Marcus Vance', url: '/models/characters/marcus-vance-v31.glb', height: 1.83 },
  LIAM_STERLING: { label: 'Liam Sterling', url: '/models/characters/liam-sterling-v31.glb', height: 1.84 },
  TRIPO_NIKE_BRUNETTE: { label: 'Lola Quinn · Sport Legacy', url: '/models/characters/tripo-nike-brunette.glb', height: 1.72 },
  TRIPO_NIKE_BLONDE: { label: 'Chloe Reed · Sport Legacy', url: '/models/characters/tripo-nike-blonde.glb', height: 1.72 },
  TRIPO_NIKE_BRUNETTE_MOTO: { label: 'Lola Quinn · Moto Leather', url: '/models/characters/tripo-nike-brunette-moto.glb', height: 1.72 },
  TRIPO_NIKE_BLONDE_VARSITY: { label: 'Chloe Reed · Varsity', url: '/models/characters/tripo-nike-blonde-varsity.glb', height: 1.72 },
  TRIPO_RIVIERA_GOLD_GIRL: { label: 'Sienna Laurent', url: '/models/characters/tripo-riviera-gold-girl.glb', height: 1.72 },
  TRIPO_CYBER_PINK: { label: 'Nova Sato', url: '/models/characters/tripo-cyber-pink.glb', height: 1.72 },
  TRIPO_CYBER_SILVER_GIRL: { label: 'Aria Voss', url: '/models/characters/tripo-cyber-silver-girl.glb', height: 1.72 },
  TRIPO_SPIDER_BLONDE: { label: 'Chloe Reed · Silver Spider', url: '/models/characters/tripo-spider-blonde.glb', height: 1.72 },
  TRIPO_TACTICAL_BLONDE: { label: 'Freya Lind', url: '/models/characters/tripo-tactical-blonde.glb', height: 1.73 },
  TRIPO_TACTICAL_REDHEAD: { label: 'Scarlet Hayes', url: '/models/characters/tripo-tactical-redhead.glb', height: 1.73 },
  TRIPO_SANTA_BLONDE: { label: 'Chloe Reed · Holiday Velvet', url: '/models/characters/tripo-santa-blonde.glb', height: 1.72 },
  TRIPO_SANTA_BRUNETTE: { label: 'Lola Quinn · Holiday Velvet', url: '/models/characters/tripo-santa-brunette.glb', height: 1.72 },
  TRIPO_ROBOT_TITANIUM: { label: 'Aegis-7 · Titanium Bot', url: '/models/characters/tripo-robot-titanium.glb', height: 1.82 },
  TRIPO_ROBOT_OBSIDIAN_GOLD: { label: 'Solstice-IX · Gold Bot', url: '/models/characters/tripo-robot-obsidian-gold.glb', height: 1.82 },
  XBOT_CYBER: { label: 'Apex Android', url: '/models/xbot.glb', height: 1.82 },
  HIGH_ROLLER_VIP: { label: 'Executive VIP', url: '/models/human_high_roller.glb', height: 1.8 },
  COMMANDER_OPS: { label: 'Harbor Commander', url: '/models/human_commander.glb', height: 1.82 },
  SPEC_OPS_MEDIC: { label: 'Field Medic', url: '/models/human_medic.glb', height: 1.8 },
  RESCUE_PILOT: { label: 'Rescue Pilot', url: '/models/characters/coastal-rescue-pilot.glb', height: 1.86 },
  COAST_NAVIGATOR: { label: 'Harbor Navigator', url: '/models/characters/harbor-navigator.glb', height: 1.76 },
  CIVILIAN_MAN: { label: 'Quay Resident', url: '/models/characters/quaternius-man.glb', height: 1.76 },
  CIVILIAN_WOMAN: { label: 'Harbor Resident', url: '/models/characters/quaternius-woman-casual.glb', height: 1.68 },
} as const satisfies Partial<Record<CharacterArchetype, { label: string; url: string; height: number }>>;

export interface HeroEntry {
  heroId: string;
  name: string;
  gender: 'female' | 'male' | 'robot';
  tag: string;
  costumes: { archetype: CharacterArchetype; label: string; supportsKitTint?: boolean }[];
}

export const HERO_ROSTER: HeroEntry[] = [
  {
    heroId: 'CHLOE_REED',
    name: 'Chloe Reed',
    gender: 'female',
    tag: 'Flagship v3.1',
    costumes: [
      { archetype: 'CHLOE_REED_BASE', label: 'Nike Pro Base', supportsKitTint: true },
      { archetype: 'CHLOE_REED_CLUB', label: 'Emerald Club' },
      { archetype: 'TRIPO_SPIDER_BLONDE', label: 'Silver Spider' },
      { archetype: 'TRIPO_NIKE_BLONDE_VARSITY', label: 'Varsity Sport' },
      { archetype: 'TRIPO_SANTA_BLONDE', label: 'Holiday Velvet' },
    ],
  },
  {
    heroId: 'LOLA_QUINN',
    name: 'Lola Quinn',
    gender: 'female',
    tag: 'Flagship v3.1',
    costumes: [
      { archetype: 'LOLA_QUINN_BASE', label: 'Nike Pro Base', supportsKitTint: true },
      { archetype: 'LOLA_QUINN_STREET', label: 'Bomber Street' },
      { archetype: 'TRIPO_NIKE_BRUNETTE_MOTO', label: 'Moto Leather' },
      { archetype: 'TRIPO_SANTA_BRUNETTE', label: 'Holiday Velvet' },
    ],
  },
  {
    heroId: 'MARCUS_VANCE',
    name: 'Marcus Vance',
    gender: 'male',
    tag: 'Boy Hero · v3.1',
    costumes: [{ archetype: 'MARCUS_VANCE', label: 'Athletic Tech' }],
  },
  {
    heroId: 'LIAM_STERLING',
    name: 'Liam Sterling',
    gender: 'male',
    tag: 'Boy Hero · v3.1',
    costumes: [{ archetype: 'LIAM_STERLING', label: 'Riviera Linen' }],
  },
  {
    heroId: 'SIENNA_LAURENT',
    name: 'Sienna Laurent',
    gender: 'female',
    tag: 'Riviera',
    costumes: [{ archetype: 'TRIPO_RIVIERA_GOLD_GIRL', label: 'Golden Coast' }],
  },
  {
    heroId: 'NOVA_SATO',
    name: 'Nova Sato',
    gender: 'female',
    tag: 'Cyber',
    costumes: [{ archetype: 'TRIPO_CYBER_PINK', label: 'Neon Ops' }],
  },
  {
    heroId: 'ARIA_VOSS',
    name: 'Aria Voss',
    gender: 'female',
    tag: 'Chrome',
    costumes: [{ archetype: 'TRIPO_CYBER_SILVER_GIRL', label: 'Silver Pulse' }],
  },
  {
    heroId: 'FREYA_LIND',
    name: 'Freya Lind',
    gender: 'female',
    tag: 'Tactical',
    costumes: [{ archetype: 'TRIPO_TACTICAL_BLONDE', label: 'Field Striker' }],
  },
  {
    heroId: 'SCARLET_HAYES',
    name: 'Scarlet Hayes',
    gender: 'female',
    tag: 'Tactical',
    costumes: [{ archetype: 'TRIPO_TACTICAL_REDHEAD', label: 'Shadow Ops' }],
  },
  {
    heroId: 'AEGIS_7',
    name: 'Aegis-7',
    gender: 'robot',
    tag: 'Robotics',
    costumes: [{ archetype: 'TRIPO_ROBOT_TITANIUM', label: 'Titanium Unit' }],
  },
  {
    heroId: 'SOLSTICE_IX',
    name: 'Solstice-IX',
    gender: 'robot',
    tag: 'Robotics',
    costumes: [{ archetype: 'TRIPO_ROBOT_OBSIDIAN_GOLD', label: 'Obsidian Gold' }],
  },
  {
    heroId: 'APEX_ANDROID',
    name: 'Apex Android',
    gender: 'robot',
    tag: 'Robotics',
    costumes: [{ archetype: 'XBOT_CYBER', label: 'Cyber Chassis' }],
  },
  {
    heroId: 'COMMANDER_OPS',
    name: 'Harbor Commander',
    gender: 'male',
    tag: 'Harbor Crew',
    costumes: [{ archetype: 'COMMANDER_OPS', label: 'Command Kit' }],
  },
  {
    heroId: 'RESCUE_PILOT',
    name: 'Rescue Pilot',
    gender: 'male',
    tag: 'Harbor Crew',
    costumes: [{ archetype: 'RESCUE_PILOT', label: 'Flight Suit' }],
  },
  {
    heroId: 'HIGH_ROLLER_VIP',
    name: 'Executive VIP',
    gender: 'male',
    tag: 'Harbor Crew',
    costumes: [{ archetype: 'HIGH_ROLLER_VIP', label: 'Riviera Suit' }],
  },
  {
    heroId: 'RPM_CUSTOM',
    name: 'City Runner',
    gender: 'male',
    tag: 'Custom Studio',
    costumes: [{ archetype: 'RPM_CUSTOM', label: 'Tailored Studio' }],
  },
  {
    heroId: 'MICHELLE_VIP',
    name: 'Michelle',
    gender: 'female',
    tag: 'Pavilion VIP',
    costumes: [{ archetype: 'MICHELLE_VIP', label: 'Samba VIP' }],
  },
  {
    heroId: 'VANGUARD_SOLDIER',
    name: 'Vanguard',
    gender: 'male',
    tag: 'Tactical',
    costumes: [{ archetype: 'VANGUARD_SOLDIER', label: 'Vanguard Ops' }],
  },
];

export const KIT_COLORWAYS: { name: string; hex: string }[] = [
  { name: 'Classic White', hex: '#ffffff' },
  { name: 'Obsidian', hex: '#1e293b' },
  { name: 'Crimson', hex: '#dc2626' },
  { name: 'Azurea', hex: '#0284c7' },
  { name: 'Coral', hex: '#f97316' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Emerald', hex: '#10b981' },
];

export type EmoteId = 'WAVE' | 'DANCE' | 'SPIN' | 'FLEX' | 'SHUFFLE';

export const EMOTE_STYLES: { id: EmoteId; label: string }[] = [
  { id: 'WAVE', label: 'Riviera Wave' },
  { id: 'DANCE', label: 'Club Groove' },
  { id: 'SPIN', label: 'Victory Spin' },
  { id: 'FLEX', label: 'Champion Flex' },
  { id: 'SHUFFLE', label: 'Harbor Shuffle' },
];
export type CoastalCharacter = keyof typeof COASTAL_CHARACTERS;

export type EyewearStyle = 'NONE' | 'AVIATOR_GOLD' | 'CYBER_VISOR';

export interface CharacterCustomization {
  archetype: CharacterArchetype;
  presetName: string;
  skinColor: string;
  hairColor?: string;
  topColor: string;
  topRoughness: number;
  topMetalness: number;
  bottomColor: string;
  footwearColor: string;
  headwearOn: boolean;
  headwearColor: string;
  beardOn: boolean;
  beardColor: string;
  eyewear: EyewearStyle;
  backpackOn: boolean;
  kitColorHex?: string;
}

export const SKIN_TONE_SWATCHES: string[] = [
  '#f8d9c0',
  '#f3cfb3',
  '#ecc5a8',
  '#eab68c',
  '#d99b72',
  '#c6865c',
  '#9a5b38',
  '#6b3e26',
];

export const TOP_COLOR_SWATCHES: string[] = [
  '#991b1b',
  '#0284c7',
  '#1e293b',
  '#f8fafc',
  '#f43f5e',
  '#475569',
  '#047857',
  '#d97706',
  '#4f46e5',
  '#111827',
];

export const BOTTOM_COLOR_SWATCHES: string[] = [
  '#0f172a',
  '#1e293b',
  '#334155',
  '#38bdf8',
  '#d6d3d1',
  '#44403c',
  '#1e3a8a',
  '#3f3f46',
];

export const FOOTWEAR_COLOR_SWATCHES: string[] = [
  '#f8fafc',
  '#ef4444',
  '#0f172a',
  '#ffffff',
  '#f59e0b',
  '#38bdf8',
  '#18181b',
  '#78350f',
];

export const CHARACTER_PRESETS: CharacterCustomization[] = [
  {
    archetype: 'RPM_CUSTOM',
    presetName: 'Riviera Runner',
    skinColor: '#eab68c',
    topColor: '#0284c7',
    topRoughness: 0.38,
    topMetalness: 0.14,
    bottomColor: '#1e293b',
    footwearColor: '#f8fafc',
    headwearOn: false,
    headwearColor: '#0f172a',
    beardOn: false,
    beardColor: '#27272a',
    eyewear: 'NONE',
    backpackOn: false,
  },
  {
    archetype: 'COAST_NAVIGATOR',
    presetName: 'Harbor Navigator',
    skinColor: '#f0c39d',
    topColor: '#427b7e',
    topRoughness: 0.73,
    topMetalness: 0,
    bottomColor: '#51595b',
    footwearColor: '#252f32',
    headwearOn: true,
    headwearColor: '#295b62',
    beardOn: false,
    beardColor: '#29241e',
    eyewear: 'NONE',
    backpackOn: true,
  },
  {
    archetype: 'RESCUE_PILOT',
    presetName: 'Coastal Rescue Pilot',
    skinColor: '#d6a787',
    topColor: '#9e5b3f',
    topRoughness: 0.71,
    topMetalness: 0,
    bottomColor: '#394449',
    footwearColor: '#272c30',
    headwearOn: true,
    headwearColor: '#b85333',
    beardOn: false,
    beardColor: '#2d251e',
    eyewear: 'NONE',
    backpackOn: true,
  },
  {
    archetype: 'RPM_CUSTOM',
    presetName: 'Vegas High Roller',
    skinColor: '#eab68c',
    topColor: '#991b1b',
    topRoughness: 0.28,
    topMetalness: 0.25,
    bottomColor: '#0f172a',
    footwearColor: '#f8fafc',
    headwearOn: false,
    headwearColor: '#1e293b',
    beardOn: true,
    beardColor: '#27272a',
    eyewear: 'AVIATOR_GOLD',
    backpackOn: false,
  },
  {
    archetype: 'RPM_CUSTOM',
    presetName: 'Streetwear Hypebeast',
    skinColor: '#d99b72',
    topColor: '#0284c7',
    topRoughness: 0.42,
    topMetalness: 0.1,
    bottomColor: '#1e293b',
    footwearColor: '#ef4444',
    headwearOn: true,
    headwearColor: '#f59e0b',
    beardOn: false,
    beardColor: '#18181b',
    eyewear: 'AVIATOR_GOLD',
    backpackOn: true,
  },
  {
    archetype: 'RPM_CUSTOM',
    presetName: 'Spec-Ops Commando',
    skinColor: '#c6865c',
    topColor: '#1e293b',
    topRoughness: 0.55,
    topMetalness: 0.35,
    bottomColor: '#334155',
    footwearColor: '#0f172a',
    headwearOn: true,
    headwearColor: '#0f172a',
    beardOn: true,
    beardColor: '#18181b',
    eyewear: 'CYBER_VISOR',
    backpackOn: true,
  },
  {
    archetype: 'RPM_CUSTOM',
    presetName: 'Miami Riviera VIP',
    skinColor: '#f3cfb3',
    topColor: '#f8fafc',
    topRoughness: 0.35,
    topMetalness: 0.08,
    bottomColor: '#38bdf8',
    footwearColor: '#ffffff',
    headwearOn: true,
    headwearColor: '#f8fafc',
    beardOn: false,
    beardColor: '#451a03',
    eyewear: 'AVIATOR_GOLD',
    backpackOn: false,
  },
  {
    archetype: 'MICHELLE_VIP',
    presetName: 'Michelle Couture VIP',
    skinColor: '#ecc5a8',
    topColor: '#f43f5e',
    topRoughness: 0.32,
    topMetalness: 0.18,
    bottomColor: '#1e293b',
    footwearColor: '#f8fafc',
    headwearOn: false,
    headwearColor: '#f43f5e',
    beardOn: false,
    beardColor: '#18181b',
    eyewear: 'AVIATOR_GOLD',
    backpackOn: false,
  },
  {
    archetype: 'VANGUARD_SOLDIER',
    presetName: 'Vanguard Armored Operator',
    skinColor: '#d69e72',
    topColor: '#475569',
    topRoughness: 0.25,
    topMetalness: 0.65,
    bottomColor: '#1e293b',
    footwearColor: '#0f172a',
    headwearOn: true,
    headwearColor: '#0ea5e9',
    beardOn: false,
    beardColor: '#18181b',
    eyewear: 'CYBER_VISOR',
    backpackOn: true,
  },
  {
    archetype: 'XBOT_CYBER',
    presetName: 'Apex Cyber Android',
    skinColor: '#0f172a',
    topColor: '#0284c7',
    topRoughness: 0.24,
    topMetalness: 0.68,
    bottomColor: '#0f172a',
    footwearColor: '#f8fafc',
    headwearOn: false,
    headwearColor: '#38bdf8',
    beardOn: false,
    beardColor: '#18181b',
    eyewear: 'NONE',
    backpackOn: false,
  },
  {
    archetype: 'HIGH_ROLLER_VIP',
    presetName: 'Executive Harbor VIP',
    skinColor: '#eab68c',
    topColor: '#1e293b',
    topRoughness: 0.42,
    topMetalness: 0.12,
    bottomColor: '#0f172a',
    footwearColor: '#f8fafc',
    headwearOn: true,
    headwearColor: '#d1aa70',
    beardOn: false,
    beardColor: '#27272a',
    eyewear: 'AVIATOR_GOLD',
    backpackOn: false,
  },
  {
    archetype: 'COMMANDER_OPS',
    presetName: 'Harbor Tactical Commander',
    skinColor: '#d99b72',
    topColor: '#263f52',
    topRoughness: 0.55,
    topMetalness: 0.18,
    bottomColor: '#1e293b',
    footwearColor: '#0f172a',
    headwearOn: true,
    headwearColor: '#1e293b',
    beardOn: false,
    beardColor: '#18181b',
    eyewear: 'NONE',
    backpackOn: true,
  },
  {
    archetype: 'SPEC_OPS_MEDIC',
    presetName: 'Coastal Field Medic',
    skinColor: '#ecc5a8',
    topColor: '#047857',
    topRoughness: 0.52,
    topMetalness: 0.1,
    bottomColor: '#1e293b',
    footwearColor: '#f8fafc',
    headwearOn: true,
    headwearColor: '#f8fafc',
    beardOn: false,
    beardColor: '#27272a',
    eyewear: 'NONE',
    backpackOn: true,
  },
];

export const NPC_OUTFIT_PALETTES: CharacterCustomization[] = Array.from({ length: 24 }, (_, i) => {
  const skinColor = SKIN_TONE_SWATCHES[i % SKIN_TONE_SWATCHES.length];
  const topColor = TOP_COLOR_SWATCHES[(i * 3) % TOP_COLOR_SWATCHES.length];
  const bottomColor = BOTTOM_COLOR_SWATCHES[(i * 5) % BOTTOM_COLOR_SWATCHES.length];
  const footwearColor = FOOTWEAR_COLOR_SWATCHES[(i * 2) % FOOTWEAR_COLOR_SWATCHES.length];
  const headwearColors = ['#0f172a', '#dc2626', '#f59e0b', '#0284c7', '#f8fafc', '#334155'];
  const beardColors = ['#18181b', '#27272a', '#451a03', '#52525b'];
  const eyewearList: EyewearStyle[] = ['AVIATOR_GOLD', 'NONE', 'CYBER_VISOR', 'AVIATOR_GOLD'];
  return {
    archetype: i % 5 === 0 ? 'MICHELLE_VIP' : i % 7 === 0 ? 'VANGUARD_SOLDIER' : 'RPM_CUSTOM',
    presetName: `Citizen Look #${i + 1}`,
    skinColor,
    topColor,
    topRoughness: 0.28 + (i % 4) * 0.08,
    topMetalness: 0.1 + (i % 3) * 0.12,
    bottomColor,
    footwearColor,
    headwearOn: i % 3 === 0,
    headwearColor: headwearColors[i % headwearColors.length],
    beardOn: i % 2 === 1,
    beardColor: beardColors[i % beardColors.length],
    eyewear: eyewearList[i % eyewearList.length],
    backpackOn: i % 4 === 0,
  };
});

export interface FleetVehicleSpec {
  id: string;
  name: string;
  url: string;
  scale: number;
}

export const PLANE_FLEET_SPECS: FleetVehicleSpec[] = [
  { id: 'business_jet', name: 'GULFSTREAM G700 JET', url: '/models/business_jet.glb', scale: 0.56 },
  { id: 'helicopter', name: 'BELL VIP HELICOPTER', url: '/models/helicopter.glb', scale: 0.95 },
  { id: 'fighter_jet', name: 'MUSTANG STRIKE FIGHTER', url: '/models/fighter_jet.glb', scale: 1.15 },
  { id: 'turboprop', name: 'TWIN REGIONAL TURBOPROP', url: '/models/turboprop.glb', scale: 0.42 },
  { id: 'narrow_airliner', name: 'BOEING 737 EXECUTIVE LINER', url: '/models/narrow_airliner.glb', scale: 0.34 },
  { id: 'cargo_jet', name: 'HEAVY STRATEGIC CARGO JET', url: '/models/cargo_ship.glb', scale: 0.32 },
];

export const BOAT_FLEET_SPECS: FleetVehicleSpec[] = [
  { id: 'motorboat', name: 'CIGARETTE RACING POWERBOAT', url: '/models/motorboat.glb', scale: 1.55 },
  { id: 'cruise_liner', name: 'OASIS OF AZUREA CRUISE LINER', url: 'PROCEDURAL_CRUISE_SHIP', scale: 1.0 },
  { id: 'galleon_ship', name: 'ROYAL SOVEREIGN TALL SHIP', url: '/models/galleon_ship.glb', scale: 0.68 },
  { id: 'sloop_yacht', name: 'MEDITERRANEAN SLOOP YACHT', url: '/models/sloop_yacht.glb', scale: 1.15 },
  { id: 'caique_boat', name: 'AEGEAN MOTOR YACHT', url: '/models/caique_boat.glb', scale: 1.32 },
  { id: 'submarine', name: 'DEEP-SEA EXPLORER SUBMARINE', url: '/models/submarine.glb', scale: 2.35 },
  { id: 'jetski', name: 'MANTA RS JET SKI', url: 'PROCEDURAL_JET_SKI', scale: 1 },
  { id: 'coral', name:'CORAL RESCUE RIB', url:'PROCEDURAL_RIB', scale:1 },
  { id: 'solstice', name:'SOLSTICE POWER CATAMARAN', url:'PROCEDURAL_CAT', scale:1 },
];

export interface WeaponSpec {
  id: WeaponId;
  slot: number;
  name: string;
  shortName: string;
  url: string;
  rarity: 'EPIC' | 'LEGENDARY' | 'MYTHIC' | 'EXOTIC';
  color: string;
  damage: number;
  fireRate: number;
  range: number;
  clipSize: number;
}

export const WEAPON_SPECS: WeaponSpec[] = [
  {
    id: 'AR',
    slot: 1,
    name: 'M4 Tactical Carbine',
    shortName: 'M4 CARBINE',
    url: '/models/gun_ar.glb',
    rarity: 'EPIC',
    color: '#38bdf8',
    damage: 34,
    fireRate: 0.11,
    range: 145,
    clipSize: 30,
  },
  {
    id: 'SHOTGUN',
    slot: 2,
    name: 'Breacher Scattergun',
    shortName: 'SCATTERGUN',
    url: '/models/gun_shotgun.glb',
    rarity: 'LEGENDARY',
    color: '#f59e0b',
    damage: 78,
    fireRate: 0.48,
    range: 65,
    clipSize: 8,
  },
  {
    id: 'SNIPER',
    slot: 3,
    name: 'AWM Bolt-Action Sniper',
    shortName: 'AWM SNIPER',
    url: '/models/gun_sniper.glb',
    rarity: 'MYTHIC',
    color: '#a855f7',
    damage: 115,
    fireRate: 0.75,
    range: 260,
    clipSize: 5,
  },
  {
    id: 'MINIGUN',
    slot: 4,
    name: 'Vulcan Rotary Minigun',
    shortName: 'MINIGUN',
    url: '/models/gun_minigun.glb',
    rarity: 'EXOTIC',
    color: '#ef4444',
    damage: 24,
    fireRate: 0.065,
    range: 135,
    clipSize: 100,
  },
  {
    id: 'RPG',
    slot: 5,
    name: 'Hydra Rocket Launcher',
    shortName: 'ROCKET RPG',
    url: '/models/gun_rpg.glb',
    rarity: 'LEGENDARY',
    color: '#10b981',
    damage: 150,
    fireRate: 0.95,
    range: 190,
    clipSize: 4,
  },
];

export interface BotTarget {
  id: string;
  name: string;
  modelUrl: string;
  gunUrl: string;
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  fall?: Tumble;
  downUntil?: number;
  drop?: [number, number, number];
  dropSpawned?: boolean;
  parachuting: boolean;
  parachuteY: number;
  hitFlash: number;
  muzzleFlash: number;
}

export const INITIAL_BOT_TARGETS: BotTarget[] = [
  {
    id: 'bot-1',
    name: 'Midtown_Viper',
    modelUrl: '/models/human_rifleman.glb',
    gunUrl: '/models/gun_ar.glb',
    homeX: -20,
    homeZ: 18,
    x: -20,
    y: 3.2,
    z: 18,
    yaw: 0.4,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-2',
    name: 'Apex_Commander',
    modelUrl: '/models/human_commander.glb',
    gunUrl: '/models/gun_shotgun.glb',
    homeX: 20,
    homeZ: 16,
    x: 20,
    y: 3.2,
    z: 16,
    yaw: -0.5,
    hp: 100,
    maxHp: 100,
    shield: 75,
    maxShield: 75,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-3',
    name: 'Empire_Ghost',
    modelUrl: '/models/human_medic.glb',
    gunUrl: '/models/gun_sniper.glb',
    homeX: -21,
    homeZ: -26,
    x: -21,
    y: 3.2,
    z: -26,
    yaw: 0.8,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-4',
    name: 'Shibuya_Phantom',
    modelUrl: '/models/human_security.glb',
    gunUrl: '/models/gun_minigun.glb',
    homeX: 21,
    homeZ: -32,
    x: 21,
    y: 3.2,
    z: -32,
    yaw: -0.9,
    hp: 100,
    maxHp: 100,
    shield: 100,
    maxShield: 100,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-5',
    name: 'Westminster_99',
    modelUrl: '/models/human_high_roller.glb',
    gunUrl: '/models/gun_ar.glb',
    homeX: -21,
    homeZ: -68,
    x: -21,
    y: 3.2,
    z: -68,
    yaw: 0.2,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-6',
    name: 'Colosseum_Wraith',
    modelUrl: '/models/human_rifleman.glb',
    gunUrl: '/models/gun_rpg.glb',
    homeX: -72,
    homeZ: 64,
    x: -72,
    y: 3.2,
    z: 64,
    yaw: 0,
    hp: 100,
    maxHp: 100,
    shield: 75,
    maxShield: 75,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-7',
    name: 'Rialto_Stalker',
    modelUrl: '/models/human_commander.glb',
    gunUrl: '/models/gun_ar.glb',
    homeX: 112,
    homeZ: -68,
    x: 112,
    y: 3.2,
    z: -68,
    yaw: -1.2,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
  {
    id: 'bot-8',
    name: 'Eiffel_Hawk',
    modelUrl: '/models/human_medic.glb',
    gunUrl: '/models/gun_sniper.glb',
    homeX: 74,
    homeZ: 52,
    x: 74,
    y: 3.2,
    z: 52,
    yaw: -0.7,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 50,
    alive: true,
    parachuting: false,
    parachuteY: 0,
    hitFlash: 0,
    muzzleFlash: 0,
  },
];

export interface LootCrateNode {
  id: string;
  kind: 'LOOT' | 'AMMO';
  position: [number, number, number];
  opened: boolean;
}

export const INITIAL_LOOT_CRATES: LootCrateNode[] = [
  { id: 'lc-1', kind: 'LOOT', position: [-20.5, 0, 22], opened: false },
  { id: 'lc-2', kind: 'AMMO', position: [20.5, 0, 22], opened: false },
  { id: 'lc-3', kind: 'LOOT', position: [-20.5, 0, -28], opened: false },
  { id: 'lc-4', kind: 'AMMO', position: [20.5, 0, -28], opened: false },
  { id: 'lc-5', kind: 'LOOT', position: [-20.5, 0, 62], opened: false },
  { id: 'lc-6', kind: 'LOOT', position: [-76, 0, 64], opened: false },
  { id: 'lc-7', kind: 'AMMO', position: [108, 0, -68], opened: false },
  { id: 'lc-8', kind: 'LOOT', position: [76, 0, 56], opened: false },
];

export interface ChipNode {
  id: string;
  position: [number, number, number];
  value: number;
  collected: boolean;
  isAerial: boolean;
}

export interface CheckpointGate {
  id: string;
  name: string;
  position: [number, number, number];
  yaw: number;
}

export const GRAND_PRIX_CHECKPOINTS: CheckpointGate[] = grandPrixGates;

export type AircraftDamageStage = 'sound' | 'smoking' | 'failing' | 'burning' | 'wrecked';

export interface AircraftDamage {
  hull: number;
  left: number;
  right: number;
  state: AircraftDamageStage;
  settled: boolean;
}

export function freshAircraftDamage(): AircraftDamage {
  return { hull: 100, left: 100, right: 100, state: 'sound', settled: false };
}

export interface GameHudSnapshot {
  mode: VehicleMode;
  gameMode?: GamePlayMode;
  startMenuOpen?: boolean;
  speedKmh: number;
  altitude: number;
  chips: number;
  multiplier: number;
  roulette: RouletteOutcome;
  rouletteTimer: number;
  nearbyVehicle: VehicleMode | null;
  nearLandmark: string | null;
  activeRide?: AmusementRideId | null;
  nearbyRide?: AmusementRideId | null;
  swimming?: boolean;
  firingTimer?: number;
  discovery?: Discovery;
  postcardCount?: number;
  coastalPrompt?: string;
  scopeName?: string;
  ziplining?: boolean;
  loadoutExpanded?: boolean;
  fps: number;
  gliding: boolean;
  activeCheckpoint?: number;
  raceCountdown?: number;
  checkpointName?: string;
  checkpointDist?: number;
  lapTime?: number;
  bestLapTime?: number | null;
  lapCount?: number;
  driftScore?: number;
  // Battle Royale & Tactical Weapon Loadout
  brActive?: boolean;
  parachuting?: boolean;
  activeWeaponIdx?: number;
  weaponName?: string;
  weaponRarity?: string;
  reloadLeft?: number;
  ammo?: number;
  maxAmmo?: number;
  playerHp?: number;
  playerShield?: number;
  eliminations?: number;
  aliveCount?: number;
  stormRadius?: number;
  // Character Customizer & Fleet Selection
  customizerOpen?: boolean;
  activeCarName?: string;
  activePlaneName?: string;
  activeBoatName?: string;
  presetName?: string;
  // Vehicle Integrity & World Rigidity Damage System
  vehicleHp?: number;
  repairedHp?: number;
  vehicleMaxHp?: number;
  vehicleWrecked?: boolean;
  aircraftDamage?: AircraftDamage;
  aircraftThrottle?: number;
}

export const INITIAL_CHIPS: ChipNode[] = [
  // Metropolis Avenues & Global Landmarks
  { id: 'c1', position: [0, 4.4, 8], value: 100, collected: false, isAerial: false },
  { id: 'c2', position: [0, 4.4, -35], value: 100, collected: false, isAerial: false },
  { id: 'c3', position: [-78, 4.4, 52], value: 250, collected: false, isAerial: false },
  { id: 'c4', position: [72, 4.4, 35], value: 250, collected: false, isAerial: false },
  { id: 'c5', position: [-140, 3.8, -135], value: 250, collected: false, isAerial: false },
  { id: 'c6', position: [135, 3.2, -95], value: 300, collected: false, isAerial: false },
  { id: 'c7', position: [0, 4.4, -185], value: 350, collected: false, isAerial: false },
  // Aerial Stunt Rings for Plane / Glider
  { id: 'a1', position: [-52, 62, -18], value: 500, collected: false, isAerial: true },
  { id: 'a2', position: [54, 78, -135], value: 500, collected: false, isAerial: true },
  { id: 'a3', position: [0, 58, -205], value: 750, collected: false, isAerial: true },
  { id: 'a4', position: [-105, 52, 52], value: 750, collected: false, isAerial: true },
  { id: 'a5', position: [95, 68, 35], value: 500, collected: false, isAerial: true },
];

export interface ControlSettings {
  aimAssist: AimMode;
  reticle: Reticle;
  reticleColor: string;
  reticleSize: number;
  mouseSensitivity: number;
  blood: boolean;
  graphics: 'Performance' | 'Balanced' | 'High';
  audioMuted: boolean;
  musicVolume: number;
  steeringSensitivity: number; // 0.4 .. 2.0 (default 1.0)
  throttleSensitivity: number; // 0.5 .. 1.8 (default 1.0)
  cameraSmoothness: number; // 0.4 .. 2.0 (default 1.0)
  steeringAssist: boolean; // smooth high-speed stability (default true)
  invertFlightY: boolean; // invert plane pitch (default false)
  joystickSize: 'SM' | 'MD' | 'LG'; // mobile joystick diameter
}

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  aimAssist: 'Off', reticle: 'Classic Cross', reticleColor: '#e9f8fd', reticleSize: 18,
  mouseSensitivity: 1, blood: true, graphics: 'Balanced', audioMuted: false, musicVolume: .42,
  steeringSensitivity: 1.0,
  throttleSensitivity: 1.0,
  cameraSmoothness: 1.0,
  steeringAssist: true,
  invertFlightY: false,
  joystickSize: 'MD',
};

function loadControlSettings(): ControlSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_CONTROL_SETTINGS };
  try {
    const raw = window.localStorage.getItem('world-horizon-controls-v1');
    if (!raw) return { ...DEFAULT_CONTROL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      ...DEFAULT_CONTROL_SETTINGS,
      aimAssist: parsed.aimAssist && AIM_MODES.includes(parsed.aimAssist) ? parsed.aimAssist : 'Off',
      reticle: parsed.reticle && RETICLES.includes(parsed.reticle) ? parsed.reticle : 'Classic Cross',
      reticleColor: /^#[a-f0-9]{6}$/i.test(parsed.reticleColor ?? '') ? parsed.reticleColor! : '#e9f8fd',
      reticleSize: typeof parsed.reticleSize === 'number' ? THREE.MathUtils.clamp(parsed.reticleSize, 10, 30) : 18,
      mouseSensitivity: typeof parsed.mouseSensitivity === 'number' ? THREE.MathUtils.clamp(parsed.mouseSensitivity, 0.3, 2.3) : 1,
      blood: typeof parsed.blood === "boolean" ? parsed.blood : DEFAULT_CONTROL_SETTINGS.blood,
      graphics: parsed.graphics === 'High' || parsed.graphics === 'Performance' ? parsed.graphics : 'Balanced',
      audioMuted: parsed.audioMuted === true,
      musicVolume: typeof parsed.musicVolume==='number' ? THREE.MathUtils.clamp(parsed.musicVolume,0,1) : DEFAULT_CONTROL_SETTINGS.musicVolume,
      steeringSensitivity:
        typeof parsed.steeringSensitivity === 'number'
          ? Math.max(0.4, Math.min(2.0, parsed.steeringSensitivity))
          : DEFAULT_CONTROL_SETTINGS.steeringSensitivity,
      throttleSensitivity:
        typeof parsed.throttleSensitivity === 'number'
          ? Math.max(0.5, Math.min(1.8, parsed.throttleSensitivity))
          : DEFAULT_CONTROL_SETTINGS.throttleSensitivity,
      cameraSmoothness:
        typeof parsed.cameraSmoothness === 'number'
          ? Math.max(0.4, Math.min(2.0, parsed.cameraSmoothness))
          : DEFAULT_CONTROL_SETTINGS.cameraSmoothness,
      steeringAssist:
        typeof parsed.steeringAssist === 'boolean'
          ? parsed.steeringAssist
          : DEFAULT_CONTROL_SETTINGS.steeringAssist,
      invertFlightY:
        typeof parsed.invertFlightY === 'boolean'
          ? parsed.invertFlightY
          : DEFAULT_CONTROL_SETTINGS.invertFlightY,
      joystickSize:
        parsed.joystickSize === 'SM' || parsed.joystickSize === 'MD' || parsed.joystickSize === 'LG'
          ? parsed.joystickSize
          : DEFAULT_CONTROL_SETTINGS.joystickSize,
    };
  } catch {
    return { ...DEFAULT_CONTROL_SETTINGS };
  }
}

export function saveControlSettings(next: Partial<ControlSettings>): ControlSettings {
  Object.assign(simState.controlSettings, next);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        'world-horizon-controls-v1',
        JSON.stringify(simState.controlSettings)
      );
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent('controls-updated'));
  }
  return simState.controlSettings;
}

// Mutable high-frequency simulation state (0 React re-renders per frame)
export const simState = {
  mode: 'CAR' as VehicleMode,
  gameMode: 'FREE_ROAM' as GamePlayMode,
  startMenuOpen: true,
  controlsOpen: false,
  controlSettings: loadControlSettings(),
  analogMoveX: 0, // -1 (left) .. +1 (right) smooth analog joystick
  analogMoveY: 0, // -1 (back) .. +1 (forward) smooth analog joystick
  touchKeys: new Set<string>(),
  touchThrottle: 0,
  touchBrake: false,
  orbitYaw: 0,
  orbitPitch: 0,
  cameraView: 0,
  lobbyYaw: 0,
  lobbyTheme: 'SUNLIT_RIVIERA' as LobbyThemeId,
  lobbyAutoRotate: true,
  lobbyEmoteTimer: 0,
  activeEmote: 'WAVE' as EmoteId,
  lobbyTab: 'PLAY' as LobbyTabId,
  lobbyFocus: 'OVERVIEW' as LobbyFocusId,
  worldTimeTheme: 'AUTO' as 'AUTO' | LobbyThemeId,
  touchControlsEnabled: false,
  tourVisitedIds: [] as string[],
  activeRide: null as AmusementRideId | null,
  nearbyRide: null as AmusementRideId | null,
  weaponSelectUntil: 0,
  coastal: {
    relics: [] as readonly RelicId[],
    completedZiplines: new Set<ZiplineId>(),
    zipline: null as { id: ZiplineId; elapsed: number } | null,
    scope: null as { site: CoastalScope; yaw: number; pitch: number } | null,
    skyCombo: { visited: [], until: 0 } as SkyCombo,
    skyBoostUntil: 0,
    turboReadyAt: new Map<string, number>(),
    turboUntil: 0,
    finale: { startedAt: 0, activeUntil: 0, readyAt: 0 } as FinaleState,
    postcards: [] as readonly PostcardId[],
    discovery: undefined as Discovery | undefined,
    discoveryUntil: 0,
    discoveryId: 0,
    duckUntil: 0,
    trampolineUntil: 0,
    hydroUntil: 0,
    hydroRing: -1,
    speedUntil: 0,
    neonUntil: 0,
    wheelStart: 0,
    wheelFrom: 0,
    wheelTo: 0,
    prize: null as Prize | null,
    reaction: { x: 0, z: 0, until: 0, id: 0, kind: 'emote' as 'emote' | 'honk' | 'photo' | 'finale' },
    burst: { x: 0, y: 0, z: 0, until: 0, id: 0, kind: 'spring' as 'spring' | 'ball' | 'jackpot' | 'performer' | 'relic' },
    flashUntil: 0,
  },
  gliding: false,
  chips: 2500,
  multiplier: 1,
  roulette: 'IDLE' as RouletteOutcome,
  rouletteTimer: 45,
  tideOffset: 0,

  // Character Customization & Active Fleet Selection
  customization: {
    ...CHARACTER_PRESETS[0],
    archetype: 'CHLOE_REED_BASE',
    presetName: 'Chloe Reed · Nike Pro',
    kitColorHex: '#ffffff',
  } as CharacterCustomization,
  customizerOpen: false,
  customizationVersion: 1,
  activeCarIdx: 0,
  activeCarName: 'FERRARI 458 ITALIA',
  activePlaneIdx: 0,
  activePlaneName: 'GULFSTREAM G700 JET',
  activeBoatIdx: 0,
  activeBoatName: 'CIGARETTE RACING POWERBOAT',

  // Grand Prix Circuit & Stunt Telemetry
  checkpoints: GRAND_PRIX_CHECKPOINTS,
  activeCheckpoint: 0,
  raceCountdown: 0,
  raceElapsed: 0,
  raceTraffic: [] as import("./vehicleContact").TrafficPose[],
  raceRivalDistances: [0, 0, 0],
  sectorTimes: [] as number[],
  bestSectors: [] as number[],
  lapTime: 0,
  bestLapTime: null as number | null,
  lapCount: 0,
  driftScore: 0,
  trafficPositions: [] as import("./vehicleContact").TrafficPose[],

  // Battle Royale, Parachute Sky-Drop & Weapon Loadout State
  brActive: false,
  brRound: 0,
  brResult: null as null | "WON" | "OUT",
  botImpactCooldown: 0,
  parachuting: false,
  ...newMagazines(WEAPON_SPECS),
  activeWeaponIdx: 0,
  ammo: 30,
  maxAmmo: 30,
  playerHp: 100,
  playerShield: 100,
  vehicleHp: 100,
  vehicleMaxHp: 100,
  vehicleWrecked: false,
  aircraftDamage: freshAircraftDamage(),
  carDamage: { hp: 100, wrecked: false },
  boatDamage: { hp: 100, wrecked: false },
  cameraShake: 0,
  crashFlashTimer: 0,
  lastCrashPos: [0, 0, 0] as [number, number, number],
  eliminations: 0,
  aliveCount: 25,
  stormRadius: 235,
  firingTimer: 0,
  shotCooldown: 0,
  lastShotFrom: [0, 0, 0] as [number, number, number],
  lastShotTo: [0, 0, 0] as [number, number, number],
  botTargets: INITIAL_BOT_TARGETS.map((b, i) => ({ ...b,
    modelUrl: i === 2 ? COASTAL_CHARACTERS.CIVILIAN_MAN.url : i === 6 ? COASTAL_CHARACTERS.CIVILIAN_WOMAN.url : b.modelUrl,
  })),
  lootCrates: INITIAL_LOOT_CRATES.map((l) => ({ ...l })),

  playerPos: new THREE.Vector3(-8.0, 3.3, 28),
  playerVel: new THREE.Vector3(0, 0, 0),
  playerYaw: Math.PI,

  carPos: new THREE.Vector3(6.0, 3.3, 28),
  carVel: new THREE.Vector3(0, 0, 0),
  carYaw: Math.PI,
  carSpeed: 0,
  carSweep: { start: new THREE.Vector3(), end: new THREE.Vector3(), speed: 0, yaw: 0, travel: 0, tick: 0 } as VehicleSweep,

  boatPos: new THREE.Vector3(145, 0.5, -95),
  boatVel: new THREE.Vector3(0, 0, 0),
  boatYaw: -Math.PI / 2,
  boatSpeed: 0,
  boatAirVelocity: 0,
  boatOnRamp: false,

  planePos: new THREE.Vector3(-125, 2.2, 155),
  planeVel: new THREE.Vector3(0, 0, 0),
  planeYaw: Math.PI / 2,
  planePitch: 0,
  planeRoll: 0,
  planeSpeed: 0,
  planeThrottle: 0.56,

  chipNodes: INITIAL_CHIPS.map((c) => ({ ...c })),
  keys: new Set<string>(),
};

export function requestGamePointerLock() {
  if (typeof document === 'undefined') return;
  if (simState.startMenuOpen || simState.customizerOpen || simState.controlsOpen || simState.touchControlsEnabled) return;
  const canvas = document.querySelector('canvas') as (HTMLCanvasElement & {
    requestPointerLock?: (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void;
  }) | null;
  if (canvas && document.pointerLockElement !== canvas && typeof canvas.requestPointerLock === 'function') {
    try {
      const res = canvas.requestPointerLock({ unadjustedMovement: true });
      if (res && typeof (res as Promise<void>).catch === 'function') {
        void (res as Promise<void>).catch(() => {
          try {
            void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
          } catch {
            /* drag fallback remains active */
          }
        });
      }
    } catch {
      try {
        void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      } catch {
        /* drag fallback remains active */
      }
    }
  }
}

export function boardAmusementRide(ride: AmusementRideId) {
  if (simState.coastal.zipline || simState.coastal.scope) return;
  Object.assign(simState, { activeRide: ride, nearbyRide: null, mode: 'FOOT',
    parachuting: false, gliding: false, cameraView: ride === 'COASTER' ? 1 : 0, orbitYaw: 0, orbitPitch: 0 });
  if (ride === 'COASTER') requestGamePointerLock();
  window.dispatchEvent(new CustomEvent('hud-sync'));
}

export function exitAmusementRide() {
  const ride = simState.activeRide;
  if (!ride) return;
  const [x, z] = { FERRIS: [-14, -625], COASTER: [14, -600], CAROUSEL: [0, -542], DROP_TOWER: [0, -648] }[ride];
  Object.assign(simState, { activeRide: null, cameraView: 0, orbitYaw: 0, orbitPitch: 0 });
  simState.playerPos.set(x, getTravelHeight(x, z) + 0.08, z);
  simState.playerVel.set(0, 0, 0);
  window.dispatchEvent(new CustomEvent('hud-sync'));
}
