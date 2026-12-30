# Setting up accounts and payments

Do the parts in this order. Each part works on its own, and the game keeps running in between. Put keys only in Render, under your service, then Environment. Never put a secret key in the code, in GitHub or in a chat.

## 1. Database

Without this, players and coins disappear when the server restarts, and signing in stays off.

If `DATABASE_URL` is already set in Render, keep it and go on with part 2. The server updates the tables by itself and keeps every wallet.

If not, use the free Postgres that comes with Supabase:

1. Make a project at supabase.com. Save the database password somewhere safe.
2. Press Connect at the top and choose **Session pooler**. Do not use "Direct connection": Render can't reach it. The right address has `pooler.supabase.com` in it, and a dot and your project ID after `postgres`. Copy it and put your password in place of `[YOUR-PASSWORD]`. Use a password with only letters and numbers, or write signs like `@` as `%40`.
3. In Render, add it as `DATABASE_URL`.
4. In Supabase, open Database, then Settings, then SSL Configuration, and download the certificate. Open the file as text and paste all of it into Render as `DATABASE_CA`. This makes the connection encrypted and checked.

Supabase pauses free projects that nobody uses for about a week, so check this before you launch.

## 2. Supabase keys

1. In Supabase, open Project Settings, then API Keys.
2. In Render, add:
   - `SUPABASE_URL`: `https://YOUR-PROJECT.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY`: starts with `sb_publishable_`
   - `SUPABASE_SECRET_KEY`: starts with `sb_secret_`. It is needed to delete accounts.
3. In Supabase, open Authentication, then URL Configuration. Set Site URL to `https://beam-duel.onrender.com` and add this redirect URL: `https://beam-duel.onrender.com/api/auth/callback/*`
4. Under Authentication, Sign In / Providers, leave "Confirm email" on.

A button in the game turns on by itself, at most five minutes after you switch on its provider.

## 3. Google

1. At console.cloud.google.com, make a project and fill in the consent screen (Google Auth Platform). Use only the email and profile scopes.
2. Make an OAuth client of the type Web application. Add this authorized redirect URI: `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
3. In Supabase, open the Google provider, switch it on, and paste the client ID and client secret.
4. Google wants its own G logo on the button. Download it from Google's sign-in branding page and save it as `public/img/google.svg`. The button picks it up.

## 4. Email codes

The website works with the link Supabase puts in its emails, as long as it is opened in the same browser. The iPhone app needs a code instead of a link, and new free Supabase projects can only change the email after step 1.

Supabase's own mail service only sends to members of your team, and only about two mails an hour. For real players you need a mail service (SMTP), for example Resend or Brevo. Both have a free plan, and you need a domain you own.

1. In Supabase, open Authentication, then Emails, then SMTP Settings, and fill in what your mail service gives you.
2. In the email templates "Magic Link" and "Confirm signup", replace the link with the code: `Your Beam Duel code is {{ .Token }}`
3. Under Authentication, Rate Limits, raise the emails per hour when you need to.

## 5. Apple

You need the paid Apple Developer Program.

For the iPhone app:

1. In Xcode, open the App target, then Signing & Capabilities, press + Capability and add Sign in with Apple.
2. In Supabase, open the Apple provider, switch it on, and put `com.abdalqasha.beamduel` in Client IDs.

For the website, also:

3. At developer.apple.com, under Identifiers, make a Services ID, for example `com.abdalqasha.beamduel.web`. Turn on Sign in with Apple. Domain: `YOUR-PROJECT.supabase.co`. Return URL: `https://YOUR-PROJECT.supabase.co/auth/v1/callback`
4. Under Keys, make a key with Sign in with Apple and download the .p8 file. You can only download it once.
5. In Supabase, put the Services ID first in Client IDs, before the app ID, and add the secret made from the key. Supabase's Apple page has a tool for that. The secret ends after six months, so put a reminder in your calendar.

So that deleting an account also takes back Apple's permission, add to Render: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY` (all the text in the .p8 file).

## 6. Selling coins

On the website, with Stripe: set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. The webhook address is `https://beam-duel.onrender.com/api/stripe`, with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded` and `charge.dispute.created`. With a live key nothing is sold until the database is set too.

In the iPhone app, with In-App Purchase:

1. In App Store Connect, sign the Paid Apps agreement and fill in tax and bank details.
2. In Xcode, add the In-App Purchase capability.
3. In App Store Connect, open the app, then In-App Purchases, and make four of the type Consumable:

   | Product ID | Coins | Price |
   | --- | --- | --- |
   | `com.abdalqasha.beamduel.coins.small` | 500 | $1.99 |
   | `com.abdalqasha.beamduel.coins.medium` | 1,400 | $4.99 |
   | `com.abdalqasha.beamduel.coins.large` | 3,200 | $9.99 |
   | `com.abdalqasha.beamduel.coins.huge` | 7,000 | $19.99 |

4. Under App Information, App Store Server Notifications, set both addresses to `https://beam-duel.onrender.com/api/appstore` and choose version 2. This takes coins back after a refund.
5. Test with a sandbox account on a real iPhone. A StoreKit file inside Xcode does not work, because the server only trusts Apple's own signature.
6. When that works, set `APPLE_STORE` to `on` in Render. Until then, the app shows that coins aren't for sale.

Purchases by testers and by Apple's reviewers go through the sandbox and also give coins. That is needed to pass the review.
