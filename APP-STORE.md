# App Store notes

## Before you send it to Apple

- Join the Apple Developer Program.
- Put your email in `public/privacy.html` where it says CONTACT_EMAIL.
- Put the game online and write its https address in `app.settings.json`. Use a server that never sleeps, because a reviewer who can't start a duel may reject the app.
- Make sure the name Beam Duel is free in App Store Connect.
- The app ID is `com.abdalqasha.beamduel`. You can't change it after the first upload.
- Take the screenshots from the app. Everyone in them must agree to it.

## How the app follows the rules

- 1.1 Violence: the blasters are laser tag toys with invented names, orange tips, glowing strips and beams, and several are plainly silly (a rubber duck, a banana, a bubble maker). None copies a real brand or model. Players are tagged. Bombs are glowing energy balls that knock robots back. There is no blood, injury or death.
- 1.4 Safety: the rules screen appears before the first game and can be opened again from the start screen.
- 2.5.2 No downloaded code: the game and the AI files are inside the app.
- 4.2 More than a website: it uses the camera, motion and haptics, and drones work with no internet.
- 1.2 Other people's content: strangers in the online world only see made-up names, and there is no chat. Typed names appear only to people who have the code.
- 3.1.1 and 3.1.3(b) Buying things: in the app, coins are only sold with Apple's In-App Purchase, and there is no link to the website shop. Coins bought on the website also work in the app. Apple allows that only if the same coins are on sale in the app too, so turn on In-App Purchase (`SETUP.md`, part 6) before you release an app with accounts. There are no loot boxes, and coins never expire.
- 4.8 Signing in: Google is offered, so Sign in with Apple is offered too.
- 5.1 Privacy: nobody has to sign up to play, and there are no ads or tracking. Accounts can be deleted inside the app: Profile, Account, Delete account. Video stays on the phone. The privacy policy is linked on the start screen.

Apple makes the final decision, so this lowers the risk but is not a promise.

## What to enter

- Privacy policy address: your server address followed by `/privacy.html`
- Kids Category: no
- Say yes if Apple asks whether players can meet other people online.
- Age rating: answer Apple's questions honestly. Say yes to frequent cartoon or fantasy violence, and no to realistic violence.
- App privacy: declare email address (only if you turn on signing in), user ID, purchase history and gameplay content, all linked to the user, for app functionality, not for tracking. `PrivacyInfo.xcprivacy` says the same. If your host keeps logs with IP addresses, check whether you need to declare them.

## Note for the reviewer

Beam Duel is laser tag for two phones. To test it alone, tap Fight drones and turn the phone to find them. The World mode also works alone: tap World, then Play online, and bots join. To test a duel, use two devices: tap Duel on the first and enter its code on the second. The camera picture is processed on the device to find the other player. It is never saved or sent.
