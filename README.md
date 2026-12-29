# Beam Duel

Phone laser tag for two players, a shared 3D world for up to twelve, and a solo mode against drones. It runs in the browser and as an iPhone app.

## Play

You need Node 22 or newer. Run these in this folder:

    npm install
    npm run play

It starts the game, makes a public https link with Cloudflare Tunnel and shows a QR code. Scan it with both phones. The link works only while that window is open, and you get a new one each time.

To run it on this computer only, use `npm start` and open http://localhost:3000.

To keep the game online, put this folder on any host that runs Node and supports WebSockets. The start command is `npm start`, and the server reads the `PORT` variable. Run a single instance, because the rooms are kept in memory.

## Coins and the shop

Players win coins by playing and spend them on weapons, skins and players. On the website they can also buy coins with Stripe. Prices and rewards are all in `public/js/rules.js`.

Set these on the host (on Render: your service, then Environment):

- `DATABASE_URL`: a Postgres address. Without it, coins disappear when the server restarts. Render's free Postgres is deleted after a while, so use a database that stays.
- `STRIPE_SECRET_KEY`: the key that starts with `sk_test_` while testing, and `sk_live_` when you sell for real. Never put it in the code or in a chat.
- `STRIPE_WEBHOOK_SECRET`: starts with `whsec_`. In Stripe, add a webhook to `https://your-address/api/stripe` with these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `charge.dispute.created`.

With a live key, nothing is sold until all three are set. Coins can't be bought inside the iPhone app; see `APP-STORE.md`.

- `bank.js`: wallets, prices paid, daily limits
- `shop.js`: the shop's web addresses and Stripe

## iPhone app

You need a Mac with Xcode and Node 22 or newer.

    npm run ios

It packs the game, updates the Xcode project in `ios` and opens it. Duels need a game server address in `app.settings.json`. To test with your own computer, keep `npm run play` open and use its link in a second terminal:

    GAME_SERVER=https://your-link.trycloudflare.com npm run ios

Run it again after every change. `render.yaml` lets you host the server on Render. See `APP-STORE.md` before you publish.

## Where things are

- `build-app.js`: packs the game for the app

- `public/js/rules.js`: weapons, colors, damage, health, round length
- `public/js/hitbox.js`: decides if a shot hits the head, body or a limb
- `public/js/vision.js`: camera, frames and the two AI workers
- `public/js/loader.js`: downloads the AI files with progress and retries
- `public/js/person-worker.js`: finds people (YOLOX, small model first, then the bigger one)
- `public/js/pose-worker.js`, `pose-engine.js`: finds the body joints of your opponent (MediaPipe)
- `ios/App/App/PersonCamera.swift`: iPhone camera and body tracking with Apple Vision
- `public/js/native-vision.js`, `people.js`: use the iPhone tracking in the game
- `public/js/tracker.js`: follows people, picks the target, smooths and corrects for phone movement
- `public/js/armor.js`: armor drawn on the other player
- `public/js/scene.js`: 3D blasters, drones and the start screen
- `public/js/solo.js`: drone waves and bosses
- `public/js/main.js`: screens, controls and HUD
- `world.js`: the online world on the server, with movement checks, hits, bombs, rounds and bots
- `public/js/world-map.js`: the maps, jumping, jump pads and hits, used by the server and the game
- `public/js/world.js`: draws the arena and the fighters
- `play.js`: starts the game and the phone link
- `server.js`: rooms, rounds, health and score

Run the tests with `npm test`.

## Limits

- A duel is for two players. When you tap ready, the game remembers how your friend's clothes look. Someone dressed the same can still be mixed up with them.
- Tap the round clock four times to see tracking speed and boxes.
- Each phone reports its own hits. The server checks damage, fire rate and ammo, but a modified client could still cheat.

## Licenses

`public/models/person.onnx` and `person-fast.onnx` are YOLOX-tiny and YOLOX-nano by Megvii (Apache 2.0) with their weights stored in 8 bits. ONNX Runtime uses the MIT license. `public/models/pose.task` is built from the MediaPipe pose models by Google (Apache 2.0). three.js, ws and qrcode-generator use the MIT license. Barlow Condensed uses the SIL Open Font License.
