# WAR ZONE: SURVIVAL — Browser 3D FPS Game

> A browser-based 3D first-person survival shooter built with Next.js, React Three Fiber, Three.js, and TypeScript. Fight enemy waves, buy weapons, upgrade perks, collect power-ups, and survive inside a procedural city warzone.

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-3D-black?logo=threedotjs)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38BDF8?logo=tailwindcss&logoColor=white)
![Deploy](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel)

---

## What is WAR ZONE: SURVIVAL?

**WAR ZONE: SURVIVAL** is a fully playable web-based FPS survival game where the player fights through escalating waves of enemies in a generated 3D city. It is not a static landing page or a simple UI prototype — the project includes real-time first-person controls, enemy AI, weapons, upgrades, power-ups, a shop system, a minimap, hit feedback, sound effects, and a complete game loop.

The game runs directly in the browser using React and Three.js. No database, login system, backend service, or API key is required to play.

It ships with a complete survival loop:

| # | System | What it does | Player impact |
|---|--------|--------------|---------------|
| 1 | First-person controller | Pointer-lock aiming, WASD movement, sprinting, shooting, reloading | Makes the game feel like a real FPS |
| 2 | Wave survival | Enemies spawn in increasingly difficult waves | Creates progression and pressure |
| 3 | Armory shop | Buy and equip stronger weapons during the match | Adds strategy between waves |
| 4 | Upgrade system | Improve armor, movement speed, money gain, and regeneration | Lets the player build stronger over time |
| 5 | Enemy variants | Soldier, Scout, and Heavy enemies with different behavior and stats | Keeps combat varied |
| 6 | Power-ups | Health, shield, rapid fire, and money drops | Rewards aggressive play |
| 7 | HUD + minimap | Shows health, ammo, score, kills, enemies, compass, and wave status | Keeps combat readable |
| 8 | Web audio engine | Synthesized gunshots, reloads, hits, enemy shots, and wave sounds | Adds feedback without external assets |

---

## Why this project matters

This project demonstrates how a browser game can be built with modern web technology while still feeling interactive, animated, and game-like. Everything is implemented inside a deployable Next.js app, making it easy to inspect, fork, modify, and publish.

Key engineering highlights:

- **Real-time 3D rendering** with React Three Fiber and Three.js.
- **Client-side FPS gameplay** with pointer-lock camera controls.
- **Procedural city generation** with buildings, windows, roads, street lights, and shadows.
- **Deterministic game systems** for weapons, upgrades, wave spawning, enemy movement, and scoring.
- **No required backend** — the game can run as a static-friendly web app.
- **Vercel-ready deployment** using the standard Next.js build pipeline.

---

## Gameplay features

### 1. Survival wave combat

The core mode is wave-based survival. Each new wave increases the number of enemies and gradually introduces stronger enemy types. Between waves, the player gets a short preparation window to open the shop, buy weapons, and upgrade stats.

Enemy difficulty scales through:

- Enemy count per wave
- Enemy health scaling
- Enemy movement speed scaling
- Scout and Heavy enemy variants
- Enemy shooting behavior
- Player damage pressure over time

### 2. Four weapon classes

The game includes four weapon types with different damage, fire rate, magazine size, range, spread, recoil, and purchase cost.

| Weapon | Role | Strength | Trade-off |
|--------|------|----------|-----------|
| Pistol | Starting weapon | Free, reliable, simple | Lower damage and magazine size |
| Assault Rifle | General-purpose primary | Fast fire rate and good magazine capacity | Requires money to unlock |
| Shotgun | Close-range burst weapon | Multiple pellets and high close-range damage | Short range and slower fire rate |
| Sniper Rifle | Precision weapon | High damage and long range | Small magazine and slow fire rate |

### 3. Armory and upgrades

Money earned from kills can be spent in the in-game armory. The shop is designed as a tactical break between waves, letting players decide whether to buy new weapons or invest in long-term upgrades.

| Upgrade | Effect | Max Level |
|---------|--------|-----------|
| Armor Plating | Increases maximum HP | 5 |
| Quick Steps | Increases movement speed | 4 |
| Scavenger | Increases money earned from kills | 4 |
| Regeneration | Adds passive HP regeneration | 3 |

### 4. Enemy classes

The enemies are designed to create different combat situations:

| Enemy | Behavior | Threat |
|-------|----------|--------|
| Soldier | Standard enemy type | Balanced health, speed, and damage |
| Scout | Fast and aggressive | Low HP but closes distance quickly |
| Heavy | Slow but durable | Higher HP and stronger pressure |

### 5. Combat feedback

The game includes multiple feedback systems to make combat easier to read:

- Muzzle flash when firing
- Weapon recoil animation
- Hit markers and kill markers
- Enemy hit flash
- Kill feed
- Damage direction indicator
- Enemy bullet tracer effects
- Kill explosions
- Wave announcement overlay
- New high score notification

### 6. Procedural 3D city arena

The map is generated from city-block logic, producing a playable urban warzone with roads, buildings, windows, rooftops, street lights, and open combat spaces. The city is built directly in Three.js geometry, so the game does not depend on external 3D asset packs.

---

## Controls

| Key / Input | Action |
|-------------|--------|
| `W A S D` | Move |
| Mouse | Aim / look around |
| Left Click | Shoot |
| `Shift` | Sprint |
| `R` | Reload |
| `1` | Equip pistol |
| `2` | Equip assault rifle |
| `3` | Equip shotgun |
| `4` | Equip sniper rifle |
| `B` | Open / close armory shop |
| `K` | Show cursor for shop interaction |
| `ESC` | Release pointer lock |

