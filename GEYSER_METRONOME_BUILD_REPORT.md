# Geyser Metronome — Game Design and Build Summary

## Final game summary

**Geyser Metronome** is a 2D action-puzzle platform game set in geothermal geyser basins. The player crosses dangerous gaps by adjusting pendulum weights on steam vents. Each adjustment changes a vent's rhythm and the cadence of its connected moving platform. Players read the beat, tune the platform, choose a safe crossing moment, and use limited dash energy when a jump needs extra reach. In later stages, timed eruptions temporarily change which routes are safe.

The game has **10 levels** that introduce and combine mechanics in a gradual difficulty curve. It is designed as a single-screen HTML5 Canvas game with keyboard and mouse controls, clear win and lose states, and instant restart. Its central promise is simple: **match the rhythm, cross the basin, and stay ahead of the pressure.**

## 1. Core gameplay loop

1. **Observe** the vent pulse, target beat, platform motion, and nearby hazards.
2. **Tune** the vent by sliding its pendulum weight until the current cadence matches the target.
3. **Plan** a route and wait for a safe platform window.
4. **Cross** by walking, jumping, or dashing. Dashing spends energy from the dual-battery gauge.
5. **Reposition and repeat** until reaching the exit.

At every decision, the player should be able to tell: **Is the vent matched? Is the route safe now? How much dash energy is available?**

## 2. Main mechanic

Each vent has a movable weight and a target cadence. Moving the weight changes the connected platform's cycle period. A matched vent makes the platform's rhythm and safe crossing window predictable. An unmatched vent keeps the crossing possible, but less forgiving.

Suggested starting rule:

```text
cadenceSeconds = lerp(1.2, 3.0, weightPosition)
matched = abs(cadenceSeconds - targetCadenceSeconds) <= tolerance
```

Keep the relationship consistent and show the current and target cadence in the HUD. The exact numbers and tolerance should be tuned through play.

## 3. Ten-level progression

Each level should focus on one new lesson or a deliberate combination of already introduced mechanics. The layouts can remain compact and single-screen; difficulty should come from decisions and timing rather than long distances.

### Level 1 — First Pulse

Teach moving, jumping, interacting with one vent, and matching a slow platform. No dash requirement or eruption hazard.

### Level 2 — The Safe Window

Use one tuned platform with a slightly longer gap. Teach the player to observe the beat and choose when to cross.

### Level 3 — Pendulum Range

Introduce a wider weight track and two possible cadence settings. The player adjusts the weight to match a clearly displayed target.

### Level 4 — Dash Basics

Introduce the dash and dual-battery gauge. Include a safe ledge where the player can see energy recharge before using a short dash gap.

### Level 5 — Two Vents

Require the player to tune two vents in sequence. Highlight the active rig so it is clear which platform each adjustment affects.

### Level 6 — Battery Route

Offer a short, safe route and a faster route that benefits from a dash. Teach resource choice without making a dash mandatory to complete the level.

### Level 7 — Pressure Warning

Introduce a predictable eruption cycle: calm, warning, eruption, recovery. Show a countdown and let the player wait in a safe area.

### Level 8 — Changing Route

Combine multiple vents with an eruption that temporarily blocks one route. Provide an alternate path or enough time to reposition.

### Level 9 — Rhythm Chain

Link several platform cadences. The player must tune, cross, and move to the next vent while managing battery energy and eruption timing.

### Level 10 — Basin Finale

Combine the learned systems in a final route: multiple vents, a meaningful dash decision, and a clearly signaled pressure cycle. End with an obvious exit and completion screen.

**Difficulty rule:** Every new mechanic gets a safe introduction before it is combined with other mechanics. Eruptions must always have visible warnings, and the player should have a recoverable response to a missed window.

## 4. Controls

| Action | Keyboard | Mouse |
|---|---|---|
| Move | A/D or left/right arrows | — |
| Jump | Space | — |
| Dash | Shift | — |
| Slide pendulum | Up/down near a vent (optional keyboard alternative) | Drag the weight handle |
| Restart level | R | On-screen restart button |
| Pause (optional) | Esc | On-screen pause button |

Make the pendulum handle large enough to drag comfortably. Convert mouse coordinates correctly when the canvas is scaled, clamp the weight to its track, and capture the pointer during a drag. Prevent the browser from scrolling when game keys are used.

