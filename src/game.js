(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function easeInOutSine(t) {
    return 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
  }

  class Game {
    constructor(canvas, input, sound) {
      this.canvas = canvas;
      this.input = input;
      this.sound = sound;

      this.state = "TITLE"; // TITLE | PLAYING | LOST | WON | ROADMAP
      this.levelIndex = 0;
      this.time = 0;
      this.levelTime = 0;
      this.lostTip = "";

      this.player = null;
      this.vents = [];
      this.platforms = [];
      this.particles = [];
      this.rings = [];
      this.uiButtons = [];
      this.hoveredButtonId = null;

      this.progress = {
        reachedSafeLedge: false,
        tunedVent: false,
        boardedPlatform: false,
      };

      this.loadLevel(0, "TITLE");
    }

    get level() {
      return GM.LEVELS[this.levelIndex];
    }

    loadLevel(index, nextState = "PLAYING") {
      this.levelIndex = clamp(index, 0, GM.LEVELS.length - 1);
      const lvl = this.level;
      if (global.document) {
        global.document.title = `Geyser Metronome — Level ${lvl.id}: ${lvl.title}`;
      }

      this.state = nextState;
      this.levelTime = 0;
      this.lostTitle = "Fell Into the Basin";
      this.lostTip = "";
      this.particles = [];
      this.rings = [];

      this.player = {
        x: lvl.start.x - 14,
        y: lvl.start.y - 42,
        w: 28,
        h: 42,
        vx: 0,
        vy: 0,
        facing: 1,
        grounded: true,
        standingPlatform: null,
        onLedge: null,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        jumpStretch: 0,
        landSquash: 0,
        walkPhase: 0,
        dashTimer: 0,
        dashCooldown: 0,
        dashDir: 1,
        dashDrainRemaining: 0,
      };

      this.batteries = { left: 1, right: 1 };
      this.dashState = "READY";
      this.isRecharging = false;
      this.dashGhosts = [];

      this.targetChangeBanner = "";
      this.targetChangeTimer = 0;
      this.activeVentIndex = 0;

      const ec = lvl.eruptionConfig;
      const eruptionsEnabled = Boolean(
        lvl.features && lvl.features.eruptionsEnabled && ec
      );
      const initPhase = eruptionsEnabled ? ec.initialPhase || "calm" : "calm";
      const initDuration = eruptionsEnabled ? ec.phases[initPhase] : 1;
      const initElapsed = eruptionsEnabled ? ec.initialElapsed || 0 : 0;
      this.eruption = {
        enabled: eruptionsEnabled,
        phases: eruptionsEnabled ? ec.phases : null,
        phase: initPhase,
        elapsed: initElapsed,
        duration: initDuration,
        remaining: Math.max(0, initDuration - initElapsed),
        zones: eruptionsEnabled ? ec.zones.map((z) => ({ ...z })) : [],
        steamTimer: 0,
      };

      this.vents = lvl.vents.map((v) => {
        const targets =
          Array.isArray(v.targets) && v.targets.length
            ? v.targets.slice()
            : [v.targetCadence];
        const targetCadence = targets[0];
        const cadence = lerp(v.minCadence, v.maxCadence, v.initialWeightPos);
        const matched = Math.abs(cadence - targetCadence) <= v.tolerance;
        return {
          ...v,
          targets,
          activeTargetIndex: 0,
          targetCadence,
          weightPos: v.initialWeightPos,
          cadence,
          matched,
          matchFlash: 0,
          targetShiftFlash: 0,
          beatTimer: 0,
          beatPulse: 0,
          swingPhase: 0,
          swingAngle: 0,
          dragging: false,
          hovered: false,
        };
      });

      this.platforms = lvl.platforms.map((p) => {
        const initPhase =
          typeof p.initialCyclePhase === "number" ? p.initialCyclePhase : 0.08;
        return {
          ...p,
          x: p.startX,
          y: p.startY,
          prevX: p.startX,
          prevY: p.startY,
          cyclePhase: initPhase,
          u: 0,
          boardingReady: false,
          exitReady: false,
          approaching: false,
          stageMatched: false,
          stageLocked: p.targetStage !== undefined && p.targetStage > 0,
          stageCleared: false,
          steamTimer: 0,
        };
      });

      this.progress = {
        reachedSafeLedge: false,
        tunedVent: false,
        boardedPlatform: false,
      };
    }

    restartLevel() {
      this.loadLevel(this.levelIndex, "PLAYING");
    }

    advanceLevel() {
      if (this.levelIndex + 1 < GM.LEVELS.length) {
        this.loadLevel(this.levelIndex + 1, "PLAYING");
      } else {
        this.state = "ROADMAP";
      }
    }

    _getVentWeightPos(vent) {
      const y = lerp(vent.trackTopY, vent.trackBottomY, vent.weightPos);
      return { x: vent.x, y };
    }

    _getHudSliderRect(ventIndex) {
      // Matches render.js bottom-left cadence panel coordinates
      const panelY = 434;
      if (this.vents.length >= 3) {
        const panelX = 20 + ventIndex * 212;
        return {
          x: panelX + 12,
          y: panelY + 62,
          w: 148,
          h: 22,
          index: ventIndex,
        };
      }
      if (this.vents.length === 2) {
        const panelX = 24 + ventIndex * 300;
        return {
          x: panelX + 16,
          y: panelY + 62,
          w: 212,
          h: 22,
          index: ventIndex,
        };
      }
      const panelX = 24;
      return {
        x: panelX + 18,
        y: panelY + 62,
        w: 260,
        h: 22,
        index: ventIndex,
      };
    }

    _updateVentCadence(vent, newWeightPos) {
      const wasMatched = vent.matched;
      vent.weightPos = clamp(newWeightPos, 0, 1);
      vent.cadence = lerp(vent.minCadence, vent.maxCadence, vent.weightPos);
      vent.matched =
        Math.abs(vent.cadence - vent.targetCadence) <= vent.tolerance;

      if (!wasMatched && vent.matched) {
        vent.matchFlash = 1;
        this.progress.tunedVent = true;
        if (this.sound) this.sound.playMatched();
        const knob = this._getVentWeightPos(vent);
        this.rings.push({
          x: knob.x,
          y: knob.y,
          radius: 12,
          maxRadius: 68,
          alpha: 0.9,
          color: "#86c29d",
        });
      }
    }

    _spawnSteam(x, y, vx, vy, size, life, tint = "rgba(255, 244, 218, 0.72)") {
      this.particles.push({
        x,
        y,
        vx,
        vy,
        size,
        life,
        maxLife: life,
        tint,
      });
    }

    _handlePointerAndButtons() {
      const ptr = this.input.pointer;
      this.hoveredButtonId = null;

      for (let i = this.uiButtons.length - 1; i >= 0; i--) {
        const btn = this.uiButtons[i];
        if (
          ptr.x >= btn.x &&
          ptr.x <= btn.x + btn.w &&
          ptr.y >= btn.y &&
          ptr.y <= btn.y + btn.h
        ) {
          this.hoveredButtonId = btn.id;
          break;
        }
      }

      if (ptr.justPressed && this.hoveredButtonId) {
        this._activateButton(this.hoveredButtonId);
        return true;
      }

      if (this.state !== "PLAYING") {
        for (const v of this.vents) {
          v.dragging = false;
          v.hovered = false;
        }
        return false;
      }

      // Vent knob & HUD slider pointer interaction
      for (let i = 0; i < this.vents.length; i++) {
        const vent = this.vents[i];
        const knob = this._getVentWeightPos(vent);
        const distKnob = Math.hypot(ptr.x - knob.x, ptr.y - knob.y);
        const onTrack =
          Math.abs(ptr.x - vent.x) <= 28 &&
          ptr.y >= vent.trackTopY - 18 &&
          ptr.y <= vent.trackBottomY + 18;
        const slider = this._getHudSliderRect(i);
        const onHudSlider =
          ptr.x >= slider.x - 10 &&
          ptr.x <= slider.x + slider.w + 10 &&
          ptr.y >= slider.y - 10 &&
          ptr.y <= slider.y + slider.h + 10;

        vent.hovered = distKnob <= 28 || onTrack || onHudSlider;

        if (ptr.justPressed && (distKnob <= 32 || onTrack || onHudSlider)) {
          vent.dragging = onHudSlider ? "hud" : "world";
          this.activeVentIndex = i;
          if (this.sound) this.sound.ensureContext();
        }

        if (vent.dragging && ptr.isDown) {
          if (vent.dragging === "hud") {
            const t = (ptr.x - slider.x) / slider.w;
            this._updateVentCadence(vent, t);
          } else {
            const t =
              (ptr.y - vent.trackTopY) /
              (vent.trackBottomY - vent.trackTopY);
            this._updateVentCadence(vent, t);
          }
        }

        if (ptr.justReleased || !ptr.isDown) {
          vent.dragging = false;
        }
      }

      return false;
    }

    _activateButton(id) {
      if (this.sound) this.sound.ensureContext();

      if (id === "start") {
        this.state = "PLAYING";
      } else if (id.startsWith("select-level-")) {
        const idx = parseInt(id.replace("select-level-", ""), 10);
        if (!Number.isNaN(idx)) {
          this.loadLevel(idx, "TITLE");
        }
      } else if (id === "restart" || id === "replay") {
        this.restartLevel();
      } else if (id === "replay-all") {
        this.loadLevel(0, "PLAYING");
      } else if (id === "continue") {
        this.advanceLevel();
      } else if (id === "sound") {
        this.sound.toggleMute();
      } else if (id === "title") {
        this.loadLevel(this.levelIndex, "TITLE");
      }
    }

    _updateCursor() {
      const anyDragging = this.vents.some((v) => v.dragging);
      const anyHovered = this.vents.some((v) => v.hovered);

      if (anyDragging) {
        this.canvas.style.cursor = "grabbing";
      } else if (this.hoveredButtonId) {
        this.canvas.style.cursor = "pointer";
      } else if (anyHovered) {
        this.canvas.style.cursor = "grab";
      } else {
        this.canvas.style.cursor = "default";
      }
    }

    _updateVentsAndPlatforms(dt, allowSound) {
      // Optional keyboard fine-tuning (single vent anywhere, or closest vent within 115px)
      if (this.state === "PLAYING") {
        const up = this.input.isHeld("ArrowUp");
        const down = this.input.isHeld("ArrowDown");
        if (up || down) {
          let tuneIdx = -1;
          if (this.vents.length === 1) {
            tuneIdx = 0;
          } else {
            let bestDist = 115;
            const pcx = this.player.x + this.player.w / 2;
            for (let i = 0; i < this.vents.length; i++) {
              const d = Math.abs(pcx - this.vents[i].x);
              if (d < bestDist) {
                bestDist = d;
                tuneIdx = i;
              }
            }
          }
          if (tuneIdx >= 0) {
            this.activeVentIndex = tuneIdx;
            const dir = (down ? 1 : 0) - (up ? 1 : 0);
            this._updateVentCadence(
              this.vents[tuneIdx],
              this.vents[tuneIdx].weightPos + dir * dt * 0.45
            );
          }
        }
      }

      for (let i = 0; i < this.vents.length; i++) {
        const vent = this.vents[i];

        vent.matchFlash = Math.max(0, vent.matchFlash - dt * 1.8);
        vent.targetShiftFlash = Math.max(0, vent.targetShiftFlash - dt * 1.1);
        vent.beatPulse = Math.max(0, vent.beatPulse - dt * 2.4);

        vent.beatTimer += dt;
        if (vent.beatTimer >= vent.cadence) {
          vent.beatTimer -= vent.cadence;
          vent.beatPulse = 1;
          if (allowSound && this.state === "PLAYING" && this.sound) {
            this.sound.playBeat(vent.matched);
          }

          // Emit rhythmic steam puff from vent chimney
          const puffCount = vent.matched ? 4 : 2;
          for (let i = 0; i < puffCount; i++) {
            this._spawnSteam(
              vent.x + (Math.random() - 0.5) * 10,
              vent.trackTopY - 22,
              (Math.random() - 0.5) * 18,
              -36 - Math.random() * 28,
              vent.matched ? 10 + Math.random() * 6 : 7 + Math.random() * 4,
              0.9 + Math.random() * 0.4,
              vent.matched
                ? "rgba(176, 224, 194, 0.78)"
                : "rgba(255, 244, 218, 0.6)"
            );
          }
        }

        // Metronome needle swing matches current cadence
        vent.swingPhase += (dt * Math.PI) / vent.cadence;
        vent.swingAngle = Math.sin(vent.swingPhase) * 0.62;
      }

      for (const plat of this.platforms) {
        plat.prevX = plat.x;
        plat.prevY = plat.y;

        const vent = this.vents.find((v) => v.id === plat.ventId) || this.vents[0];
        const stageMatch =
          plat.targetStage === undefined ||
          !vent ||
          plat.targetStage === vent.activeTargetIndex;
        const stageCleared = Boolean(
          vent && plat.targetStage !== undefined && vent.activeTargetIndex > plat.targetStage
        );
        const stageLocked = Boolean(
          vent && plat.targetStage !== undefined && vent.activeTargetIndex < plat.targetStage
        );
        const platMatched = Boolean(vent && vent.matched && stageMatch);

        plat.stageMatched = platMatched;
        plat.stageCleared = stageCleared;
        plat.stageLocked = stageLocked;

        const halfPeriod = stageLocked
          ? vent
            ? vent.targets[plat.targetStage]
            : 2.5
          : vent
          ? vent.cadence
          : 2.0;
        const fullPeriod = halfPeriod * 2;

        plat.cyclePhase = (plat.cyclePhase + dt / fullPeriod) % 1;

        let u = 0;
        let verticalOffset = 0;

        if (platMatched) {
          // Steady metronome rhythm with clear dwell pause at both ends
          const dwell = clamp(plat.dwellFraction || 0.28, 0.1, 0.42);
          const halfDwell = dwell * 0.5;
          const p = plat.cyclePhase;

          if (p < 0.5) {
            // Forward trip: Start -> End
            if (p < halfDwell) {
              u = 0;
            } else if (p > 0.5 - halfDwell) {
              u = 1;
            } else {
              const t = (p - halfDwell) / (0.5 - dwell);
              u = easeInOutSine(t);
            }
          } else {
            // Return trip: End -> Start
            const pBack = p - 0.5;
            if (pBack < halfDwell) {
              u = 1;
            } else if (pBack > 0.5 - halfDwell) {
              u = 0;
            } else {
              const t = (pBack - halfDwell) / (0.5 - dwell);
              u = 1 - easeInOutSine(t);
            }
          }
          verticalOffset = Math.sin(this.time * 2.5) * 1.2;
        } else if (stageLocked) {
          // Waiting for its sequential stage: gentle idle hover near start
          u = 0.08 + 0.08 * Math.sin(this.time * 1.6);
          verticalOffset = Math.sin(this.time * 2.2) * 1.5;
        } else {
          // Unmatched or previously cleared stage: continuous motion without dwell
          u = 0.5 - 0.5 * Math.cos(plat.cyclePhase * Math.PI * 2);
          verticalOffset = stageCleared
            ? Math.sin(this.time * 2.5) * 1.2
            : Math.sin(this.time * 18) * 2.2;
        }

        plat.u = u;
        plat.x = lerp(plat.startX, plat.endX, u);
        plat.y = lerp(plat.startY, plat.endY, u) + verticalOffset;

        plat.boardingReady = Boolean(platMatched && u <= 0.08);
        plat.exitReady = Boolean(platMatched && u >= 0.92);
        plat.approaching = Boolean(
          platMatched && !plat.boardingReady && plat.cyclePhase >= 0.5 && u <= 0.45
        );

        // Ambient steam below platform
        plat.steamTimer += dt;
        const steamInterval = platMatched ? 0.18 : 0.11;
        if (plat.steamTimer >= steamInterval) {
          plat.steamTimer = 0;
          this._spawnSteam(
            plat.x + 20 + Math.random() * (plat.w - 40),
            plat.y + plat.h + 4,
            (Math.random() - 0.5) * 12,
            24 + Math.random() * 18,
            5 + Math.random() * 4,
            0.55,
            platMatched
              ? "rgba(162, 218, 182, 0.55)"
              : "rgba(255, 226, 175, 0.45)"
          );
        }
      }
    }

    _updateParticlesAndRings(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.size += dt * 4;
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
        }
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const ring = this.rings[i];
        ring.radius += dt * 130;
        ring.alpha = Math.max(0, 1 - ring.radius / ring.maxRadius);
        if (ring.radius >= ring.maxRadius) {
          this.rings.splice(i, 1);
        }
      }

      for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
        const g = this.dashGhosts[i];
        g.life -= dt;
        if (g.life <= 0) {
          this.dashGhosts.splice(i, 1);
        }
      }
    }

    _updateDashAndBatteries(dt) {
      if (!this.level.features || !this.level.features.dashEnabled) {
        this.dashState = "DISABLED";
        this.isRecharging = false;
        return;
      }

      const p = this.player;
      const b = this.batteries;
      const total = b.left + b.right;
      this.isRecharging = false;

      if (p.dashTimer > 0) {
        this.dashGhosts.push({
          x: p.x,
          y: p.y,
          w: p.w,
          h: p.h,
          facing: p.facing,
          life: 0.16,
          maxLife: 0.16,
        });
        if (Math.random() < 0.65) {
          this._spawnSteam(
            p.x + p.w / 2 - p.dashDir * 12,
            p.y + p.h * 0.55 + (Math.random() - 0.5) * 14,
            -p.dashDir * (40 + Math.random() * 40),
            (Math.random() - 0.5) * 20,
            4 + Math.random() * 3,
            0.25,
            "rgba(134, 194, 157, 0.8)"
          );
        }
      } else if (p.grounded && p.onLedge && total < 2) {
        const rate = p.onLedge.recharge ? 0.95 : 0.38;
        let add = rate * dt;
        if (b.left < 1) {
          const fillLeft = Math.min(1 - b.left, add);
          b.left += fillLeft;
          add -= fillLeft;
        }
        if (add > 0 && b.right < 1) {
          b.right = Math.min(1, b.right + add);
        }
        this.isRecharging = true;
        if (p.onLedge.recharge && Math.random() < 0.28) {
          this._spawnSteam(
            p.x + Math.random() * p.w,
            p.y + p.h - 2,
            (Math.random() - 0.5) * 12,
            -26 - Math.random() * 18,
            3.5,
            0.45,
            "rgba(134, 194, 157, 0.72)"
          );
        }
      }

      const newTotal = b.left + b.right;
      if (p.dashTimer > 0) {
        this.dashState = "ACTIVE";
      } else if (
        newTotal >= GM.Physics.PHYSICS.dashCost &&
        p.dashCooldown <= 0
      ) {
        this.dashState = "READY";
      } else {
        this.dashState = "RECHARGING";
      }
    }

    _updateEruption(dt) {
      const er = this.eruption;
      if (!er || !er.enabled) return;

      const order = ["calm", "warning", "eruption", "recovery"];
      er.elapsed += dt;
      while (er.elapsed >= er.duration) {
        er.elapsed -= er.duration;
        const nextIdx = (order.indexOf(er.phase) + 1) % order.length;
        er.phase = order[nextIdx];
        er.duration = er.phases[er.phase];

        if (this.state === "PLAYING" && this.sound && typeof this.sound.playTone === "function") {
          if (er.phase === "warning") {
            this.sound.playTone(392, 0.12, "triangle", 0.05, 330);
          } else if (er.phase === "eruption") {
            this.sound.playTone(196, 0.22, "sawtooth", 0.045, 130);
          } else if (er.phase === "recovery") {
            this.sound.playTone(330, 0.12, "sine", 0.04, 440);
          }
        }
      }
      er.remaining = Math.max(0, er.duration - er.elapsed);

      // Emit phase-appropriate steam particles from fissure zones
      er.steamTimer += dt;
      const interval =
        er.phase === "eruption" ? 0.045 : er.phase === "warning" ? 0.14 : er.phase === "recovery" ? 0.2 : 0.45;
      if (er.steamTimer >= interval) {
        er.steamTimer = 0;
        for (const z of er.zones) {
          if (er.phase === "eruption") {
            this._spawnSteam(
              z.x + 12 + Math.random() * (z.w - 24),
              z.baseY - 6,
              (Math.random() - 0.5) * 28,
              -150 - Math.random() * 90,
              9 + Math.random() * 7,
              0.75,
              "rgba(246, 200, 128, 0.82)"
            );
          } else if (er.phase === "warning") {
            this._spawnSteam(
              z.x + 14 + Math.random() * (z.w - 28),
              z.baseY - 4,
              (Math.random() - 0.5) * 18,
              -55 - Math.random() * 35,
              5 + Math.random() * 4,
              0.55,
              "rgba(240, 184, 95, 0.72)"
            );
          } else if (er.phase === "recovery") {
            this._spawnSteam(
              z.x + 16 + Math.random() * (z.w - 32),
              z.baseY - 4,
              (Math.random() - 0.5) * 16,
              -34 - Math.random() * 20,
              6 + Math.random() * 4,
              0.6,
              "rgba(168, 220, 208, 0.52)"
            );
          }
        }
      }
    }

    getCoachPrompt() {
      const lvl = this.level;
      const vent = this.vents[0];
      const p = this.player;
      const safeLedge = lvl.ledges.find((l) => l.kind === "safe");
      const exitLedge = lvl.ledges.find((l) => l.kind === "exit");
      const isMultiTarget = Boolean(vent && vent.targets.length > 1);

      if (isMultiTarget) {
        const stage = vent.activeTargetIndex;
        const activePlat =
          this.platforms.find((pl) => pl.targetStage === stage) ||
          this.platforms[0];

        if (exitLedge && p.x >= exitLedge.x - 16) {
          return "7. Walk into the glowing Exit archway to complete Level 3!";
        }
        if (stage === 0) {
          if (!vent.matched) {
            return `1. Tune ${vent.label} to Target 1 (${vent.targetCadence.toFixed(1)}s) by dragging the weight or pressing ↑ / ↓.`;
          }
          if (p.standingPlatform && p.standingPlatform.targetStage === 0) {
            return "3. Ride Crossing 1 and jump onto the Pause Ledge to retune.";
          }
          if (activePlat && activePlat.boardingReady) {
            return "2. Crossing 1 docked at 1.4s—jump on now!";
          }
          return "2. Target 1 matched (1.4s)! Wait for Crossing 1 to pause, then jump on.";
        }

        // Stage 2 (on or past Pause Ledge)
        if (!vent.matched) {
          return `4. Target shifted to ${vent.targetCadence.toFixed(1)}s! Drag ${vent.label} down (or press ↓) to match it.`;
        }
        if (p.standingPlatform && p.standingPlatform.targetStage === 1) {
          if (activePlat && activePlat.exitReady) {
            return "6. Safe landing window! Jump off onto the Exit Ledge!";
          }
          return "6. Ride Crossing 2 across and jump onto the Exit Ledge!";
        }
        if (activePlat && activePlat.boardingReady) {
          return "5. Crossing 2 docked at 3.0s—jump on now!";
        }
        return "5. Target 2 matched (3.0s)! Wait for Crossing 2 to pause, then board it.";
      }

      const plat = this.platforms[0];
      if (this.vents.length >= 3) {
        const idx = clamp(this.activeVentIndex, 0, this.vents.length - 1);
        const activeVent = this.vents[idx];
        const er = this.eruption;

        if (exitLedge && p.x >= exitLedge.x - 16) {
          return `7. Walk into the glowing Exit archway to complete Level ${lvl.id}!`;
        }
        if (idx === 0) {
          if (!activeVent.matched) {
            return `1. Tune ${activeVent.label} to ${activeVent.targetCadence.toFixed(1)}s (drag or ↑/↓) for Crossing 1.`;
          }
          return "2. Vent 01 matched! Ride Crossing 1 to Tuning 2 (Shift dash optional).";
        }
        if (idx === 1) {
          if (!activeVent.matched) {
            return `3. Tune ${activeVent.label} to ${activeVent.targetCadence.toFixed(1)}s (drag or ↑/↓) for Crossing 2.`;
          }
          return "4. Vent 02 matched! Ride Crossing 2 to Safe Wait 3.";
        }
        // Active vent is Vent 03 (idx === 2)
        if (!activeVent.matched) {
          return `5. Tune ${activeVent.label} to ${activeVent.targetCadence.toFixed(1)}s and check the eruption timer.`;
        }
        if (er && er.enabled && (er.phase === "warning" || er.phase === "eruption")) {
          return `6. Wait on Safe Wait 3 (${er.remaining.toFixed(1)}s) until the eruption clears!`;
        }
        if (er && er.enabled) {
          return `6. Safe window (${er.remaining.toFixed(1)}s)! Ride Crossing 3 onto Exit Ledge!`;
        }
        return "6. Vent 03 matched! Ride Crossing 3 across to Exit Ledge.";
      }

      if (this.vents.length > 1) {
        const v1 = this.vents[0];
        const v2 = this.vents[1];
        const p1 = this.platforms.find((pl) => pl.ventId === v1.id) || this.platforms[0];
        const p2 = this.platforms.find((pl) => pl.ventId === v2.id) || this.platforms[1];

        if (exitLedge && p.x >= exitLedge.x - 16) {
          return `6. Walk into the glowing Exit archway to complete Level ${lvl.id}!`;
        }
        if (this.eruption && this.eruption.enabled) {
          const er = this.eruption;
          const waitLedge = lvl.ledges.find((l) => l.kind === "wait");
          const safeHub = lvl.ledges.find((l) => l.kind === "safe");
          if (waitLedge && p.x >= waitLedge.x - 6) {
            if (lvl.isFinal) {
              if (er.phase === "warning") {
                return `5. Fissure erupts in ${er.remaining.toFixed(1)}s! Wait here or Dash (Space + Shift) to Exit.`;
              }
              if (er.phase === "eruption") {
                return `5. Fissure BLOCKED (${er.remaining.toFixed(1)}s)! Wait for Recovery or Dash over the plume!`;
              }
              if (er.phase === "recovery") {
                return `5. Recovery (${er.remaining.toFixed(1)}s)! Cross Fissure Step or Dash (Shift) to Exit!`;
              }
              return `5. Fissure OPEN (${er.remaining.toFixed(1)}s)! Hop Fissure Step or Dash (Shift) to Exit!`;
            }
            if (er.phase === "warning") {
              return `5. Lower route erupts in ${er.remaining.toFixed(1)}s! Use Upper Bypass or wait safely.`;
            }
            if (er.phase === "eruption") {
              return `5. Lower route BLOCKED (${er.remaining.toFixed(1)}s)! Take Upper Bypass or wait for Recovery.`;
            }
            if (er.phase === "recovery") {
              return `5. Lower route recovering (${er.remaining.toFixed(1)}s) — safe to cross below or take Upper Bypass!`;
            }
            return `5. Lower route OPEN (${er.remaining.toFixed(1)}s), or climb Upper Bypass to Exit Ledge!`;
          }
          if (this.activeVentIndex === 0) {
            if (!v1.matched) {
              return `1. Tune ${v1.label} to ${v1.targetCadence.toFixed(1)}s (drag weight or ↑ / ↓) for Crossing 1.`;
            }
            const hubName = safeHub ? safeHub.label : "Tuning Ledge";
            if (p.standingPlatform && p.standingPlatform.id === p1.id) {
              return `2. Ride Crossing 1 onto ${hubName} to set ${v2.label}.`;
            }
            return `2. ${v1.label} matched! Cross Crossing 1 to reach ${v2.label}.`;
          }
          if (!v2.matched) {
            return `3. Tune ${v2.label} to ${v2.targetCadence.toFixed(1)}s (drag weight or ↑ / ↓) for Crossing 2.`;
          }
          if (p.standingPlatform && p.standingPlatform.id === p2.id) {
            return "4. Ride Crossing 2 to Safe Wait before the final eruption.";
          }
          return `4. ${v2.label} matched! Cross Crossing 2 to Safe Wait and check Pressure.`;
        }
        if (exitLedge && p.x >= exitLedge.x - 16) {
          return `5. Walk into the glowing Exit archway to complete Level ${lvl.id}!`;
        }
        if (this.activeVentIndex === 0) {
          if (!v1.matched) {
            return `1. Tune ${v1.label} to ${v1.targetCadence.toFixed(1)}s (drag weight or ↑ / ↓) for Crossing 1.`;
          }
          if (p.standingPlatform && p.standingPlatform.id === p1.id) {
            return `2. Ride Crossing 1 onto the Safe Ledge, then tune ${v2.label}.`;
          }
          if (p1 && p1.boardingReady) {
            return `2. Crossing 1 docked at ${v1.targetCadence.toFixed(1)}s—board now to reach ${v2.label}!`;
          }
          return `2. ${v1.label} matched! Wait for Crossing 1, cross, and move to ${v2.label}.`;
        }

        // Active vent is Vent 02
        if (!v2.matched) {
          return `3. Now at ${v2.label}! Tune it to ${v2.targetCadence.toFixed(1)}s (drag weight or ↑ / ↓) for Crossing 2.`;
        }
        if (p.standingPlatform && p.standingPlatform.id === p2.id) {
          if (p2 && p2.exitReady) {
            return "4. Safe landing window! Jump off onto the Exit Ledge!";
          }
          return "4. Ride Crossing 2 across and jump onto the Exit Ledge!";
        }
        if (p2 && p2.boardingReady) {
          return `4. Crossing 2 docked at ${v2.targetCadence.toFixed(1)}s—board now!`;
        }
        return `4. ${v2.label} matched (${v2.targetCadence.toFixed(1)}s)! Wait for Crossing 2 to pause, then jump on.`;
      }

      if (lvl.features && lvl.features.dashEnabled) {
        const totalEnergy = this.batteries.left + this.batteries.right;
        const hasBranch = Array.isArray(lvl.routeHints) && lvl.routeHints.length > 0;
        if (exitLedge && p.x >= exitLedge.x - 16) {
          return `5. Walk into the glowing Exit archway to complete Level ${lvl.id}!`;
        }
        if (this.eruption && this.eruption.enabled) {
          const er = this.eruption;
          if (!vent.matched && p.x < 350) {
            return `1. Tune ${vent.label} to ${vent.targetCadence.toFixed(1)}s and cross to the Safe Wait Ledge.`;
          }
          if (p.standingPlatform) {
            return "2. Ride across to the Safe Wait Ledge and watch the Pressure Cycle.";
          }
          if (p.x < 390) {
            return "2. Vent tuned! Board the platform to reach the Safe Wait Ledge.";
          }
          if (er.phase === "warning") {
            return `3. WARNING (${er.remaining.toFixed(1)}s)! Stay on Safe Wait Ledge until the eruption passes.`;
          }
          if (er.phase === "eruption") {
            return `3. ERUPTION ACTIVE (${er.remaining.toFixed(1)}s)! Wait safely here—fissure bridge is blocked.`;
          }
          if (er.phase === "recovery") {
            return `4. RECOVERY (${er.remaining.toFixed(1)}s)! Steam is clearing—safe window to cross now!`;
          }
          return `4. CALM (${er.remaining.toFixed(1)}s)! Cross the Fissure Bridge onto the Exit Ledge!`;
        }
        if (hasBranch) {
          if (p.onLedge && p.onLedge.kind === "step") {
            return "4. Safe Route chosen—hop across the steps to Exit Ledge (battery saved!).";
          }
          if (p.onLedge && p.onLedge.recharge) {
            if (totalEnergy < 1.95) {
              return "3. Recharging at the Hub! Choose: fast Dash (Space + Shift) up top, or Safe Steps below.";
            }
            return "3. Route choice: Dash (Space + Shift) fast across top, or drop to Safe Steps (no dash).";
          }
          if (p.x >= 542) {
            return "4. Continue to Exit Ledge via Dash Shortcut or Safe Steps!";
          }
          if (!vent.matched) {
            return `1. Tune ${vent.label} to ${vent.targetCadence.toFixed(1)}s to cross to the Recharge Hub.`;
          }
          if (p.standingPlatform) {
            return "2. Ride across to the Recharge Hub to choose your route.";
          }
          if (plat && plat.boardingReady) {
            return "2. Platform docked—board now to reach the Recharge Hub!";
          }
          return "2. Vent tuned! Board the platform and cross to the Recharge Hub.";
        }

        if (p.onLedge && p.onLedge.recharge) {
          if (totalEnergy < 1.95) {
            return "3. Recharging on the Safe Ledge! Watch your Dash Batteries refill.";
          }
          return "4. Batteries full! Jump (Space) + press Shift mid-air to dash across (or use Safe Step).";
        }
        if (p.x >= 578) {
          return "4. Jump onto Exit Ledge (press Shift mid-air to dash, or hop via Safe Step)!";
        }
        if (!vent.matched) {
          return `1. Tune ${vent.label} to ${vent.targetCadence.toFixed(1)}s — you can also press Shift anytime to test Dash!`;
        }
        if (p.standingPlatform) {
          return "2. Ride the platform onto the Recharge Ledge to recover Dash energy.";
        }
        if (plat && plat.boardingReady) {
          return "2. Platform docked—jump on now and ride to the Recharge Ledge!";
        }
        return "2. Vent tuned! Board the platform and cross to the Recharge Ledge.";
      }

      if (safeLedge && !this.progress.reachedSafeLedge && p.x < safeLedge.x - 9) {
        return "1. Move with A / D (or ← / →) and press Space to jump onto the safe ledge.";
      }
      if (vent && !vent.matched) {
        const prefix = safeLedge ? "2." : "1.";
        return `${prefix} Drag ${vent.label}'s brass weight until Current matches Target (${vent.targetCadence.toFixed(1)}s).`;
      }
      if (p.standingPlatform) {
        const step = safeLedge ? "4." : "3.";
        const targetName = exitLedge ? exitLedge.label.toLowerCase() : "exit ledge";
        if (plat && plat.exitReady) {
          return `${step} Safe landing window! Jump off onto the ${targetName}!`;
        }
        return `${step} Ride the steady rhythm across the gap, then jump onto the ${targetName}.`;
      }
      if (exitLedge && p.x >= exitLedge.x - 16) {
        const step = safeLedge ? "5." : "4.";
        return `${step} Walk into the glowing Exit archway to complete Level ${lvl.id}!`;
      }
      if (plat && plat.boardingReady) {
        const step = safeLedge ? "3." : "2.";
        return `${step} Platform docked—jump on now during the safe boarding window!`;
      }
      if (safeLedge) {
        return "3. Vent tuned! Wait for the platform to pause near the edge, then jump on.";
      }
      return "2. Vent tuned! Observe the platform's rhythm and wait for it to pause at your ledge.";
    }

    _advanceVentTarget(vent) {
      if (!vent || vent.activeTargetIndex >= vent.targets.length - 1) return;
      const prevTarget = vent.targetCadence;
      vent.activeTargetIndex += 1;
      vent.targetCadence = vent.targets[vent.activeTargetIndex];
      vent.matched =
        Math.abs(vent.cadence - vent.targetCadence) <= vent.tolerance;
      vent.targetShiftFlash = 1;
      for (const plat of this.platforms) {
        if (plat.ventId !== vent.id) continue;
        plat.stageMatched = Boolean(
          vent.matched &&
            (plat.targetStage === undefined ||
              plat.targetStage === vent.activeTargetIndex)
        );
        plat.stageCleared = Boolean(
          plat.targetStage !== undefined &&
            vent.activeTargetIndex > plat.targetStage
        );
        plat.stageLocked = Boolean(
          plat.targetStage !== undefined &&
            vent.activeTargetIndex < plat.targetStage
        );
      }
      this.targetChangeBanner = `TARGET CHANGED: ${prevTarget.toFixed(1)}s → ${vent.targetCadence.toFixed(1)}s (STAGE ${vent.activeTargetIndex + 1}/${vent.targets.length})`;
      this.targetChangeTimer = 3.6;

      if (this.sound && typeof this.sound.playTone === "function") {
        this.sound.playTone(440, 0.14, "triangle", 0.06, 587);
      }
      const knob = this._getVentWeightPos(vent);
      this.rings.push({
        x: knob.x,
        y: knob.y,
        radius: 14,
        maxRadius: 82,
        alpha: 0.95,
        color: "#ffd27a",
      });
    }

    update(dt) {
      this.time += dt;

      // Keyboard shortcuts for state transitions
      if (this.state === "TITLE") {
        if (this.input.wasPressed("Space") || this.input.wasPressed("Enter")) {
          if (this.sound) this.sound.ensureContext();
          this.state = "PLAYING";
          this.input.endFrame();
          return;
        }
      } else if (this.state === "LOST") {
        if (this.input.wasPressed("KeyR") || this.input.wasPressed("Enter") || this.input.wasPressed("Space")) {
          this.restartLevel();
          this.input.endFrame();
          return;
        }
      } else if (this.state === "WON") {
        if (this.input.wasPressed("KeyR")) {
          this.restartLevel();
          this.input.endFrame();
          return;
        }
        if (this.input.wasPressed("Enter") || this.input.wasPressed("Space")) {
          if (this.level.isFinal) {
            this.loadLevel(0, "PLAYING");
          } else {
            this.advanceLevel();
          }
          this.input.endFrame();
          return;
        }
      } else if (this.state === "ROADMAP") {
        if (this.input.wasPressed("KeyR") || this.input.wasPressed("Enter")) {
          this.restartLevel();
          this.input.endFrame();
          return;
        }
      } else if (this.state === "PLAYING") {
        if (this.input.wasPressed("KeyR")) {
          this.restartLevel();
          this.input.endFrame();
          return;
        }
      }

      const consumedByButton = this._handlePointerAndButtons();
      this._updateCursor();

      // Always keep the scene alive smoothly on TITLE/WON/LOST, but only step player in PLAYING
      this._updateVentsAndPlatforms(dt, !consumedByButton);
      this._updateEruption(dt);
      this._updateParticlesAndRings(dt);

      if (this.state === "PLAYING") {
        this.levelTime += dt;
        this.targetChangeTimer = Math.max(0, this.targetChangeTimer - dt);

        const result = GM.Physics.stepPlayer(
          this.player,
          dt,
          this.input,
          this.level,
          this.platforms,
          this.sound,
          this.level.features && this.level.features.dashEnabled
            ? this.batteries
            : null
        );
        this._updateDashAndBatteries(dt);

        // Track beginner coach milestones, sequential vent targets & active rig switches
        for (const ledge of this.level.ledges) {
          if (ledge.kind !== "safe" && ledge.stageIndex === undefined) continue;
          const onThisSafeLedge =
            this.player.grounded &&
            !this.player.standingPlatform &&
            this.player.x + this.player.w > ledge.x + 4 &&
            this.player.x < ledge.x + ledge.w - 4 &&
            Math.abs(this.player.y + this.player.h - ledge.y) <= 4;
          if (!onThisSafeLedge) continue;

          this.progress.reachedSafeLedge = true;
          const v0 = this.vents[0];
          if (v0 && v0.targets.length > 1 && v0.activeTargetIndex === 0) {
            this._advanceVentTarget(v0);
          }

          const targetVentIdx =
            ledge.stageIndex !== undefined ? ledge.stageIndex : 1;
          if (
            this.vents.length > targetVentIdx &&
            this.activeVentIndex < targetVentIdx
          ) {
            this.activeVentIndex = targetVentIdx;
            const vNext = this.vents[targetVentIdx];
            vNext.targetShiftFlash = 1;
            this.targetChangeBanner = `MOVE TO ${vNext.label} · TUNE TARGET ${vNext.targetCadence.toFixed(1)}s`;
            this.targetChangeTimer = 3.2;
            if (this.sound && typeof this.sound.playTone === "function") {
              this.sound.playTone(440, 0.14, "triangle", 0.06, 587);
            }
            const knobNext = this._getVentWeightPos(vNext);
            this.rings.push({
              x: knobNext.x,
              y: knobNext.y,
              radius: 14,
              maxRadius: 78,
              alpha: 0.95,
              color: "#ffd27a",
            });
          }
        }
        if (this.player.standingPlatform) {
          this.progress.boardedPlatform = true;
        }

        // Check active eruption hazard collision
        let hitEruption = false;
        if (this.eruption && this.eruption.enabled && this.eruption.phase === "eruption") {
          for (const z of this.eruption.zones) {
            const hazardBox = {
              x: z.x + 8,
              y: z.y + 8,
              w: z.w - 16,
              h: z.h - 8,
            };
            if (GM.Physics.rectsOverlap(this.player, hazardBox)) {
              hitEruption = true;
              break;
            }
          }
        }

        if (result.reachedExit) {
          this.state = "WON";
          if (this.sound) this.sound.playWin();
          for (let i = 0; i < 18; i++) {
            const angle = (Math.PI * 2 * i) / 18;
            this._spawnSteam(
              this.level.exit.x + this.level.exit.w / 2,
              this.level.exit.y - 36,
              Math.cos(angle) * (45 + Math.random() * 55),
              Math.sin(angle) * (45 + Math.random() * 55) - 20,
              8 + Math.random() * 5,
              0.9,
              "rgba(255, 210, 122, 0.85)"
            );
          }
        } else if (hitEruption || result.fellInBasin) {
          this.state = "LOST";
          const vent = this.vents[this.activeVentIndex] || this.vents[0];
          if (hitEruption) {
            this.lostTitle = "Caught in Eruption";
            this.lostTip =
              "Tip: Wait on the Safe Wait Ledge during Warning & Eruption, then cross on Recovery or Calm.";
          } else if (vent && !vent.matched) {
            this.lostTitle = "Fell Into the Basin";
            const stageLabel =
              vent.targets.length > 1
                ? `Target ${vent.activeTargetIndex + 1} (${vent.targetCadence.toFixed(1)}s)`
                : `${vent.targetCadence.toFixed(1)}s`;
            this.lostTip = `Tip: Tune ${vent.label} to ${stageLabel} before crossing the platform.`;
          } else {
            this.lostTitle = "Fell Into the Basin";
            this.lostTip =
              "Tip: Wait at the ledge edge until the platform approaches and pauses, then jump onto it.";
          }
          if (this.sound) this.sound.playLose();
          for (let i = 0; i < 12; i++) {
            this._spawnSteam(
              this.player.x + this.player.w / 2 + (Math.random() - 0.5) * 20,
              this.level.world.basinY,
              (Math.random() - 0.5) * 70,
              -40 - Math.random() * 50,
              10 + Math.random() * 6,
              0.85,
              "rgba(255, 232, 180, 0.8)"
            );
          }
        }
      }

      this.input.endFrame();
    }
  }

  GM.Game = Game;
})(window);
