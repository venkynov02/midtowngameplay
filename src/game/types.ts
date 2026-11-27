export type GamePhase = 'title' | 'playing' | 'paused' | 'shop' | 'store';

export type WeatherType = 'clear' | 'overcast' | 'rain' | 'storm' | 'fog';

export type WeaponId = 'unarmed' | 'pistol' | 'smg' | 'shotgun' | 'racket';

export type ShopId = 'armory' | 'boutique' | 'bodega';

export type VehicleKind = 'taxi' | 'coupe' | 'motorcycle';

export interface WeaponSpec {
  id: Exclude<WeaponId, 'unarmed' | 'racket'>;
  name: string;
  price: number;
  ammoPackPrice: number;
  ammoPackAmount: number;
  damage: number;
  fireRate: number; // shots per second
  pellets: number;
  spread: number;
  range: number;
  description: string;
}

export interface OutfitItem {
  id: string;
  name: string;
  price: number;
  jacketColor: number;
  pantsColor: number;
  shoeColor: number;
  hatColor: number | null;
  hasShades: boolean;
  speedBonus: number;
  description: string;
}

export interface BodegaItem {
  id: string;
  name: string;
  price: number;
  healAmount: number;
  armorAmount: number;
  staminaBoost: boolean;
  description: string;
}

export const WEAPONS: Record<Exclude<WeaponId, 'unarmed' | 'racket'>, WeaponSpec> = {
  pistol: {
    id: 'pistol',
    name: '9mm Sidearm',
    price: 350,
    ammoPackPrice: 60,
    ammoPackAmount: 24,
    damage: 34,
    fireRate: 3.5,
    pellets: 1,
    spread: 0.02,
    range: 75,
    description: 'Accurate semi-auto handgun for street defense.',
  },
  smg: {
    id: 'smg',
    name: 'Midtown SMG',
    price: 850,
    ammoPackPrice: 110,
    ammoPackAmount: 60,
    damage: 20,
    fireRate: 10.5,
    pellets: 1,
    spread: 0.055,
    range: 60,
    description: 'High-cadence submachine gun for rapid fire.',
  },
  shotgun: {
    id: 'shotgun',
    name: '12G Pump',
    price: 1200,
    ammoPackPrice: 120,
    ammoPackAmount: 16,
    damage: 18,
    fireRate: 1.25,
    pellets: 6,
    spread: 0.11,
    range: 36,
    description: 'Heavy close-quarters spread with massive knockback.',
  },
};

export const OUTFITS: OutfitItem[] = [
  {
    id: 'nyc_classic',
    name: 'Signature Blue Tee',
    price: 0,
    jacketColor: 0x1152e0,
    pantsColor: 0x2e64a8,
    shoeColor: 0x363a40,
    hatColor: null,
    hasShades: true,
    speedBonus: 0,
    description: 'Royal blue chevron athletic tee, faded denim jeans & signature shades.',
  },
  {
    id: 'soho_crimson',
    name: 'SoHo Varsity Red',
    price: 280,
    jacketColor: 0xb92b27,
    pantsColor: 0x181a20,
    shoeColor: 0xf8fafc,
    hatColor: 0x181a20,
    hasShades: true,
    speedBonus: 0.6,
    description: 'Crimson leather varsity with cap & shades (+run speed).',
  },
  {
    id: 'fifth_gold',
    name: 'Fifth Ave Executive',
    price: 620,
    jacketColor: 0x1f2024,
    pantsColor: 0x24262b,
    shoeColor: 0x111215,
    hatColor: null,
    hasShades: true,
    speedBonus: 0.8,
    description: 'Tailored charcoal overcoat & polarized aviators.',
  },
  {
    id: 'park_runner',
    name: 'Central Park Pro',
    price: 450,
    jacketColor: 0x1e6f50,
    pantsColor: 0x222a35,
    shoeColor: 0xf59e0b,
    hatColor: 0xf8fafc,
    hasShades: false,
    speedBonus: 1.5,
    description: 'Lightweight athletic windbreaker & sprint runners.',
  },
];

export const BODEGA_ITEMS: BodegaItem[] = [
  {
    id: 'espresso',
    name: 'Double Espresso & Bagel',
    price: 35,
    healAmount: 35,
    armorAmount: 0,
    staminaBoost: true,
    description: 'Restores 35 HP and refills sprint stamina.',
  },
  {
    id: 'slice',
    name: 'NY Pepperoni Slice',
    price: 25,
    healAmount: 25,
    armorAmount: 0,
    staminaBoost: false,
    description: 'Hot corner slice. Restores 25 HP.',
  },
  {
    id: 'kevlar',
    name: 'Tactical Street Vest',
    price: 240,
    healAmount: 20,
    armorAmount: 50,
    staminaBoost: false,
    description: 'Adds +50 Armor protection & 20 HP.',
  },
];

export interface MinimapBlip {
  x: number;
  z: number;
  type: 'shop_armory' | 'shop_boutique' | 'shop_bodega' | 'tennis' | 'taxi' | 'coupe' | 'motorcycle' | 'cash';
}

export interface TennisHudState {
  active: boolean;
  playerPoints: number;
  aiPoints: number;
  playerGames: number;
  aiGames: number;
  statusText: string;
  rallyCount: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  cash: number;
  health: number;
  maxHealth: number;
  armor: number;
  stamina: number;
  wantedLevel: number;
  equippedWeapon: WeaponId;
  ownedWeapons: Exclude<WeaponId, 'unarmed' | 'racket'>[];
  ammo: Record<Exclude<WeaponId, 'unarmed' | 'racket'>, number>;
  ownedOutfits: string[];
  activeOutfitId: string;
  inVehicle: boolean;
  vehicleKind: VehicleKind | null;
  vehicleName: string;
  speedMph: number;
  timeOfDay: number; // 0..24
  autoCycleTime: boolean;
  weather: WeatherType;
  autoWeather: boolean;
  district: string;
  contextPrompt: string | null;
  activeShop: ShopId | null;
  adFree: boolean;
  muted: boolean;
  tennis: TennisHudState;
  playerPos: { x: number; z: number; yaw: number };
  minimapBlips: MinimapBlip[];
  toastMessage: string | null;
}

export type TeleportTarget = 'midtown' | 'armory' | 'boutique' | 'bodega' | 'tennis' | 'garage';
