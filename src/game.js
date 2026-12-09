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

  }

  GM.Game = Game;
})(window);
