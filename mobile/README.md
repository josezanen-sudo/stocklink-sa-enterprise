# StockLink SA — mobile app

StockLink SA's Android and iOS apps use the existing React/Vite marketplace and the same Supabase project. The Capacitor native shells package the built web application locally; they do not create a second database or copy customer data into a separate service.

## App identity

- App name: StockLink SA
- Android/iOS bundle ID: `za.co.stocklinksa.app`
- Web build directory: `dist`
- Native runtime: Capacitor 9

## Build locally

Install Node.js 24, Android Studio/Android SDK for Android, and Xcode 27 for iOS.

```bash
npm install
npm run build
npx cap add android
npx cap add ios
npx cap sync
```

Open the native projects:

```bash
npx cap open android
npx cap open ios
```

After changing the React app, run `npm run mobile:sync` to rebuild and copy the latest web assets into the native projects.

## Automated builds

The GitHub Actions workflow `.github/workflows/mobile-build.yml` builds:
- an Android debug APK, available as a workflow artifact;
- an iOS Simulator app, available as a workflow artifact.

The iOS Simulator build is not an App Store IPA. Publishing to Google Play requires a signed Android release and Play Console account. Publishing to Apple's App Store requires Apple Developer Program membership, signing credentials, store listing information, and App Review.

## Before public release

1. Confirm Supabase Auth email confirmation and password-reset redirects work inside the installed native apps. Add the final app callback URL(s) to Supabase Auth's redirect allow-list once the native deep-link scheme has been finalised.
2. Test login, signup, password reset, uploads, map/location permission, order placement, tracking, cancellation, reviews, disputes, and admin account management on real Android and iPhone devices.
3. Add branded production app icons and splash screens in all required platform sizes.
4. Add push notifications only after deciding the notification provider and permission/consent flow.
5. Complete privacy disclosures, support contact details, and store privacy/data-safety forms.

Do not put Supabase service-role keys or other server secrets in the mobile app. The app must use only the existing public/publishable client configuration and rely on Supabase RLS and protected server-side functions for authorization.
