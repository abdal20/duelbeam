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
- 3.1.1 Buying things: coins are only sold on the website. The app doesn't sell them or link to the website, and everything can be won by playing. To sell coins in the app, add Apple's In-App Purchase. Apple may also ask about coins that were bought on the website and moved into the app with a wallet code, so add In-App Purchase before you promote that.
- 5.1 Privacy: no sign-up, ads or tracking. Video stays on the phone. The privacy policy is linked on the start screen.

Apple makes the final decision, so this lowers the risk but is not a promise.

## What to enter

- Privacy policy address: your server address followed by `/privacy.html`
- Kids Category: no
- Say yes if Apple asks whether players can meet other people online.
- Age rating: answer Apple's questions honestly. Say yes to frequent cartoon or fantasy violence, and no to realistic violence.
- App privacy: read Apple's definition of collected data. The server keeps player names only while a duel is open. It also keeps a wallet for each player with coins, unlocked items and purchases, so declare purchase history and a user ID if Apple's definition covers it. If your host keeps logs with IP addresses, check whether you need to declare them.

## Note for the reviewer

Beam Duel is laser tag for two phones. To test it alone, tap Fight drones and turn the phone to find them. The World mode also works alone: tap World, then Play online, and bots join. To test a duel, use two devices: tap Duel on the first and enter its code on the second. The camera picture is processed on the device to find the other player. It is never saved or sent.