## 5. Level and game states

Suggested game states:

```text
TITLE -> PLAYING -> WON
                 -> LOST
PLAYING <-> PAUSED (optional)
```

Store levels as data so that all ten levels use the same movement, collision, and rendering code. A level definition can contain the player start, platforms, vents, target cadences, safe ledges, hazards, and exit.

Suggested runtime data:

```js
const game = {
  state: "TITLE",
  levelIndex: 0,
  time: 0,
  player: { x: 0, y: 0, vx: 0, vy: 0, grounded: false, facing: 1 },
  batteries: { left: 1, right: 1 }, // normalized 0..1
  vents: [],
  platforms: [],
  eruption: { phase: "calm", timer: 0 },
  input: {},
};
```

## 6. Implementation plan

### Canvas and rendering

- Use one HTML page with a fixed logical canvas size, such as 960×540, scaled to fit the browser while preserving aspect ratio.
- Run the game with `requestAnimationFrame`; use delta time and clamp large time jumps after browser focus changes.
- Keep `update(dt)` separate from `render(ctx)`.
- Draw the background, basin, platforms, vents, player, visual effects, and HUD in a consistent order.
- Use simple geometric art first; external art can be added after the gameplay is readable.

### Physics and collisions

- Use simple rectangular collision for the player and platforms.
- Track the player's previous position to detect landing from above.
- Carry a grounded player along with a moving platform.
- Support jumping from static and moving platforms.
- Keep dash duration and cooldown consistent; define what happens when dashing into walls or hazards.

### Suggested project files

```text
index.html
src/
  main.js       // startup, loop, resize
  input.js      // keyboard and pointer state
  game.js       // game states, transitions, reset
  physics.js    // movement and collision helpers
  levels.js     // data for all 10 levels
  render.js     // Canvas drawing and HUD
styles.css
```

For a small first build, these can be combined into fewer files. Split them when that makes the project easier to understand.

## 7. HUD and player feedback

- **Tempo meter:** Show target cadence, current cadence, and matched status.
- **Beat cue:** Pulse or tick in sync with the platform cycle.
- **Dual-battery gauge:** Show the remaining energy in both cells and make drain/recharge visible.
- **Pressure indicator:** Show calm, warning, eruption, or recovery, with a countdown during warnings.
- **Objective prompt:** State the immediate goal for the current level.
- **Win/lose overlay:** Explain the outcome and offer instant restart or next-level progression.

Do not communicate danger by color alone. Pair colors with labels, shapes, motion, or meters. Keep text readable at common browser sizes.

## 8. Tuning guidance

- A normal jump should handle ordinary gaps; dash should provide useful flexibility without replacing the rhythm puzzle.
- Give Level 1 a forgiving matching tolerance and make later levels gradually more demanding.
- Show the target before the player needs to tune a vent.
- A full battery should support at least two short dashes; recharge should be visible and reasonably quick.
- Make pressure cycles consistent and telegraphed. Eruptions should change route decisions rather than kill the player without warning.
- Keep retries quick. A mistake should teach the player something about timing, tuning, or route choice.

## 9. Main risks and solutions

| Risk | Solution |
|---|---|
| The rhythm is hard to read | Sync a visual pulse, platform marker, and cadence meter |
| Several mechanics arrive at once | Introduce one system at a time across the first levels |
| Dragging the weight feels imprecise | Use a large handle, snap points, and keyboard adjustment |
| Dash makes tuning irrelevant | Limit burst length and make battery use a meaningful choice |
| Eruptions feel random | Use a consistent cycle and a clear warning phase |
| Collision bugs take over development | Use simple shapes and fixed authored platform paths |
| Ten levels feel repetitive | Vary the puzzle question and route choice while reusing the same core rules |

## 10. Definition of done

The game is ready to share when:

- Players can start and understand the immediate objective from the on-screen instructions.
- All 10 levels are playable and have a clear difficulty progression.
- The early levels teach movement and cadence matching before later mechanics are combined.
- Dash energy, vent status, and eruption timing are readable while playing.
- Players can win, lose, retry instantly, and proceed through the level sequence.
- Both keyboard controls and mouse vent controls work reliably.
- The game remains playable at common browser sizes without unwanted page scrolling.
