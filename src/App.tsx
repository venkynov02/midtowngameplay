import { useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { ShopModal } from './components/ShopModal';
import { StoreModal } from './components/StoreModal';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine } from './game/GameEngine';
import { HudSnapshot } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new GameEngine(mountRef.current, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b0e14]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {hud?.phase === 'title' && (
        <TitleScreen onStart={() => engineRef.current?.startGame()} />
      )}

      {hud && hud.phase !== 'title' && (
        <GameHUD
          hud={hud}
          touchEnabled={touchEnabled}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          onOpenStore={() => engineRef.current?.openStore()}
          onToggleMute={() => engineRef.current?.setMuted(!hud.muted)}
          onPause={() => engineRef.current?.togglePause()}
          onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
          onSetTime={(h, auto) => engineRef.current?.setTimeOfDay(h, auto)}
          onToggleAutoTime={(auto) => engineRef.current?.setAutoCycleTime(auto)}
          onSetWeather={(w, auto) => engineRef.current?.setWeather(w, auto)}
          onToggleAutoWeather={(auto) => engineRef.current?.setAutoWeather(auto)}
          onTeleport={(t) => engineRef.current?.teleportTo(t)}
          onSpawnVehicle={(k) => engineRef.current?.spawnPlayerVehicle(k)}
        />
      )}

      {hud?.phase === 'playing' && touchEnabled && (
        <MobileControls
          hud={hud}
          onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onRun={(active) => engineRef.current?.setTouchRun(active)}
          onJumpOrDrift={(active) => engineRef.current?.triggerJumpOrDrift(active)}
          onShoot={(active) => engineRef.current?.setTouchShoot(active)}
          onInteract={() => engineRef.current?.triggerInteract()}
          onHorn={() => engineRef.current?.triggerHorn()}
          onOrbitCamera={(dx, dy) => engineRef.current?.orbitCameraBy(dx, dy)}
        />
      )}

      {hud?.phase === 'shop' && hud.activeShop && (
        <ShopModal
          shopId={hud.activeShop}
          hud={hud}
          onBuyWeapon={(id) => engineRef.current?.buyWeapon(id)}
          onBuyOutfit={(id) => engineRef.current?.buyOrEquipOutfit(id)}
          onBuyBodega={(id) => engineRef.current?.buyBodegaItem(id)}
          onClose={() => engineRef.current?.closeShop()}
        />
      )}

      {hud?.phase === 'store' && (
        <StoreModal
          hud={hud}
          onGrantRewardCash={(amt) => engineRef.current?.grantRewardedCash(amt)}
          onPurchaseBundle={(cashAmt, adFree) =>
            engineRef.current?.applyStorePurchase(cashAmt, adFree)
          }
          onClose={() => engineRef.current?.closeStore()}
        />
      )}

      {hud?.phase === 'paused' && (
        <PauseModal onResume={() => engineRef.current?.togglePause()} />
      )}
    </div>
  );
}
