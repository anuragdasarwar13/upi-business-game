# Mobile release guide

The Android and iOS projects bundle the local game and connect online rooms to https://upi-business-game.vercel.app. The web deployment must have its Upstash room storage connected. Set `VYAPAR_API_BASE` when building web assets to use a different deployment.

## Project setup

Install Node.js 24 or newer. From the repository root run

```sh
npm ci
npm run mobile:web
```

The app identifier is `com.vyaparpay.game`. Confirm it is available and suitable for your publisher before creating store records. If changing it, update the Capacitor configuration and both native projects before the first release.

## Google Play

1. Install Android Studio and the Android SDK platform specified in `android/variables.gradle`.
2. Run `npm run mobile:android`, then open the `android` folder in Android Studio.
3. Build a signed Android App Bundle from **Build > Generate Signed App Bundle / APK**. Use a release key owned by the publisher and keep its backup.
4. In Play Console, create the game, upload the AAB to a testing track, and complete the store listing, content rating, data safety, target audience, privacy policy and other requested declarations.
5. Complete any testing and production access requirements shown in your account, then submit the production release for review.

Google currently charges a US$25 one time registration fee. New personal accounts may need a closed test with at least 12 opted in testers for 14 continuous days before applying for production access. Check the console for your account’s requirements.

## Apple App Store

1. On a Mac, install Xcode and its command line tools. Capacitor 9 requires Xcode 27 or newer.
2. Run `npm ci` and `npm run mobile:ios`.
3. Open `ios/App/App.xcodeproj` in Xcode. Select the publisher’s Apple Developer team and configure signing.
4. Build an archive and upload it to App Store Connect. Add the build to the app version, upload screenshots from the actual app, complete app privacy and age rating information, and submit for review.

Apple Developer Program membership is US$99 per year or local equivalent. The publisher must enroll and handle agreements and payment.

## Listing materials

The `store-assets` folder includes the 1024 pixel Apple icon, 512 pixel Play icon and Play feature graphic. Capture real device or simulator screenshots for each store. The privacy policy is at `/privacy.html` after the web deployment includes this release. Review the policy and store declarations against the final app and service configuration before submitting.

Suggested title: Vyapar Pay

Suggested short description: Buy Indian cities, manage pretend rupees and play with friends.

Suggested description: Roll the dice and build your city portfolio in Vyapar Pay, an Indian business board game. Play locally with computer opponents or share a room code to play with friends. Buy cities, collect rent, manage loans and follow every transaction in the passbook. All money and UPI IDs in the game are fictional.

## Release status

Native project sources and artwork are prepared. Signed store builds, device screenshots, publisher enrollment and store review remain to be completed on the relevant platforms.

Official guides

- https://capacitorjs.com/docs/getting-started/environment-setup
- https://support.google.com/googleplay/android-developer/answer/9859152
- https://support.google.com/googleplay/android-developer/answer/14151465
- https://developer.apple.com/programs/enroll/
- https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/
