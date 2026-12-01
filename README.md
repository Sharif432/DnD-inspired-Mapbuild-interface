# Bastion Grid — Tactical D&D Encounter Designer

**Bastion Grid** is a top-down tactical D&D encounter map designer built around chessboard grids, sculpted Staunton chess pieces for combatants, grooved checker discs for interactive objects and traps, line-of-sight Fog of War, real-time DM-to-Player sync via Upstash Redis, and pixel-aligned Digital Tabletop (VTT) exports.

---

## Table of Contents

1. [Core Concepts](#1-core-concepts)
2. [How to Use Bastion Grid](#2-how-to-use-bastion-grid)
3. [Fog of War & Line of Sight](#3-fog-of-war--line-of-sight)
4. [DM View, Player View & Upstash Storage Sync](#4-dm-view-player-view--upstash-storage-sync)
5. [VTT Export Formats](#5-vtt-export-formats)
6. [Keyboard Shortcuts](#6-keyboard-shortcuts)
7. [Local Development](#7-local-development)
8. [Environment Variables (Vercel & Upstash)](#8-environment-variables-vercel--upstash)
9. [Publishing to GitHub & Vercel](#9-publishing-to-github--vercel)

---

## 1. Core Concepts

| Tabletop Element | Visual Representation | Tactical Role |
| :--- | :--- | :--- |
| **Chessboard Grid** | Alternating high-contrast squares (`5 ft × 5 ft`) | Spatial positioning, range measurement, and modular terrain |
| **Chess Pieces** | Top-down Staunton silhouettes (`King` – `Pawn`) | Combatant markers across **Party**, **Hostile**, and **Neutral** factions |
| **Checker Pieces** | Concentric grooved circular discs | Interactive objects: **Loot**, **Traps**, **Mechanisms**, and **Cover** |

---

## 2. How to Use Bastion Grid

### A. Building Modular Terrain
1. Open the **Terrain** tab in the left palette.
2. Choose a tile and click or drag across grid squares to paint:
   - **Clear Floor**: Standard unobstructed `5 ft` movement.
   - **Stone Pillar / Wall**: Impassable masonry; blocks Line of Sight when Fog of War wall-blocking is enabled.
   - **Rubble / Debris**: Difficult terrain (`2×` movement cost).
   - **Shallow Moat**: Difficult terrain water hazard.
   - **Abyssal Chasm**: Pitfall / impassable drop.
   - **Elevated Dais**: `+5 ft` high ground platform.
   - **Archway / Gate**: Chokepoint threshold.
   - **Briar / Foliage**: Half cover (`+2 AC`) and light obscurement.
3. Adjust **Grid Dimensions** (`8×8` up to `16×12`) and **Board Surface** (`Marble`, `Flagstone`, `Parchment`, `Obsidian`) at the bottom of the left palette.

### B. Deploying Chess Combatants
1. Open the **Chess Pieces** tab in the left palette.
2. Select a faction (**Party**, **Hostile**, or **Neutral**) and choose a piece archetype:
   - **King** — Commander / Boss
   - **Queen** — Archmage / High-Threat Elite
   - **Rook** — Juggernaut / Heavy Tank
   - **Bishop** — Cleric / Support Caster
   - **Knight** — Skirmisher / Rogue Flanker
   - **Pawn** — Guard / Minion
3. Click any square to deploy. Use **Select / Move** to drag pieces between squares.
4. Select a piece to customize **HP**, **AC**, **Aura Radius** (`5–20 ft`), **Facing Rotation** (`0°–270°`), **Bloodied** marker, and **Fog Reveal View Range** (`15–90 ft` for Party pieces) in the right **Inspector**.

### C. Placing Checker Objects & Traps
1. Open the **Checkers** tab in the left palette.
2. Toggle **Visible to Players** vs. **GM Secret** before placing hidden traps.
3. Choose an object:
   - **Loot & Objectives**: `Supply Crate`, `Ironbound Chest`, `Arcane Relic`
   - **Traps & Hazards**: `Pressure Plate`, `Snare / Spike Trap`, `Warding Glyph`, `Fire Brazier`
   - **Mechanisms**: `Gate Lever`, `Rune Beacon`
   - **Cover & Props**: `Powder Keg`, `Spiked Barricade`
4. Edit **Check DC / AC**, **Trigger Effect / Loot Contents**, and state (**Active**, **Triggered**, **Looted**) in the right **Inspector**.

### D. Renaming Any Chess Piece or Checker
You can rename any piece or object in three ways:
1. **Double-Click on Board**: Double-click any chess or checker piece directly on the grid to open the inline quick-rename bar, type the name, and press `Enter`.
2. **Inspector**: Click a piece and edit **Piece Name** or **Checker Name**.
3. **Encounter Roster**: Click the pencil icon (`Rename`) on any row in the **Encounter Roster**.

---

## 3. Fog of War & Line of Sight

- **Automatic Party Vision**: Every **Party (`ally`)** chess piece automatically reveals squares within its configured **Fog Reveal View Range** (`15 ft`–`90 ft`, `5 ft` per square) whenever placed or moved.
- **Wall Line-of-Sight Blocking**: When **Stone Walls Block Sight** is enabled, `wall` squares block visibility behind them while keeping the wall face itself visible.
- **Explored Memory**: When **Remember Explored Areas** is enabled, previously visited squares remain dimly visible (`explored` shroud) showing terrain and public objects while concealing hostile chess pieces outside active sight.
- **Manual Fog Brushes**: Use **Reveal Fog** or **Hide Fog** in the canvas toolbar to manually paint fog states, or use **Reset Fog** / **Reveal All** in the **Inspector**.

---

## 4. DM View, Player View & Upstash Storage Sync

### DM View vs. Player View
- **DM View**: Full editing controls, visible GM-secret traps, enemy HP/AC/notes, threat aura rings, and translucent fog overlay.
- **Player View**: Strips all GM-secret traps, enemy stats, and editing tools; renders opaque fog over unexplored squares and allows players to hover coordinates and use **Measure 5ft** (`5 ft` diagonal D&D rule).

### Storage & Sync Architecture (DM Workspace + Option 5 Hybrid)
Every DM table group uses a **Workspace Code** (plus optional passcode) backed by a 30-day **Upstash Redis session** (`<STORAGE_NAME>:session:<tokenHash>` + `HttpOnly` cookie), so opening the app on any computer restores your campaigns, active map, and DM unlock state.

Campaigns are stored under `STORAGE_NAME="DnD-storage_upstash"` (normalized prefix `dnd-storage_upstash`):

| Redis Key | Type | Purpose |
| :--- | :--- | :--- |
| `dnd-storage_upstash:session:<sha256(token)>` | String (`EX` 30d, gzipped) | DM Workspace session (`workspaceId`, `activeCampaignId`, `activeMapId`, unlocked campaigns) |
| `dnd-storage_upstash:ws:<workspaceId>:meta` | String (gzipped) | Workspace label, optional salted `scrypt` passcode hash, and last active campaign/map |
| `dnd-storage_upstash:ws:<workspaceId>:index` | String (gzipped) | Campaign directory (`id`, `name`, `updatedAt`, `mapCount`) |
| `dnd-storage_upstash:ws:<workspaceId>:campaign:<campaignId>` | **Hash** (`HSET`/`HGET`) | `meta` (campaign header), incremental `map:<mapId>`, sanitized `player` snapshot (read via `KV_REST_API_READ_ONLY_TOKEN` when present), and optional `auth` hash |

- **Bitset + Nibble + Gzip Compression (`bg5:`)**: Fog of war & vision squares pack into Base64url bitsets (`expBits` / `visBits`), terrain packs into 4-bit nibbles (`terNib`), and Hash fields are gzipped (~85%+ size reduction).
- **Backwards Compatible**: Legacy `:dm`, `:player`, and `:auth` string keys are automatically read and migrated into the Campaign Hash.
- **Local Keyed Fallback & Migration**: When Upstash Redis environment variables are not configured, Bastion Grid stores campaigns in browser `localStorage`. Once Upstash is configured, use **Upload Local Browser Maps** in the **Campaign** tab to migrate local maps into your cloud workspace.
- **Low-Latency Refresh**:
  - Same-browser tabs use a **persistent `BroadcastChannel`** (`bastion-grid-campaign-sync`) for sub-millisecond updates.
  - Cross-device Player View tabs poll `/api/campaigns/<campaignId>/player?w=<workspaceId>` every `1 s` from Upstash Redis (using monotonic `revision` numbers and `Cache-Control: no-store` to prevent stale reverts), or load directly from `#player=<base64url>` shareable links.
- **Verify DM & Player Storage**: Click **Verify DM & Player Storage** in the **Campaign** tab to run a live round-trip write/read verification against Upstash Redis (or local keyed storage) and inspect payload sizes (`KB`) and latency (`ms`).

---

## 5. VTT Export Formats

Open the **VTT Export** tab (or click **Export VTT PNG** in the top bar):
- **Resolution**: `70 px/sq` (Roll20 Standard) or `140 px/sq` (Foundry VTT / HD).
- **Layer Mode**: **Player Map** (omits GM secrets, optional baked Fog of War) or **GM Reference** (shows traps, auras, and labels).
- **Grid Style**: `Crisp`, `Subtle`, or `Gridless`, with optional `A1–Z` coordinate rim and token nameplates.
- **Outputs**: Pixel-aligned `.png`, vector `.svg`, single-map `.json`, or full-campaign `.json`.

---

## 6. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `V` | Switch to **Select / Move** |
| `M` | Switch to **Measure 5ft** ruler |
| `E` | Switch to **Erase** tool |
| `Double-Click` | Inline rename chess piece or checker |
| `Ctrl/Cmd + Z` | Undo last board change |
| `Ctrl/Cmd + Y` / `Ctrl/Cmd + Shift + Z` | Redo |
| `Delete` / `Backspace` | Delete selected piece or object |

---

## 7. Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. Without Redis credentials, Bastion Grid saves safely to browser `localStorage` and lets you migrate local maps once connected to Upstash.

---

## 8. Environment Variables (Vercel & Upstash)

Connect your Upstash Redis store (**`DnD-storage_upstash`**) in Vercel or configure these server-side variables in **Project Settings → Environment Variables** (matching `.env.local` / `vercel env pull`):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `STORAGE_NAME` | Recommended | Key namespace prefix (default: `DnD-storage_upstash`) |
| `KV_REST_API_URL` | Yes (or `UPSTASH_REDIS_REST_URL`) | Upstash Redis REST endpoint |
| `KV_REST_API_TOKEN` | Yes (or `UPSTASH_REDIS_REST_TOKEN`) | Upstash Redis read/write REST token |
| `KV_REST_API_READ_ONLY_TOKEN` | Optional | Least-privilege token used for public Player View `GET` polls |
| `KV_URL` / `REDIS_URL` | Optional | Standard Vercel Upstash TCP URLs (retained for full `.env.local` compatibility) |
| `DM_SESSION_SECRET` | Optional | Random 32+ character secret for signing per-campaign DM unlock bearer tokens |

---

## 9. Publishing to GitHub & Vercel

1. **Create an Upstash Redis Database**:
   - Create a Redis database in [Upstash Console](https://console.upstash.com/) or link **`DnD-storage_upstash`** through the Vercel Marketplace.
2. **Initialize Git & Push to GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Bastion Grid with Upstash Redis Option 5 storage"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
   (`README.md` renders automatically on your GitHub repository home page.)
3. **Deploy to Vercel**:
   - Connect your GitHub repository in [Vercel](https://vercel.com/new) (or run `npx vercel --prod`).
   - Attach your **`DnD-storage_upstash`** store or configure the environment variables above.
   - Vercel automatically builds Vite (`npm run build` → `dist`), serves serverless routes under `/api/health`, `/api/workspace/session`, and `/api/campaigns/*`, and applies `vercel.json`.
