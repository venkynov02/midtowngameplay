import React, { useEffect, useState } from 'react';
import { X, Play, CheckCircle2 } from 'lucide-react';
import { monetization, STORE_PRODUCTS, StoreProduct } from '../game/monetization';
import { HudSnapshot } from '../game/types';

interface StoreModalProps {
  hud: HudSnapshot;
  onGrantRewardCash: (amount: number) => void;
  onPurchaseBundle: (cashAmount: number, grantsAdFree: boolean) => void;
  onClose: () => void;
}

export const StoreModal: React.FC<StoreModalProps> = ({
  hud,
  onGrantRewardCash,
  onPurchaseBundle,
  onClose,
}) => {
  const [adPreviewSeconds, setAdPreviewSeconds] = useState<number | null>(null);
  const [busySku, setBusySku] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (adPreviewSeconds === null) return;
    if (adPreviewSeconds <= 0) {
      setAdPreviewSeconds(null);
      onGrantRewardCash(500);
      setStatusMsg('+$500 Rewarded Cash added to your wallet.');
      return;
    }
    const t = window.setTimeout(() => {
      setAdPreviewSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [adPreviewSeconds, onGrantRewardCash]);

  const handleWatchRewardedAd = async () => {
    setStatusMsg(null);
    if (monetization.isNativeAndroid()) {
      setBusySku('rewarded_ad');
      const ok = await monetization.showRewardedAd();
      setBusySku(null);
      if (ok) {
        onGrantRewardCash(500);
        setStatusMsg('+$500 Rewarded Cash added.');
      } else {
        setStatusMsg('Ad unavailable right now. Try again in a moment.');
      }
    } else {
      // Interactive 3-second ad preview in Web browser
      setAdPreviewSeconds(3);
    }
  };

  const handleBuyProduct = async (product: StoreProduct) => {
    setStatusMsg(null);
    setBusySku(product.sku);
    const res = await monetization.purchaseProduct(product);
    setBusySku(null);
    if (res.ok) {
      onPurchaseBundle(product.cashAmount, product.grantsAdFree);
      setStatusMsg(res.message);
    } else {
      setStatusMsg(res.message);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl rounded-xl bg-[#10141d] border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Midtown Store & Rewards</h2>
            <p className="text-sm text-slate-400">Free rewarded cash & Google Play Store bundles</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-num text-lg font-bold text-emerald-400">
              ${hud.cash.toLocaleString()}
            </span>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close store"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {adPreviewSeconds !== null ? (
            <div className="p-6 rounded-xl bg-[#161c28] border border-amber-400/40 text-center space-y-2">
              <div className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                Rewarded Video Ad Preview
              </div>
              <div className="font-display text-2xl font-bold text-white">
                Reward ready in {adPreviewSeconds}s
              </div>
              <p className="text-sm text-slate-400">
                On Android builds, this plays your live Google AdMob Rewarded Video unit.
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#16202a] border border-emerald-500/35">
              <div>
                <div className="font-display font-bold text-base text-white">
                  Free +$500 Street Cash
                </div>
                <p className="text-sm text-slate-300 mt-0.5">
                  Watch a short rewarded video ad to earn instant cash.
                </p>
              </div>
              <button
                onClick={handleWatchRewardedAd}
                disabled={busySku !== null}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Watch Ad
              </button>
            </div>
          )}

          <div className="space-y-3">
            {STORE_PRODUCTS.map((prod) => {
              const isOwnedVip = prod.grantsAdFree && hud.adFree;
              return (
                <div
                  key={prod.sku}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl bg-[#161c28] border border-white/10"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-base text-white">{prod.title}</span>
                      <span className="text-xs font-mono-num text-slate-400">{prod.sku}</span>
                    </div>
                    <p className="text-sm text-slate-400 mt-0.5">{prod.description}</p>
                  </div>

                  <button
                    onClick={() => handleBuyProduct(prod)}
                    disabled={isOwnedVip || busySku !== null}
                    className={`px-4 py-2 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1.5 ${
                      isOwnedVip
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-default'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    {isOwnedVip ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Active
                      </>
                    ) : (
                      prod.priceLabel
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {statusMsg && (
            <div className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-4 py-2">
              {statusMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
