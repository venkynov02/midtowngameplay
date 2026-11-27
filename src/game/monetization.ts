import { Capacitor } from '@capacitor/core';
import { AdMob, RewardAdPluginEvents } from '@capacitor-community/admob';

export interface StoreProduct {
  sku: string;
  title: string;
  priceLabel: string;
  cashAmount: number;
  grantsAdFree: boolean;
  description: string;
}

export const STORE_PRODUCTS: StoreProduct[] = [
  {
    sku: 'midtown_cash_3000',
    title: 'Starter Cash Pack',
    priceLabel: '$0.99',
    cashAmount: 3000,
    grantsAdFree: false,
    description: 'Instant +$3,000 in-game cash for weapons, outfits & bodega gear.',
  },
  {
    sku: 'midtown_cash_12000',
    title: 'Midtown Tycoon Bundle',
    priceLabel: '$2.99',
    cashAmount: 12000,
    grantsAdFree: false,
    description: 'Instant +$12,000 cash — unlock every gun and outfit in the city.',
  },
  {
    sku: 'midtown_vip_noads',
    title: 'VIP Ad-Free Upgrade',
    priceLabel: '$2.99',
    cashAmount: 2500,
    grantsAdFree: true,
    description: 'Permanently removes all interstitial ads + grants $2,500 bonus cash.',
  },
];

// Official Google AdMob Android Test Unit IDs (replace via VITE_ADMOB_* env vars for production)
const REWARDED_AD_ID =
  import.meta.env.VITE_ADMOB_REWARDED_ID || 'ca-app-pub-3940256099942544/5224354917';
const INTERSTITIAL_AD_ID =
  import.meta.env.VITE_ADMOB_INTERSTITIAL_ID || 'ca-app-pub-3940256099942544/1033173712';

class MonetizationService {
  private initialized = false;
  private lastInterstitialTime = 0;

  public async init() {
    if (this.initialized) return;
    this.initialized = true;

    if (!Capacitor.isNativePlatform()) return;

    try {
      await AdMob.initialize({
        initializeForTesting: !import.meta.env.VITE_ADMOB_PRODUCTION,
      });
    } catch {
      // Safe fallback if plugin unavailable
    }
  }

  public isNativeAndroid(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  }

  public async showRewardedAd(): Promise<boolean> {
    await this.init();

    if (this.isNativeAndroid()) {
      return new Promise<boolean>((resolve) => {
        let rewarded = false;
        let settled = false;

        const finish = (val: boolean) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };

        AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
          rewarded = true;
        });
        AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
          finish(rewarded);
        });
        AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => {
          finish(false);
        });

        AdMob.prepareRewardVideoAd({ adId: REWARDED_AD_ID })
          .then(() => AdMob.showRewardVideoAd())
          .catch(() => finish(false));
      });
    }

    // Web preview simulation handled visually by StoreModal / HUD preview overlay
    return true;
  }

  public async maybeShowInterstitial(adFree: boolean) {
    if (adFree) return;
    const now = Date.now();
    if (now - this.lastInterstitialTime < 90_000) return;

    await this.init();
    if (!this.isNativeAndroid()) return;

    try {
      this.lastInterstitialTime = now;
      await AdMob.prepareInterstitial({ adId: INTERSTITIAL_AD_ID });
      await AdMob.showInterstitial();
    } catch {
      // Ignore ad load failures silently so gameplay is never interrupted
    }
  }

  public async purchaseProduct(product: StoreProduct): Promise<{ ok: boolean; message: string }> {
    // Bridge hook for Google Play Billing (cordova-plugin-purchase / CdvPurchase) when packaged on Android
    const win = window as unknown as {
      CdvPurchase?: { store?: { get: (sku: string) => { getOffer: () => { order: () => Promise<void> } } } };
    };

    if (this.isNativeAndroid() && win.CdvPurchase?.store) {
      try {
        const prod = win.CdvPurchase.store.get(product.sku);
        const offer = prod?.getOffer();
        if (offer) {
          await offer.order();
          return { ok: true, message: `Purchased ${product.title}` };
        }
      } catch {
        return { ok: false, message: 'Purchase cancelled or unavailable' };
      }
    }

    // Test sandbox unlock in web preview / unconfigured test builds
    return { ok: true, message: `Test Unlock: ${product.title}` };
  }
}

export const monetization = new MonetizationService();
