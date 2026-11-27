import React, { useEffect } from 'react';

interface TitleScreenProps {
  onStart: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({ onStart }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14 pointer-events-none">
      {/* Subtle measured edge scrim so typography stays razor-sharp against any sky time */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(105deg, rgba(8, 11, 18, 0.82) 0%, rgba(8, 11, 18, 0.42) 45%, rgba(8, 11, 18, 0.12) 100%)',
        }}
      />

      <div className="relative z-10 max-w-xl mt-6 md:mt-12 pointer-events-auto">
        {/* Bespoke inline SVG Midtown Skyline Title Lockup */}
        <svg
          viewBox="0 0 460 128"
          className="w-full max-w-[440px] h-auto mb-5"
          role="img"
          aria-label="Midtown Freeplay"
        >
          <g fill="none" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 48 L12 24 L26 24 L26 48" />
            <path d="M32 48 L32 14 L46 14 L46 48" />
            <path d="M52 48 L52 6 L57 6 L57 2 L61 2 L61 6 L66 6 L66 48" />
            <path d="M72 48 L72 20 L88 20 L88 48" />
            <line x1="6" y1="48" x2="96" y2="48" stroke="#94a3b8" strokeWidth="1.5" />
          </g>
          <text
            x="110"
            y="34"
            fill="#f59e0b"
            fontFamily="Outfit, sans-serif"
            fontSize="14"
            fontWeight="700"
            letterSpacing="3.5"
          >
            NEW YORK CITY SANDBOX
          </text>
          <text
            x="6"
            y="96"
            fill="#f8fafc"
            fontFamily="Outfit, sans-serif"
            fontSize="50"
            fontWeight="800"
            letterSpacing="-1"
          >
            MIDTOWN
          </text>
          <text
            x="8"
            y="122"
            fill="#cbd5e1"
            fontFamily="Outfit, sans-serif"
            fontSize="24"
            fontWeight="600"
            letterSpacing="5.5"
          >
            FREEPLAY
          </text>
        </svg>

        <p className="text-slate-300 text-base md:text-lg leading-relaxed max-w-md mb-8">
          Walk the avenues, sprint across Midtown, commandeer yellow cabs and motorcycles, shop for gear and firearms, or play a live match at Midtown Tennis Club.
        </p>

        <button
          onClick={onStart}
          className="px-8 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display font-bold text-base tracking-wide transition-transform cursor-pointer shadow-lg"
        >
          Enter City
        </button>
      </div>

      {/* Single flat control-hint line */}
      <div className="relative z-10 text-xs md:text-sm text-slate-300 tracking-wide font-medium">
        WASD Move · Shift Run · Space Jump / Drift · E Drive / Shop / Tennis · Click Shoot / Swing · Esc Pause
      </div>
    </div>
  );
};
