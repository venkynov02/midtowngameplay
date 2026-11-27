import React from 'react';

interface PauseModalProps {
  onResume: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({ onResume }) => {
  const controls = [
    ['W A S D / Arrows', 'Walk / Steer vehicle / Move on court'],
    ['Shift (hold)', 'Run / Sprint'],
    ['Space', 'Jump / Handbrake Drift / Tennis Swing'],
    ['E', 'Enter or Exit Car & Motorcycle / Open Shop / Play Tennis'],
    ['Mouse Drag', 'Orbit Camera'],
    ['Left Click or F', 'Fire Equipped Gun / Swing Tennis Racket'],
    ['1 – 4 or Q', 'Switch Weapons / Holster'],
    ['G', 'Vehicle Horn'],
    ['H', 'Collapse / Expand Quick World Dock'],
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-xl bg-[#10141d] border border-white/15 shadow-2xl p-6">
        <h2 className="font-display text-2xl font-bold text-white mb-1">Game Paused</h2>
        <p className="text-sm text-slate-400 mb-5">Midtown Freeplay · City Guide & Controls</p>

        <div className="divide-y divide-white/10 border border-white/10 rounded-lg bg-[#151b26] mb-6">
          {controls.map(([key, desc]) => (
            <div key={key} className="flex items-center justify-between px-4 py-2.5 text-sm">
              <span className="font-mono-num text-xs font-semibold text-amber-400">{key}</span>
              <span className="text-slate-300 text-right">{desc}</span>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            onClick={onResume}
            className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer transition-colors"
          >
            Resume Playing
          </button>
        </div>
      </div>
    </div>
  );
};
