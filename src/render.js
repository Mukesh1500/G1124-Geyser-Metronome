(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  class Renderer {
    constructor(ctx, width, height) {
      this.ctx = ctx;
      this.width = width;
      this.height = height;
    }

    render(game) {
      const ctx = this.ctx;
      game.uiButtons = [];

      ctx.save();
      this._drawBackground(ctx, game);
      this._drawBasin(ctx, game);
      this._drawVentConduit(ctx, game);
      this._drawLedges(ctx, game);
      this._drawEruptionZones(ctx, game);
      this._drawStartAndExit(ctx, game);
      this._drawVents(ctx, game);
      this._drawPlatforms(ctx, game);
      this._drawParticlesAndRings(ctx, game);
      this._drawPlayer(ctx, game.player, game.state);
      this._drawHUD(ctx, game);

      if (game.state === "TITLE") {
        this._drawTitleOverlay(ctx, game);
      } else if (game.state === "LOST") {
        this._drawLostOverlay(ctx, game);
      } else if (game.state === "WON") {
        this._drawWonOverlay(ctx, game);
      } else if (game.state === "ROADMAP") {
        this._drawRoadmapOverlay(ctx, game);
      }

      // Subtle outer brass frame
      ctx.strokeStyle = "rgba(185, 166, 126, 0.35)";
      ctx.lineWidth = 3;
      roundRectPath(ctx, 1.5, 1.5, this.width - 3, this.height - 3, 4);
      ctx.stroke();

      ctx.restore();
    }

    _registerButton(game, id, x, y, w, h) {
      game.uiButtons.push({ id, x, y, w, h });
      return game.hoveredButtonId === id;
    }

    _drawBackground(ctx, game) {
      const sky = ctx.createLinearGradient(0, 0, 0, this.height);
      sky.addColorStop(0, "#101e31");
      sky.addColorStop(1, "#295064");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, this.width, this.height);

      // Subtle atmospheric dot grid
      ctx.fillStyle = "rgba(228, 189, 131, 0.08)";
      for (let gx = 16; gx < this.width; gx += 32) {
        for (let gy = 16; gy < 420; gy += 32) {
          ctx.beginPath();
          ctx.arc(gx, gy, 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Distant geothermal ridges
      ctx.fillStyle = "#203d4b";
      ctx.beginPath();
      ctx.moveTo(0, 320);
      ctx.lineTo(100, 260);
      ctx.lineTo(190, 285);
      ctx.lineTo(300, 210);
      ctx.lineTo(410, 275);
      ctx.lineTo(525, 220);
      ctx.lineTo(650, 285);
      ctx.lineTo(770, 205);
      ctx.lineTo(880, 262);
      ctx.lineTo(960, 225);
      ctx.lineTo(960, 540);
      ctx.lineTo(0, 540);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#172f40";
      ctx.beginPath();
      ctx.moveTo(0, 370);
      ctx.lineTo(140, 320);
      ctx.lineTo(270, 350);
      ctx.lineTo(420, 295);
      ctx.lineTo(570, 355);
      ctx.lineTo(710, 305);
      ctx.lineTo(850, 348);
      ctx.lineTo(960, 310);
      ctx.lineTo(960, 540);
      ctx.lineTo(0, 540);
      ctx.closePath();
      ctx.fill();

      // Gentle ambient mist wisps in the gap
      const mistOffset = Math.sin(game.time * 0.7) * 14;
      ctx.fillStyle = "rgba(255, 244, 218, 0.05)";
      ctx.beginPath();
      ctx.ellipse(545 + mistOffset, 452, 165, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawBasin(ctx, game) {
      const basinY = game.level.world.basinY;
      const grad = ctx.createLinearGradient(0, basinY, 0, this.height);
      grad.addColorStop(0, "#1d4b5a");
      grad.addColorStop(0.4, "#163544");
      grad.addColorStop(1, "#0f202c");
      ctx.fillStyle = grad;
      ctx.fillRect(0, basinY, this.width, this.height - basinY);

      // Gentle mineral ripple wave
      ctx.strokeStyle = "rgba(145, 198, 162, 0.48)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= this.width; x += 16) {
        const y = basinY + Math.sin(x * 0.03 + game.time * 2.2) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Subtle label in the gap above the basin
      ctx.fillStyle = "rgba(183, 201, 189, 0.45)";
      ctx.font = "600 11px Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("GEOTHERMAL BASIN GAP", 550, basinY - 12);
      ctx.textAlign = "left";
    }

  }

  GM.Renderer = Renderer;
})(window);
