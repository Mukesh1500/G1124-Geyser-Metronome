(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.effects = {
        jump: this.createEffect("https://www.myinstants.com/media/sounds/duck-toy-sound.mp3"),
        eliminated: this.createEffect("https://www.myinstants.com/media/sounds/fahhhhhhhhhhhhhh.mp3"),
        levelComplete: this.createEffect("https://www.myinstants.com/media/sounds/anime-wow-sound-effect.mp3"),
      };
    }

    createEffect(src) {
      if (typeof global.Audio !== "function") return null;
      const audio = new global.Audio(src);
      audio.preload = "auto";
      audio.volume = 0.8;
      return audio;
    }

    playEffect(name) {
      if (this.muted) return;
      const audio = this.effects[name];
      if (!audio) return;
      audio.currentTime = 0;
      const playback = audio.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {});
      }
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTone(freq, duration, type = "sine", volume = 0.08, slideTo = null) {
      const ctx = this.ensureContext();
      if (!ctx || this.muted) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playJump() {
      this.playEffect("jump");
    }

    playDash() {
      this.playTone(340, 0.13, "triangle", 0.06, 620);
    }

    playLand() {
      this.playTone(150, 0.07, "sine", 0.05, 95);
    }

    playBeat(matched) {
      if (matched) {
        this.playTone(523.25, 0.08, "sine", 0.045, 510);
      } else {
        this.playTone(310, 0.055, "triangle", 0.03, 270);
      }
    }

    playMatched() {
      this.playTone(523.25, 0.16, "triangle", 0.07);
      setTimeout(() => this.playTone(659.25, 0.22, "triangle", 0.07), 70);
    }

    playWin() {
      this.playEffect("levelComplete");
    }

    playLose() {
      this.playEffect("eliminated");
    }
  }

  GM.SoundEngine = SoundEngine;
})(window);
