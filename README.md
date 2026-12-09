# Geyser Metronome

**Geyser Metronome** is a 2D action-puzzle platformer built with HTML5 Canvas and vanilla JavaScript. Set in geothermal geyser basins, you cross hazardous gaps by tuning pendulum weights on steam vents—adjusting each vent's rhythm to control the cadence of its connected moving platform, timing safe crossings, and spending dual-battery dash energy when a jump needs extra reach.

> **Match the rhythm, cross the basin, and stay ahead of the pressure.**

---

## Features

- **Pendulum Vent Tuning:** Slide weights on steam vents to match target cadences and stabilize connected moving platforms.
- **Dual-Battery Dash System:** Manage rechargeable dash energy for extra horizontal reach and route flexibility.
- **Timed Eruption Cycles:** Read calm, warning, eruption, and recovery phases to avoid hazards and pick safe windows.
- **10 Handcrafted Levels:** A gradual progression introducing mechanics one at a time before combining them.
- **Zero Dependencies:** Pure HTML5 Canvas (`960×540` logical resolution), CSS, and modular vanilla JS with Web Audio synthesis.

---

## Controls

| Action | Keyboard | Mouse / Pointer |
|---|---|---|
| Move | `A` / `D` or `←` / `→` | — |
| Jump | `Space` | — |
| Dash | `Shift` | — |
| Slide pendulum weight | `↑` / `↓` (near a vent) | Drag the weight handle |
| Restart level | `R` | On-screen restart button |
| Pause | `Esc` | On-screen pause button |
| Confirm / Start | `Space` or `Enter` | Click |

---

## Level Progression

1. **First Pulse** — *Geothermal Training Basin*
2. **The Safe Window** — *Observation Crossing*
3. **Pendulum Range** — *Sequential Cadence Tuning*
4. **Dash Basics** — *Dual-Battery Propulsion*
5. **Two Vents** — *Independent Rigs in Sequence*
6. **Battery Route** — *Resource & Route Choice*
7. **Pressure Warning** — *Predictable Eruption Cycle*
8. **Changing Route** — *Two Vents & Route Shift*
9. **Rhythm Chain** — *Three Vents & Pressure Timing*
10. **Basin Finale** — *Mastering the Pressure Cycle*

---

## Running Locally

No build step or package installation is required.

### Option 1: Open directly
Open `index.html` in any modern web browser.

### Option 2: Serve over HTTP
```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve .
```
Then visit `http://localhost:8080`.

---

## Project Structure

```text
.
├── index.html                        # Entry page and canvas shell
├── styles.css                        # Layout and responsive canvas styling
├── geyser-metronome-concept.svg      # Visual concept diagram
├── GEYSER_METRONOME_BUILD_REPORT.md  # Design & implementation summary
└── src/
    ├── main.js                       # Bootstrapping and requestAnimationFrame loop
    ├── game.js                       # Core game state, level flow, and mechanics
    ├── levels.js                     # Definitions for all 10 levels
    ├── physics.js                    # Movement, collision, and platform physics
    ├── input.js                      # Keyboard and pointer/drag input manager
    ├── render.js                     # Canvas rendering, HUD, and effects
    └── audio.js                      # Procedural Web Audio sound engine
```