---

## Tech stack

| Layer | Choice |
|-------|--------|
| Framework | Next.js 16 App Router |
| UI runtime | React 19 |
| Language | TypeScript 5 |
| 3D rendering | Three.js + React Three Fiber |
| 3D helpers | React Three Drei |
| Styling | Tailwind CSS 4 |
| UI components | Radix UI primitives + custom components |
| Animations | Framer Motion |
| Icons | Lucide React |
| Audio | Browser Web Audio API |
| Deployment | Vercel |
| Backend | None required for gameplay |

---

## Quick start

Node.js 20+ is recommended.

```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev

# 3. Open the game
http://localhost:3000
```

Production build:

```bash
npm run build
npm run start
```

That is the full setup. No `.env`, no API keys, no database, and no external game server are required.

---

## Deploy to Vercel

### Option A — Deploy from GitHub

1. Push this project to a GitHub repository.
2. Open Vercel and choose **Add New Project**.
3. Import the GitHub repository.
4. Framework preset: **Next.js**.
5. Build command: `npm run build`.
6. Install command: `npm install`.
7. Click **Deploy**.

Vercel will detect the Next.js app automatically and publish the game as a live web app.

### Option B — Deploy with Vercel CLI

```bash
npm i -g vercel
vercel
```

Follow the prompts, then run a production deployment:

```bash
vercel --prod
```

---

## Project structure

```txt
war-zone-fps/
├── public/
│   ├── logo.svg                 # Project logo
│   └── robots.txt               # Basic crawler config
├── src/
│   ├── app/
│   │   ├── layout.tsx           # Root app layout and metadata
│   │   ├── page.tsx             # Main FPS game implementation
│   │   ├── globals.css          # Tailwind theme, animations, custom effects
│   │   └── api/
│   │       └── route.ts         # Basic API route placeholder
│   ├── components/
│   │   └── ui/                  # Reusable UI primitives
│   ├── hooks/                   # Utility hooks
│   └── lib/
│       ├── db.ts                # Placeholder database helper
│       └── utils.ts             # Shared utility helpers
├── components.json              # UI component configuration
├── eslint.config.mjs            # ESLint configuration
├── next.config.ts               # Next.js configuration
├── package.json                 # Scripts and dependencies
├── postcss.config.mjs           # PostCSS / Tailwind configuration
├── tailwind.config.ts           # Tailwind configuration
└── tsconfig.json                # TypeScript configuration
```

---

## Main implementation notes

The current game logic is concentrated in `src/app/page.tsx`. It includes:

- Weapon definitions
- Upgrade definitions
- Web audio sound engine
- City generation
- Building models
- Enemy models
- Enemy bullet tracers
- Kill explosion effects
- Power-up models
- First-person controller
- Minimap renderer
- Damage indicator
- Shop UI
- Game state management
- Start, playing, and game-over screens

This makes the project easy to review because the full gameplay loop is visible in one place. Future versions can split these systems into separate files such as `lib/weapons.ts`, `lib/enemies.ts`, `components/game/HUD.tsx`, and `components/game/Shop.tsx`.

---

## Extending the game

### Add a new weapon

Add another entry inside the `WEAPONS` object:

```ts
laser: {
  name: 'Laser Rifle',
  damage: 28,
  fireRate: 140,
  magSize: 24,
  reserveAmmo: 120,
  reloadTime: 1800,
  range: 160,
  spread: 0.006,
  price: 750,
  color: '#22d3ee',
  recoilAmount: 0.04,
  pellets: 1,
}
```

Then add the weapon key to `WEAPON_KEYS` and create a matching weapon model component.

### Add a new enemy type

Extend the enemy type union and spawn logic:

```ts
type EnemyType = 'soldier' | 'heavy' | 'scout' | 'sniper';
```

Then define its health, speed, color, reward, and behavior inside the wave spawning system.

### Add a new upgrade

Add a new entry to the `UPGRADES` array:

```ts
{
  name: 'Ammo Expert',
  description: '+20% reserve ammo per level',
  price: 180,
  maxLevel: 4,
  icon: '🎒',
}
```

Then connect the upgrade level to the relevant gameplay calculation.

---

## Performance notes

The project is designed to run in the browser without external game assets. For smoother performance on lower-end devices, future improvements could include:

- Splitting large game systems into memoized components
- Object pooling for bullets, explosions, and hit markers
- Lower-detail building meshes for distant objects
- Reduced shadow resolution on mobile devices
- Optional graphics quality settings
- Separate game-state reducer for easier optimization

---

## Suggested repository description

```txt
Browser-based 3D FPS survival game built with Next.js, React Three Fiber, Three.js, and TypeScript. Fight enemy waves, buy weapons, upgrade perks, collect power-ups, and survive a procedural city warzone.
```

---

## License

MIT. Use it, fork it, modify it, and ship it.

---

## About

WAR ZONE: SURVIVAL was built as a playable browser FPS experiment using modern React and 3D web technologies. The project shows that a complete game loop — movement, weapons, enemies, upgrades, score, audio, visual feedback, and deployment — can live inside a clean Next.js codebase.

It is a strong starting point for anyone who wants to build a browser shooter, experiment with React Three Fiber, or deploy an interactive 3D game to Vercel.
