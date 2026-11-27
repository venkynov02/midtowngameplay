# Midtown Freeplay — Google Play Store Launch Guide

Everything in the web game, mobile touch controls, Capacitor Android config, AdMob hooks, and store artwork is ready in this repository.

## 1. Included Assets & Files
- **Mobile Touch Controls**: `src/components/MobileControls.tsx` (virtual left thumbstick, right-side camera drag, Sprint, Jump/Drift, Interact/Exit, Shoot/Swing, and Horn buttons). Auto-enabled on touch devices and toggleable via the Gamepad icon in the HUD.
- **Monetization & Store Modal**: `src/game/monetization.ts` and `src/components/StoreModal.tsx`
  - Rewarded Video Ad (`+$500` cash) via `@capacitor-community/admob`
  - Interstitial Ads after Tennis / Shop exits (disabled when VIP Ad-Free is owned)
  - In-App Purchase SKUs:
    - `midtown_cash_3000` ($0.99)
    - `midtown_cash_12000` ($2.99)
    - `midtown_vip_noads` ($2.99)
- **Play Store Artwork**:
  - App Icon (1:1): `src/assets/images/playstore_app_icon_1794881262283.jpg`
  - Feature Graphic (16:9): `src/assets/images/playstore_feature_graphic_1794881262467.jpg`
- **Privacy Policy**: `public/privacy-policy.html` (available at `/privacy-policy.html` once hosted).

## 2. Generate Signed Android App Bundle (`.aab`) Locally
Run these commands on your machine with **Node.js** and **Android Studio** installed:

```bash
npm install
npm run build
npx cap sync android
npx cap open android
```

In Android Studio (`android/app/src/main/AndroidManifest.xml`):
1. Confirm `android:screenOrientation="sensorLandscape"` is set on `<activity>`.
2. Add your real AdMob App ID inside `<application>`:
   ```xml
   <meta-data
     android:name="com.google.android.gms.ads.APPLICATION_ID"
     android:value="ca-app-pub-xxxxxxxxxxxxxxxx~yyyyyyyyyy" />
   ```
3. Go to **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)** and sign with your release keystore.

## 3. Production AdMob & Play Billing
1. Create an app in [Google AdMob](https://admob.google.com/) and create one **Rewarded** unit and one **Interstitial** unit.
2. Put those IDs in `.env` before running `npm run build`:
   ```env
   VITE_ADMOB_REWARDED_ID="ca-app-pub-xxxxxxxxxxxxxxxx/1111111111"
   VITE_ADMOB_INTERSTITIAL_ID="ca-app-pub-xxxxxxxxxxxxxxxx/2222222222"
   VITE_ADMOB_PRODUCTION="true"
   ```
3. In Google Play Console → **Monetize → Products → In-app products**, create products matching SKUs `midtown_cash_3000`, `midtown_cash_12000`, and `midtown_vip_noads` and install `cordova-plugin-purchase` when ready for live billing.

## 4. Play Console Submission Checklist
1. Upload the signed `.aab` to **Closed Testing** (new personal developer accounts require 12 testers opted in for 14 days).
2. Upload the App Icon (`512x512` PNG) and Feature Graphic (`1024x500` PNG/JPG) from `src/assets/images/`.
3. Capture 2–4 landscape screenshots (press `H` in-game to collapse the bottom dock for clean shots).
4. Set Privacy Policy URL to your hosted `/privacy-policy.html`.
5. Complete **Data Safety** (Advertising ID via AdMob) and **Content Rating (IARC)** (declare mild/cartoony firearm action).
