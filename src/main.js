(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;

  function boot() {
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    canvas.width = LOGICAL_WIDTH;
    canvas.height = LOGICAL_HEIGHT;

    const sound = new GM.SoundEngine();
    const input = new GM.InputManager(canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const game = new GM.Game(canvas, input, sound);
    const renderer = new GM.Renderer(ctx, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Expose handle for debugging/testing if needed
    global.__GEYSER_METRONOME__ = game;

    let lastTime = performance.now();

    function frame(now) {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      game.update(dt);
      renderer.render(game);

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window);
