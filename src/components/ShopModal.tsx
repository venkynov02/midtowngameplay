import React from 'react';
import { X, Check } from 'lucide-react';
import { BODEGA_ITEMS, HudSnapshot, OUTFITS, ShopId, WEAPONS, WeaponId } from '../game/types';

interface ShopModalProps {
  shopId: ShopId;
  hud: HudSnapshot;
  onBuyWeapon: (id: Exclude<WeaponId, 'unarmed' | 'racket'>) => void;
  onBuyOutfit: (id: string) => void;
  onBuyBodega: (id: string) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  shopId,
  hud,
  onBuyWeapon,
  onBuyOutfit,
  onBuyBodega,
  onClose,
}) => {
  const titles: Record<ShopId, { name: string; sub: string }> = {
    armory: { name: '2nd Ave Armory', sub: 'Licensed street defense firearms & ammunition' },
    boutique: { name: 'SoHo Outfitters', sub: 'Custom Midtown apparel, shades & sprint footwear' },
    bodega: { name: 'Midtown Bodega', sub: 'Hot coffee, NYC slices & tactical protection' },
  };

  const meta = titles[shopId];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-[#10141d] border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold text-white">{meta.name}</h2>
            <p className="text-sm text-slate-400">{meta.sub}</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="font-mono-num text-lg font-bold text-emerald-400">
              ${hud.cash.toLocaleString()}
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Close shop"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 grid gap-3 max-h-[65vh] overflow-y-auto">
          {shopId === 'armory' &&
            (Object.keys(WEAPONS) as Exclude<WeaponId, 'unarmed' | 'racket'>[]).map((wId) => {
              const spec = WEAPONS[wId];
              const owned = hud.ownedWeapons.includes(wId);
              const cost = owned ? spec.ammoPackPrice : spec.price;
              const canAfford = hud.cash >= cost;
              return (
                <div
                  key={wId}
                  className="flex items-center justify-between gap-4 p-4 rounded-lg bg-[#161c28] border border-white/10"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-display font-bold text-base text-white">{spec.name}</span>
                      {owned && (
                        <span className="text-xs font-mono-num text-emerald-400">
                          Owned · {hud.ammo[wId]} rds
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-400 mt-0.5">{spec.description}</p>
                  </div>
                  <button
                    onClick={() => onBuyWeapon(wId)}
                    disabled={!canAfford}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      canAfford
                        ? 'bg-red-500 hover:bg-red-400 text-white'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {owned ? `Buy +${spec.ammoPackAmount} Ammo · $${cost}` : `Buy · $${cost}`}
                  </button>
                </div>
              );
            })}

          {shopId === 'boutique' &&
            OUTFITS.map((item) => {
              const owned = hud.ownedOutfits.includes(item.id);
              const equipped = hud.activeOutfitId === item.id;
              const canAfford = hud.cash >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-lg bg-[#161c28] border border-white/10"
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-9 h-9 rounded-md border border-white/20 shrink-0"
                      style={{ backgroundColor: `#${item.jacketColor.toString(16).padStart(6, '0')}` }}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-base text-white">{item.name}</span>
                        {item.speedBonus > 0 && (
                          <span className="text-xs text-sky-400 font-medium">
                            +{item.speedBonus.toFixed(1)} Sprint
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-400 mt-0.5">{item.description}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => onBuyOutfit(item.id)}
                    disabled={!owned && !canAfford}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1.5 ${
                      equipped
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : owned
                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                        : canAfford
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {equipped ? (
                      <>
                        <Check className="w-4 h-4" /> Equipped
                      </>
                    ) : owned ? (
                      'Equip'
                    ) : (
                      `Buy · $${item.price}`
                    )}
                  </button>
                </div>
              );
            })}

          {shopId === 'bodega' &&
            BODEGA_ITEMS.map((item) => {
              const canAfford = hud.cash >= item.price;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 p-4 rounded-lg bg-[#161c28] border border-white/10"
                >
                  <div>
                    <div className="font-display font-bold text-base text-white">{item.name}</div>
                    <p className="text-sm text-slate-400 mt-0.5">{item.description}</p>
                  </div>
                  <button
                    onClick={() => onBuyBodega(item.id)}
                    disabled={!canAfford}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      canAfford
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Buy · $${item.price}
                  </button>
                </div>
              );
            })}
        </div>

        <div className="px-6 py-3 bg-[#0c0f16] border-t border-white/10 flex justify-between items-center text-xs text-slate-400">
          <span>Press Esc or click Close to return to the street</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
          >
            Back to Street
          </button>
        </div>
      </div>
    </div>
  );
};
