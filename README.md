<p align="center">
  <img src="public/crewbase.svg" width="88" alt="Crewbase">
</p>

<h1 align="center">Crewbase</h1>

<p align="center">
  Production management tools for film shoots and live events,<br>
  built by a location manager for crews.
</p>

<p align="center">
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-f38020">
  <img alt="No framework" src="https://img.shields.io/badge/framework-none-45de9c">
  <img alt="FR / EN" src="https://img.shields.io/badge/languages-FR%20%7C%20EN-4b5563">
  <img alt="MIT license" src="https://img.shields.io/badge/license-MIT-4b5563">
</p>

---

On a shoot or an event, the production office spends hours on things that should take minutes: collecting meal orders over WhatsApp, chasing the teams who forgot, copying everything into a message for the restaurant. Crewbase turns that work into a few taps, on the phone you already have in your hand.

## Tools

| Tool | Status | What it does |
| --- | --- | --- |
| **Meals** | In use on real productions | Teams order their meals from a link; the location manager follows, locks and sends the orders. |
| **Crew table** | In progress | Shopping lists for the crew table, scaled to headcount and conditions, with a report that learns from each project. |
| **Settings** | In use | Production, branding, dates, venue and the contact shown to the teams. |

More production tools will join over time.

## Meals, in short

**For team leads**
- One secret link per team: no account, no password, no app to install.
- The next meal first: pick the dishes, check the cart, send. Changes stay possible until the deadline.
- French or English, chosen on the first visit. Light or dark theme.
- The page refreshes itself and warns when a meal is locked or a restaurant changes.

**For the location manager**
- One console for every project: shoots, series, commercials, congresses, live recordings.
- Live follow-up per meal: who ordered, who is late, how many people and dishes.
- Ready-to-send WhatsApp messages: the restaurant order, the meal announcement, a reminder to each late team.
- Restaurants and menus with prices, options and availability; several sittings per meal.
- Meals report, CSV exports, and a full backup and restore of each project.
- Duplicate a project to start the next one with the same restaurants and teams.

**Safe by design**
- The server checks every order again: missing options, unavailable dish, locked meal.
- Two people editing at the same time never overwrite each other.
- Orders affected by a menu change are flagged to be redone instead of silently going wrong.
- Team leads' personal data is limited to a name and a phone number, and erased 7 days after the last meal.

## How it is built

- **One Cloudflare Worker** with a single **Durable Object** that stores everything: no external database.
- **Plain JavaScript modules** in the browser: no framework, no build step, no client-side dependency.
- Mobile first, with a design system based on OKLCH tokens (Night theme for the console, Day and Night for team pages).
- The console reloads itself when a new version goes live, once nothing is being edited.

```
src/worker.js      API, storage, validation (Worker + Durable Object)
public/admin.*     Location manager console
public/app.js      Team lead pages (e.html)
public/shared.js   Code shared by the browser and the Worker
public/regie*.js   Crew table tool
public/legal.html  Legal notice and privacy
```

## Run it locally

You need [Node.js](https://nodejs.org) 20 or later.

```sh
npm install
echo "ADMIN_PASSWORD=choose-a-password" > .dev.vars
npm run dev
```

Then open <http://localhost:8787/admin> and sign in with that password. Team pages open from the links shown in the console.

## Deploy

With a Cloudflare account:

```sh
npx wrangler login
npx wrangler secret put ADMIN_PASSWORD
npm run deploy
```

The Worker name is set in `wrangler.jsonc`.

## License

[MIT](LICENSE). Made by Joseph Girardi, a location manager building the tools missing on set.
