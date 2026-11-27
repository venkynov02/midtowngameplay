import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX, Pause, ChevronDown, ChevronUp, Gamepad2, ShoppingBag } from 'lucide-react';
import { HudSnapshot, TeleportTarget, VehicleKind, WEAPONS, WeaponId, WeatherType } from '../game/types';
import { Minimap } from './Minimap';

interface GameHUDProps {
  hud: HudSnapshot;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  onOpenStore: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectWeapon: (w: WeaponId) => void;
  onSetTime: (hour: number, auto?: boolean) => void;
  onToggleAutoTime: (auto: boolean) => void;
  onSetWeather: (w: WeatherType, auto?: boolean) => void;
  onToggleAutoWeather: (auto: boolean) => void;
  onTeleport: (t: TeleportTarget) => void;
  onSpawnVehicle: (kind: VehicleKind) => void;
}

function formatClock(hourFloat: number): { clock: string; period: string } {
  const h = Math.floor(hourFloat) % 24;
  const m = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  let period = 'Day';
  if (h >= 5 && h < 8) period = 'Dawn';
  else if (h >= 17 && h < 20) period = 'Dusk';
  else if (h >= 20 || h < 5) period = 'Night';
  return { clock: `${hh}:${mm}`, period };
}

function tennisPointLabel(pts: number, oppPts: number): string {
  if (pts >= 3 && oppPts >= 3) {
    if (pts === oppPts) return '40';
    return pts > oppPts ? 'AD' : '40';
  }
  return ['0', '15', '30', '40'][Math.min(3, pts)];
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  touchEnabled,
  onToggleTouch,
  onOpenStore,
  onToggleMute,
  onPause,
  onSelectWeapon,
  onSetTime,
  onToggleAutoTime,
  onSetWeather,
  onToggleAutoWeather,
  onTeleport,
  onSpawnVehicle,
}) => {
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<'world' | 'vehicles' | 'places'>('world');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && hud.phase === 'playing') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase]);

  const { clock, period } = formatClock(hud.timeOfDay);
  const isGunEquipped =
    hud.equippedWeapon !== 'unarmed' && hud.equippedWeapon !== 'racket' && !hud.inVehicle;

  const weatherLabels: Record<WeatherType, string> = {
    clear: 'Clear',
    overcast: 'Overcast',
    rain: 'Rain',
    storm: 'Thunderstorm',
    fog: 'River Fog',
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4">
      {/* TOP BAR PERIMETER */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Cash, Health, Armor, Stamina & Weapon Loadout */}
        <div className="flex flex-col gap-2 pointer-events-auto">
          <div className="bg-[#0c1018]/90 border border-white/12 rounded-lg px-4 py-2.5 shadow-lg min-w-[230px]">
            <div className="flex items-center justify-between gap-3 mb-2">
              <span className="font-mono-num text-xl font-bold text-emerald-400">
                ${hud.cash.toLocaleString()}
              </span>
              <div className="flex items-center gap-2">
                {hud.wantedLevel > 0 && (
                  <span className="text-xs font-mono-num font-bold text-amber-400 tracking-wider">
                    {'★'.repeat(hud.wantedLevel)}
                  </span>
                )}
                <button
                  onClick={onOpenStore}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                  title="Store & Free +$500 Ad"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  +$
                </button>
              </div>
            </div>

            {/* Health & Armor */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 w-7">HP</span>
                <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-150"
                    style={{ width: `${(hud.health / hud.maxHealth) * 100}%` }}
                  />
                </div>
                <span className="font-mono-num text-[11px] text-slate-300 w-7 text-right">{hud.health}</span>
              </div>

              {hud.armor > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-400 w-7">ARM</span>
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full bg-sky-400" style={{ width: `${hud.armor}%` }} />
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-300 w-7 text-right">{hud.armor}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-400 w-7">STM</span>
                <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${hud.stamina}%` }} />
                </div>
                <span className="font-mono-num text-[11px] text-slate-300 w-7 text-right">{hud.stamina}</span>
              </div>
            </div>
          </div>

          {/* Weapon Slots */}
          {!hud.inVehicle && !hud.tennis.active && (
            <div className="flex items-center gap-1.5 bg-[#0c1018]/90 border border-white/12 rounded-lg p-1.5">
              <button
                onClick={() => onSelectWeapon('unarmed')}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                  hud.equippedWeapon === 'unarmed'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                1 · Hands
              </button>
              {(['pistol', 'smg', 'shotgun'] as const).map((wId, idx) => {
                const owned = hud.ownedWeapons.includes(wId);
                if (!owned) return null;
                const active = hud.equippedWeapon === wId;
                return (
                  <button
                    key={wId}
                    onClick={() => onSelectWeapon(wId)}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-red-500 text-white font-bold'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {idx + 2} · {WEAPONS[wId].name.split(' ')[0]}{' '}
                    <span className="font-mono-num opacity-80">({hud.ammo[wId]})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Center Toast Notification */}
        {hud.toastMessage && (
          <div className="bg-[#0c1018]/92 border border-amber-400/35 text-slate-100 text-sm font-medium px-4 py-2 rounded-lg shadow-lg max-w-md text-center">
            {hud.toastMessage}
          </div>
        )}

        {/* Top-Right: Clock, Weather, District, Mute & Pause */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="bg-[#0c1018]/90 border border-white/12 rounded-lg px-4 py-2 text-right shadow-lg">
            <div className="flex items-center justify-end gap-2 text-sm font-semibold text-white">
              <span className="font-mono-num">{clock}</span>
              <span className="text-slate-500">·</span>
              <span className="text-amber-400">{period}</span>
              <span className="text-slate-500">·</span>
              <span className="text-sky-300">{weatherLabels[hud.weather]}</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">{hud.district}</div>
          </div>

          <button
            onClick={onToggleTouch}
            className={`p-2.5 rounded-lg border cursor-pointer ${
              touchEnabled
                ? 'bg-amber-500 border-amber-400 text-slate-950'
                : 'bg-[#0c1018]/90 border-white/12 text-slate-200 hover:bg-white/10'
            }`}
            title={touchEnabled ? 'Hide Touch Controls' : 'Show Mobile Touch Controls'}
            aria-label="Toggle Touch Controls"
          >
            <Gamepad2 className="w-5 h-5" />
          </button>

          <button
            onClick={onToggleMute}
            className="p-2.5 rounded-lg bg-[#0c1018]/90 border border-white/12 text-slate-200 hover:bg-white/10 cursor-pointer"
            title={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-label="Toggle Mute"
          >
            {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            onClick={onPause}
            className="p-2.5 rounded-lg bg-[#0c1018]/90 border border-white/12 text-slate-200 hover:bg-white/10 cursor-pointer"
            title="Pause & Controls (Esc)"
            aria-label="Pause"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* CENTER CROSSHAIR (Only when armed with a gun) */}
      {isGunEquipped && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <svg width="24" height="24" viewBox="0 0 24 24" className="opacity-85">
            <circle cx="12" cy="12" r="2" fill="#facc15" />
            <line x1="12" y1="2" x2="12" y2="7" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="12" y1="17" x2="12" y2="22" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="2" y1="12" x2="7" y2="12" stroke="#ffffff" strokeWidth="1.5" />
            <line x1="17" y1="12" x2="22" y2="12" stroke="#ffffff" strokeWidth="1.5" />
          </svg>
        </div>
      )}

      {/* BOTTOM PERIMETER */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Live Radar Minimap */}
        <div className="shrink-0">
          <Minimap
            playerX={hud.playerPos.x}
            playerZ={hud.playerPos.z}
            playerYaw={hud.playerPos.yaw}
            blips={hud.minimapBlips}
          />
        </div>

        {/* Bottom-Center: Collapsible World & Quick-Action Dock */}
        <div className="pointer-events-auto flex flex-col items-center max-w-[min(860px,92vw)]">
          {hud.contextPrompt && (
            <div className="mb-2.5 px-4 py-1.5 rounded-md bg-amber-500 text-slate-950 font-display font-bold text-sm shadow-lg">
              {hud.contextPrompt}
            </div>
          )}

          <button
            onClick={() => setDockOpen((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0c1018]/92 border border-b-0 border-white/15 text-[11px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            {dockOpen ? 'Hide Controls (H)' : 'City & Weather Controls (H)'}
          </button>

          {dockOpen && (
            <div className="bg-[#0c1018]/92 border border-white/15 rounded-xl px-4 py-2.5 shadow-2xl flex flex-col gap-2">
              <div className="flex items-center justify-center gap-1 border-b border-white/10 pb-2">
                {(
                  [
                    ['world', 'Time & Weather'],
                    ['vehicles', 'Deliver Ride'],
                    ['places', 'NYC Destinations'],
                  ] as const
                ).map(([tabId, label]) => (
                  <button
                    key={tabId}
                    onClick={() => setDockTab(tabId)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      dockTab === tabId
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {dockTab === 'world' && (
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
                  <div className="flex items-center gap-1">
                    <span className="text-slate-400 mr-1 font-medium">Time:</span>
                    <button
                      onClick={() => onToggleAutoTime(!hud.autoCycleTime)}
                      className={`px-2 py-1 rounded cursor-pointer font-medium ${
                        hud.autoCycleTime ? 'bg-sky-500 text-slate-950' : 'bg-white/8 text-slate-300'
                      }`}
                    >
                      Auto
                    </button>
                    {[
                      ['Dawn', 6.5],
                      ['Noon', 12.5],
                      ['Dusk', 17.6],
                      ['Night', 22.5],
                    ].map(([label, hr]) => (
                      <button
                        key={String(label)}
                        onClick={() => onSetTime(hr as number, false)}
                        className="px-2 py-1 rounded bg-white/8 hover:bg-white/16 text-slate-200 cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <span className="text-white/15">|</span>

                  <div className="flex items-center gap-1">
                    <span className="text-slate-400 mr-1 font-medium">Weather:</span>
                    <button
                      onClick={() => onToggleAutoWeather(!hud.autoWeather)}
                      className={`px-2 py-1 rounded cursor-pointer font-medium ${
                        hud.autoWeather ? 'bg-sky-500 text-slate-950' : 'bg-white/8 text-slate-300'
                      }`}
                    >
                      Auto
                    </button>
                    {(
                      [
                        ['clear', 'Clear'],
                        ['overcast', 'Cloudy'],
                        ['rain', 'Rain'],
                        ['storm', 'Storm'],
                        ['fog', 'Fog'],
                      ] as [WeatherType, string][]
                    ).map(([wKey, label]) => (
                      <button
                        key={wKey}
                        onClick={() => onSetWeather(wKey, false)}
                        className={`px-2 py-1 rounded cursor-pointer ${
                          hud.weather === wKey && !hud.autoWeather
                            ? 'bg-amber-500 text-slate-950 font-bold'
                            : 'bg-white/8 hover:bg-white/16 text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {dockTab === 'vehicles' && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  <button
                    onClick={() => onSpawnVehicle('taxi')}
                    className="px-3 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/30 text-amber-200 font-semibold cursor-pointer"
                  >
                    Summon Yellow Cab
                  </button>
                  <button
                    onClick={() => onSpawnVehicle('coupe')}
                    className="px-3 py-1.5 rounded bg-red-500/20 hover:bg-red-500/35 border border-red-400/30 text-red-200 font-semibold cursor-pointer"
                  >
                    Summon Sports Coupe
                  </button>
                  <button
                    onClick={() => onSpawnVehicle('motorcycle')}
                    className="px-3 py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/30 text-sky-200 font-semibold cursor-pointer"
                  >
                    Summon Motorcycle
                  </button>
                </div>
              )}

              {dockTab === 'places' && (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                  {(
                    [
                      ['midtown', 'Midtown Plaza'],
                      ['armory', '2nd Ave Armory (Guns)'],
                      ['boutique', 'SoHo Outfitters (Shop)'],
                      ['bodega', 'Midtown Bodega'],
                      ['tennis', 'Midtown Tennis Club'],
                    ] as [TeleportTarget, string][]
                  ).map(([target, label]) => (
                    <button
                      key={target}
                      onClick={() => onTeleport(target)}
                      className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-slate-100 font-medium cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom-Right: Vehicle Speedometer OR Tennis Scoreboard */}
        <div className="min-w-[160px] flex justify-end">
          {hud.inVehicle && (
            <div className="bg-[#0c1018]/92 border border-white/15 rounded-xl px-5 py-3 text-right shadow-xl">
              <div className="text-xs text-slate-400 font-medium">{hud.vehicleName}</div>
              <div className="flex items-baseline justify-end gap-1.5 mt-0.5">
                <span className="font-mono-num text-3xl font-bold text-white">{hud.speedMph}</span>
                <span className="text-xs font-bold text-amber-400">MPH</span>
              </div>
            </div>
          )}

          {hud.tennis.active && (
            <div className="bg-[#0c1018]/92 border border-emerald-400/35 rounded-xl px-4 py-3 shadow-xl min-w-[215px]">
              <div className="text-[11px] font-bold text-emerald-400 tracking-wide mb-1.5">
                MIDTOWN TENNIS MATCH
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono-num border-b border-white/10 pb-1.5 mb-1.5">
                <span className="text-slate-400">PLAYER</span>
                <span className="text-center text-slate-400">GAMES</span>
                <span className="text-right text-slate-400">PTS</span>
                <span className="font-sans font-semibold text-white">You</span>
                <span className="text-center text-emerald-300 font-bold">{hud.tennis.playerGames}</span>
                <span className="text-right text-amber-300 font-bold">
                  {tennisPointLabel(hud.tennis.playerPoints, hud.tennis.aiPoints)}
                </span>
                <span className="font-sans font-semibold text-slate-300">Club Pro</span>
                <span className="text-center text-slate-300">{hud.tennis.aiGames}</span>
                <span className="text-right text-slate-200">
                  {tennisPointLabel(hud.tennis.aiPoints, hud.tennis.playerPoints)}
                </span>
              </div>
              <div className="text-xs text-slate-300">{hud.tennis.statusText}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
