# Bastion Grid — Tactical D&D Encounter Designer Reference

**Bastion Grid** is a top-down tactical D&D encounter map designer built around chessboard grids, sculpted Staunton chess pieces for combatants, grooved checker discs for interactive objects and traps, line-of-sight Fog of War, and pixel-aligned Digital Tabletop (VTT) exports.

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

## 4. DM View, Player View & Low-Latency Storage Sync

### DM View vs. Player View
- **DM View**: Full editing controls, visible GM-secret traps, enemy HP/AC/notes, threat aura rings, and translucent fog overlay.
- **Player View**: Strips all GM-secret traps, enemy stats, and editing tools; renders opaque fog over unexplored squares and allows players to hover coordinates and use **Measure 5ft** (`5 ft` diagonal D&D rule).

### Storage & Sync Architecture
- **DM Campaign Storage** (`bastion-grid-dm-campaign-v1` in `localStorage`): Persists multi-map campaigns (create, duplicate, switch, delete, JSON backup/restore) using debounced writes (`120 ms`) with automatic flush on page hide/unload.
- **Player Snapshot Storage** (`bastion-grid-player-snapshot-v1` in `localStorage`) + **Instant IPC Sync**:
  - Uses a **persistent `BroadcastChannel`** (`bastion-grid-campaign-sync`) with browser Structured Clone transfer for sub-millisecond cross-tab refresh when running **Open Player Tab** (`?mode=player`) on a second monitor or screen-share window.
  - **Shareable Player Link**: Encodes a sanitized, fog-filtered `PlayerSnapshot` into `#player=<base64url>` for remote players on Vercel.
  - **Verify DM & Player Storage**: Click **Verify DM & Player Storage** in the **Campaign** tab to run a live round-trip write/read verification and inspect payload sizes (`KB`) and latency (`ms`).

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

## 7. Publishing to GitHub & Vercel

1. **Initialize Git & Push to GitHub**:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Bastion Grid D&D Tactical Encounter Designer"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. **Deploy to Vercel**:
   - Connect your GitHub repository in [Vercel](https://vercel.com/new) (or run `npx vercel --prod`).
   - Vercel automatically detects Vite (`Build Command: npm run build`, `Output Directory: dist`) and uses `vercel.json` for SPA routing.
