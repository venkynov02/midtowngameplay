import React, { useRef, useState } from 'react';
import { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number) => void;
  onRun: (active: boolean) => void;
  onJumpOrDrift: (active: boolean) => void;
  onShoot: (active: boolean) => void;
  onInteract: () => void;
  onHorn: () => void;
  onOrbitCamera: (dx: number, dy: number) => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMove,
  onRun,
  onJumpOrDrift,
  onShoot,
  onInteract,
  onHorn,
  onOrbitCamera,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  const maxRadius = 42;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy });
    // Screen up (-dy) is forward (+Y)
    onMove(dx / maxRadius, -dy / maxRadius);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerId.current = e.pointerId;
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onOrbitCamera(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  const isArmed = hud.equippedWeapon !== 'unarmed' && hud.equippedWeapon !== 'racket' && !hud.inVehicle;
  const showInteract = Boolean(hud.contextPrompt) || hud.inVehicle || hud.tennis.active;

  return (
    <div className="fixed inset-0 z-15 pointer-events-none select-none">
      {/* Right-half transparent touch-drag zone for orbiting camera */}
      <div
        className="absolute top-16 right-0 bottom-24 left-1/2 pointer-events-auto"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left Virtual Thumbstick */}
      <div
        ref={stickRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto absolute left-6 bottom-36 md:bottom-28 w-28 h-28 rounded-full bg-[#0c1018]/75 border-2 border-white/20 flex items-center justify-center shadow-xl touch-none"
      >
        <div className="w-10 h-10 rounded-full border border-white/15 pointer-events-none" />
        <div
          className="absolute w-12 h-12 rounded-full bg-amber-500/90 border-2 border-white/70 shadow-md pointer-events-none"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Buttons Cluster (>= 48px touch targets) */}
      <div className="pointer-events-auto absolute right-6 bottom-32 md:bottom-28 flex flex-col items-end gap-3">
        {/* Top Row: Interact / Exit + Horn (if driving) */}
        <div className="flex items-center gap-3">
          {hud.inVehicle && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onHorn();
              }}
              className="w-14 h-14 rounded-full bg-[#0c1018]/85 border border-white/25 text-white font-display font-bold text-xs active:scale-95 shadow-lg cursor-pointer"
            >
              Horn
            </button>
          )}

          {showInteract && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onInteract();
              }}
              className="min-w-[64px] h-14 px-4 rounded-full bg-amber-500 border-2 border-white/50 text-slate-950 font-display font-bold text-xs active:scale-95 shadow-lg cursor-pointer"
            >
              {hud.inVehicle || hud.tennis.active ? 'Exit' : 'Action'}
            </button>
          )}
        </div>

        {/* Bottom Row: Sprint + Jump/Drift + Shoot/Swing */}
        <div className="flex items-center gap-3">
          {!hud.inVehicle && !hud.tennis.active && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                const next = !sprintLocked;
                setSprintLocked(next);
                onRun(next);
              }}
              className={`w-14 h-14 rounded-full border text-xs font-display font-bold active:scale-95 shadow-lg cursor-pointer ${
                sprintLocked
                  ? 'bg-sky-500 border-white text-slate-950'
                  : 'bg-[#0c1018]/85 border-white/25 text-slate-200'
              }`}
            >
              Run
            </button>
          )}

          {!hud.tennis.active && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onJumpOrDrift(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onJumpOrDrift(false);
              }}
              onPointerCancel={() => onJumpOrDrift(false)}
              className="w-16 h-16 rounded-full bg-[#0c1018]/85 border-2 border-white/25 text-white font-display font-bold text-xs active:scale-95 shadow-lg cursor-pointer"
            >
              {hud.inVehicle ? 'Drift' : 'Jump'}
            </button>
          )}

          {(isArmed || hud.tennis.active) && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onShoot(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onShoot(false);
              }}
              onPointerCancel={() => onShoot(false)}
              className={`w-16 h-16 rounded-full border-2 border-white/60 font-display font-bold text-xs active:scale-95 shadow-lg cursor-pointer ${
                hud.tennis.active ? 'bg-emerald-500 text-slate-950' : 'bg-red-500 text-white'
              }`}
            >
              {hud.tennis.active ? 'Swing' : 'Fire'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
