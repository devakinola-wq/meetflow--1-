# MeetFlow - Smart Meeting Management System

MeetFlow is a customisation of the **Volt Bootstrap 5 Dashboard** (MIT licence, Themesberg - see `LICENSE.md`).
Volt's sidebar, navbar, cards, tables, typography and responsive behaviour are kept.
Stack: HTML5, CSS3 (Sass), Bootstrap 5 and vanilla ES6 JavaScript. Online accounts and data use **Supabase**.

## How it fits together
Browser (this website) <-> Supabase (sign-in + database). The website talks to Supabase directly with a PUBLIC key
(`src/assets/js/meetflow/config.js`). Privacy comes from row-level security rules in `supabase/schema.sql`: each person can only
read and change their own rows. **Never put a `secret` or `service_role` key in this project.**

## Set up Supabase (once)
1. Create a free project at supabase.com. 2. SQL Editor -> paste `supabase/schema.sql` -> Run (it is safe to run again; it rebuilds the tables).
3. Authentication -> Email provider: turn "Confirm email" off while developing (the app also copes with it on: it tells people to check their email).
4. Copy the Project URL and the publishable (anon) key into `config.js`, then rebuild.

## Run it
- Open `html&css/` (or the minified `dist/`) through a local web server, e.g. VS Code "Live Server", starting at `pages/examples/sign-up.html`.
- Rebuild after editing `src/`: `npm install` once, then `npx gulp build:dev` (-> `html&css/`) or `npx gulp build:dist` (-> `dist/`).
- Putting it online later: upload the contents of `dist/` to a static host (Netlify, Cloudflare Pages, ...).

## Pages (`src/pages/`)
Sign In, Sign Up, Dashboard, All Meetings, Add / Edit Meeting, Upcoming, History, Smart Assistant, Notifications, Settings (+ Volt's 404 and 500).

## JavaScript (`src/assets/js/meetflow/`)
| File | Purpose |
|---|---|
| `config.js` | Supabase URL + public key. |
| `storage.js` | Loads a person's data from Supabase into memory when a page opens, serves reads instantly, and saves only what changed in the background. `flush()` waits for saving to finish. |
| `auth.js` | Sign up / in / out, profile name, password, delete account (Supabase Auth). |
| `platform.js`, `meetings.js`, `history.js`, `notifications.js`, `settings.js` | Link recognition, meetings + status rules, activity history, in-app notifications, preferences. |
| `detection.js` | `ingestNotification()` (reusable) + demo-only simulation. |
| `assistant.js` | Smart Assistant command matching (plain keywords; a real AI is a later step). |
| `ui.js` | Shared page behaviour. Page scripts in `pages/` run inside `MeetFlowUI.onReady(...)`, after sign-in and data loading. |
| `../vendor/supabase.js` | The Supabase library (v2.119.0), kept inside the project. |

## Behaviour worth knowing
- Data is read when a page opens. A change made on another device shows after you reload the page (no live sync yet).
- Saves go to the server in the background. If one fails, a message appears, nothing is lost on screen, and the next change retries.
  Pages that move you elsewhere after saving wait until the save has finished.
- The sign-in email cannot be changed in Settings yet (needs a confirmation email flow).
- Free Supabase projects pause after a period of inactivity; you can resume them from the dashboard.

## Meeting status rules
`upcoming` (future) - `ongoing` (first 60 minutes) - `missed` (window passed, never joined or completed) - `awaiting` (you joined, window passed; stays until YOU mark it completed) - `completed` (only ever set by the user).

## Future Android app
A web page cannot read WhatsApp or other app notifications, so the website only **simulates** detection (dashboard card marked "Demo").
The Android app will use `NotificationListenerService` with explicit permission, sign in to the same Supabase project, and save meetings in the same tables.
The recognition logic to port is `MeetFlowDetection.ingestNotification({ app, title, text })` (link -> platform -> time guess -> meeting).

## Tests (`tests/`)
`cd tests && npm install && ./run-tests.sh` (after `npx gulp build:dev`). The browser tests run the real pages against a **stand-in** for Supabase
(it enforces the same privacy and data rules), so they need no internet but they do **not** prove your real Supabase project is set up correctly. jsdom is not a real browser, so visual layout is not covered.
