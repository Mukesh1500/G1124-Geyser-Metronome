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

    _drawVentConduit(ctx, game) {
      if (!game.vents.length || !game.platforms.length) return;

      // Dashed pipe linking each vent strictly to its own linked platform(s)
      game.vents.forEach((vent, vIdx) => {
        const linkedPlats = game.platforms.filter(
          (p) => p.ventId === vent.id || (game.vents.length === 1 && !p.ventId)
        );
        if (!linkedPlats.length) return;

        const isActiveRig =
          game.vents.length === 1 || vIdx === game.activeVentIndex;
        const conduitY = Math.max(vent.baseY + 42, 424 - vIdx * 10);
        const maxSpanX = Math.max(...linkedPlats.map((p) => p.endX + p.w / 2));

        ctx.save();
        ctx.globalAlpha = isActiveRig ? 1 : 0.45;
        ctx.strokeStyle = vent.matched
          ? "rgba(134, 194, 157, 0.75)"
          : isActiveRig
          ? "rgba(255, 210, 122, 0.65)"
          : "rgba(241, 198, 116, 0.35)";
        ctx.lineWidth = isActiveRig ? 3.5 : 2.2;
        ctx.setLineDash([7, 7]);
        ctx.lineDashOffset = -game.time * (vent.matched ? 26 : 14);
        ctx.beginPath();
        ctx.moveTo(vent.x, vent.baseY + 12);
        ctx.lineTo(vent.x, conduitY);
        ctx.lineTo(maxSpanX, conduitY);
        ctx.stroke();
        ctx.restore();
      });

      // Platform travel rails across the gap(s)
      ctx.save();
      ctx.strokeStyle = "rgba(189, 208, 155, 0.25)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      for (const plat of game.platforms) {
        ctx.beginPath();
        ctx.moveTo(plat.startX, plat.startY + 9);
        ctx.lineTo(plat.endX + plat.w, plat.endY + 9);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawLedges(ctx, game) {
      for (const ledge of game.level.ledges) {
        // Main stone block
        ctx.fillStyle = "#49645e";
        roundRectPath(ctx, ledge.x, ledge.y, ledge.w, ledge.h, 8);
        ctx.fill();

        // Top mossy/sage rim (glowing emerald on Recharge Ledge)
        ctx.fillStyle = ledge.recharge ? "#86c29d" : "#9dbb91";
        roundRectPath(ctx, ledge.x, ledge.y, ledge.w, 10, 4);
        ctx.fill();

        // Recharge pad aura & label
        if (ledge.recharge) {
          const pulse = 0.55 + 0.45 * Math.sin(game.time * 4);
          ctx.fillStyle = `rgba(134, 194, 157, ${0.14 * pulse})`;
          roundRectPath(ctx, ledge.x + 12, ledge.y - 16, ledge.w - 24, 16, 6);
          ctx.fill();

          ctx.strokeStyle = `rgba(134, 194, 157, ${0.55 * pulse})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(ledge.x + 14, ledge.y + 2);
          ctx.lineTo(ledge.x + ledge.w - 14, ledge.y + 2);
          ctx.stroke();

          ctx.fillStyle = "#91c6a2";
          ctx.font = "700 9.5px Verdana, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("⚡ ENERGY RECHARGE", ledge.x + ledge.w / 2, ledge.y - 5);
          ctx.textAlign = "left";
        }

        // Subtle stone bevel border
        ctx.strokeStyle = "rgba(255, 241, 209, 0.14)";
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, ledge.x + 1, ledge.y + 1, ledge.w - 2, ledge.h - 2, 8);
        ctx.stroke();

        // Ledge role label (skip inside label on thin shelves like floating bypasses)
        if (ledge.h >= 40) {
          ctx.fillStyle = "rgba(214, 221, 197, 0.65)";
          ctx.font = "700 10.5px Verdana, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(ledge.label, ledge.x + ledge.w / 2, ledge.y + 29);
          ctx.textAlign = "left";
        }
      }

      // Optional dash shortcut arc indicator
      if (game.level.dashHint) {
        const dh = game.level.dashHint;
        ctx.save();
        ctx.strokeStyle = "rgba(134, 194, 157, 0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -game.time * 24;
        ctx.beginPath();
        ctx.moveTo(dh.fromX, dh.fromY);
        ctx.quadraticCurveTo(
          (dh.fromX + dh.toX) / 2,
          Math.min(dh.fromY, dh.toY) - 44,
          dh.toX,
          dh.toY
        );
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = "rgba(16, 28, 42, 0.85)";
        roundRectPath(ctx, (dh.fromX + dh.toX) / 2 - 74, dh.fromY - 52, 148, 20, 6);
        ctx.fill();
        ctx.strokeStyle = "rgba(134, 194, 157, 0.65)";
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = "#91c6a2";
        ctx.font = "700 9.5px Verdana, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(dh.label, (dh.fromX + dh.toX) / 2, dh.fromY - 38.5);
        ctx.textAlign = "left";
      }

      // Branching route indicators (e.g. Level 6 fast dash vs safe, Level 8 upper bypass vs eruption route)
      if (Array.isArray(game.level.routeHints)) {
        for (const rh of game.level.routeHints) {
          const isDash = rh.kind === "dash";
          const isEruptionRoute = rh.kind === "eruption-route";
          let color = isDash ? "#ffd27a" : "#9fd8cc";
          let labelText = rh.label;

          if (isEruptionRoute && game.eruption && game.eruption.enabled) {
            const ph = game.eruption.phase;
            if (ph === "eruption") {
              color = "#ff9e74";
              labelText = "LOWER · BLOCKED";
            } else if (ph === "warning") {
              color = "#ffd08a";
              labelText = "LOWER · BLOCKS SOON";
            } else {
              color = "#91c6a2";
              labelText = "LOWER · OPEN";
            }
          }

          ctx.save();
          ctx.strokeStyle = isEruptionRoute
            ? color
            : isDash
            ? "rgba(255, 210, 122, 0.52)"
            : "rgba(159, 216, 204, 0.45)";
          ctx.globalAlpha = isEruptionRoute ? 0.65 : 1;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = -game.time * (isDash ? 28 : 14);
          ctx.beginPath();
          ctx.moveTo(rh.fromX, rh.fromY);
          if (isDash) {
            ctx.quadraticCurveTo(
              (rh.fromX + rh.toX) / 2,
              Math.min(rh.fromY, rh.toY) - (rh.arcLift || 44),
              rh.toX,
              rh.toY
            );
          } else {
            ctx.lineTo(rh.toX, rh.toY);
          }
          ctx.stroke();
          ctx.restore();

          const lx = rh.labelX || (rh.fromX + rh.toX) / 2;
          const ly = rh.labelY || rh.fromY - 46;
          ctx.font = "700 9.5px Verdana, sans-serif";
          const lw = Math.max(122, ctx.measureText(labelText).width + 20);
          ctx.fillStyle = "rgba(16, 28, 42, 0.88)";
          roundRectPath(ctx, lx - lw / 2, ly - 13, lw, 20, 6);
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.fillStyle = color;
          ctx.textAlign = "center";
          ctx.fillText(labelText, lx, ly + 0.5);
          ctx.textAlign = "left";
        }
      }
    }

    _drawStartAndExit(ctx, game) {
      const { start, exit } = game.level;

      // Start pad marker
      ctx.fillStyle = "#2b4248";
      roundRectPath(ctx, start.x - 24, start.y - 6, 48, 6, 3);
      ctx.fill();
      ctx.fillStyle = "#ffd27a";
      ctx.fillRect(start.x - 16, start.y - 6, 32, 3);

      // Exit archway
      const gateX = exit.x;
      const gateY = exit.y - exit.h;
      const glow = 0.65 + 0.35 * Math.sin(game.time * 3.2);

      // Soft aura behind exit
      const aura = ctx.createRadialGradient(
        gateX + exit.w / 2,
        gateY + exit.h / 2,
        6,
        gateX + exit.w / 2,
        gateY + exit.h / 2,
        56
      );
      aura.addColorStop(0, `rgba(255, 210, 122, ${0.35 * glow})`);
      aura.addColorStop(1, "rgba(255, 210, 122, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(gateX + exit.w / 2, gateY + exit.h / 2, 56, 0, Math.PI * 2);
      ctx.fill();

      // Arch frame
      ctx.fillStyle = "#253942";
      ctx.strokeStyle = "#ffd27a";
      ctx.lineWidth = 3;
      roundRectPath(ctx, gateX, gateY, exit.w, exit.h, 24);
      ctx.fill();
      ctx.stroke();

      // Inner portal shimmer
      const innerGrad = ctx.createLinearGradient(0, gateY + 10, 0, exit.y);
      innerGrad.addColorStop(0, `rgba(255, 228, 156, ${0.75 * glow})`);
      innerGrad.addColorStop(1, "rgba(134, 194, 157, 0.55)");
      ctx.fillStyle = innerGrad;
      roundRectPath(ctx, gateX + 9, gateY + 10, exit.w - 18, exit.h - 10, 16);
      ctx.fill();

      // Exit sign pill
      ctx.fillStyle = "#101c2a";
      roundRectPath(ctx, gateX + 2, gateY - 26, exit.w - 4, 20, 6);
      ctx.fill();
      ctx.strokeStyle = "#ffd27a";
      ctx.lineWidth = 1.5;
      ctx.stroke();
        ctx.fillStyle = "#ffd27a";
        ctx.font = "700 11px Verdana, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(exit.label, gateX + exit.w / 2, gateY - 12);
        ctx.textAlign = "left";
    }

    _drawEruptionZones(ctx, game) {
      const er = game.eruption;
      if (!er || !er.enabled || !er.zones.length) return;

      const phase = er.phase;
      const rem = er.remaining;

      for (const z of er.zones) {
        const cx = z.x + z.w / 2;

        // Thermal fissure grate on top of bridge ledge
        ctx.fillStyle =
          phase === "eruption"
            ? "#5a2b28"
            : phase === "warning"
            ? "#4a3326"
            : "#253941";
        ctx.strokeStyle =
          phase === "eruption"
            ? "#e58c55"
            : phase === "warning"
            ? "#f0b85f"
            : phase === "recovery"
            ? "#9fd8cc"
            : "#7c9498";
        ctx.lineWidth = 2;
        roundRectPath(ctx, z.x + 6, z.baseY - 6, z.w - 12, 8, 3);
        ctx.fill();
        ctx.stroke();

        // Fissure vents / slats
        ctx.strokeStyle =
          phase === "eruption"
            ? "#ffd27a"
            : phase === "warning"
            ? "#f0b85f"
            : "#4e676c";
        ctx.lineWidth = 2;
        for (let sx = z.x + 16; sx < z.x + z.w - 12; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx, z.baseY - 4);
          ctx.lineTo(sx, z.baseY);
          ctx.stroke();
        }

        // Visual plume / hazard zone column
        if (phase === "eruption") {
          const shimmer = 0.75 + 0.25 * Math.sin(game.time * 16);
          const grad = ctx.createLinearGradient(0, z.y, 0, z.baseY);
          grad.addColorStop(0, "rgba(246, 217, 162, 0.18)");
          grad.addColorStop(0.45, `rgba(240, 168, 86, ${0.65 * shimmer})`);
          grad.addColorStop(1, `rgba(229, 120, 72, ${0.85 * shimmer})`);
          ctx.fillStyle = grad;
          roundRectPath(ctx, z.x + 4, z.y, z.w - 8, z.h, 16);
          ctx.fill();

          // Inner bright steam jets
          ctx.fillStyle = "rgba(255, 240, 200, 0.55)";
          for (let j = 0; j < 3; j++) {
            const jx = z.x + 22 + j * 30 + Math.sin(game.time * 12 + j) * 4;
            const jh = z.h * (0.68 + 0.14 * Math.sin(game.time * 14 + j * 2));
            roundRectPath(ctx, jx, z.baseY - jh, 10, jh - 4, 5);
            ctx.fill();
          }

          ctx.strokeStyle = "#e58c55";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          roundRectPath(ctx, z.x + 4, z.y, z.w - 8, z.h, 12);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (phase === "warning") {
          const pulse = 0.4 + 0.6 * Math.abs(Math.sin(game.time * 8));
          ctx.save();
          ctx.strokeStyle = `rgba(240, 184, 95, ${0.7 * pulse})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          roundRectPath(ctx, z.x + 6, z.y + 24, z.w - 12, z.h - 24, 10);
          ctx.stroke();
          ctx.restore();
        } else if (phase === "recovery") {
          ctx.fillStyle = "rgba(159, 216, 204, 0.12)";
          roundRectPath(ctx, z.x + 8, z.y + 34, z.w - 16, z.h - 34, 10);
          ctx.fill();
        }

        // World pressure clock dial & label above the eruption zone
        const dialX = cx + (z.dialOffsetX || 0);
        const dialY = z.y - 24;
        ctx.fillStyle =
          phase === "eruption"
            ? "#2d1a1f"
            : phase === "warning"
            ? "#281f28"
            : "#101c2a";
        ctx.strokeStyle =
          phase === "eruption"
            ? "#e58c55"
            : phase === "warning"
            ? "#f0b85f"
            : phase === "recovery"
            ? "#9fd8cc"
            : "#86c29d";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(dialX, dialY, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Sweeping progress arc around clock
        const frac = er.duration > 0 ? er.elapsed / er.duration : 0;
        ctx.strokeStyle = "#ffd27a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(
          dialX,
          dialY,
          13,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * frac
        );
        ctx.stroke();

        // Shape/letter inside dial so state never relies on color alone
        ctx.fillStyle = "#fff1d1";
        ctx.font = "700 10px Verdana, sans-serif";
        ctx.textAlign = "center";
        const dialSymbol =
          phase === "eruption"
            ? "!"
            : phase === "warning"
            ? "▲"
            : phase === "recovery"
            ? "~"
            : "✓";
        ctx.fillText(dialSymbol, dialX, dialY + 3.5);

        // Phase pill below dial
        const pillText =
          phase === "eruption"
            ? `UNSAFE · ${rem.toFixed(1)}s`
            : phase === "warning"
            ? `ERUPT IN ${rem.toFixed(1)}s`
            : phase === "recovery"
            ? `RECOVERY · ${rem.toFixed(1)}s`
            : `CALM · ${rem.toFixed(1)}s`;
        const pillColor =
          phase === "eruption"
            ? "#ff9e74"
            : phase === "warning"
            ? "#ffd08a"
            : phase === "recovery"
            ? "#a8dcd0"
            : "#91c6a2";

        ctx.fillStyle = "rgba(16, 28, 42, 0.92)";
        roundRectPath(ctx, dialX - 60, dialY - 46, 120, 20, 6);
        ctx.fill();
        ctx.strokeStyle = pillColor;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = pillColor;
        ctx.font = "700 9.5px Verdana, sans-serif";
        ctx.fillText(pillText, dialX, dialY - 32.5);
        ctx.textAlign = "left";
      }
    }

    _drawVents(ctx, game) {
      game.vents.forEach((vent, vIdx) => {
        const vx = vent.x;
        const baseY = vent.baseY;
        const isMultiVent = game.vents.length > 1;
        const isActiveRig = !isMultiVent || vIdx === game.activeVentIndex;
        const knobY =
          vent.trackTopY + (vent.trackBottomY - vent.trackTopY) * vent.weightPos;

        ctx.save();
        if (isMultiVent && !isActiveRig) {
          ctx.globalAlpha = 0.72;
        }

        // Active rig label above chimney on multi-vent levels
        if (isMultiVent) {
          const rigLabel = isActiveRig
            ? `${vent.label} · ACTIVE`
            : vent.matched
            ? `${vent.label} · OK ✓`
            : vent.label;
          ctx.fillStyle = isActiveRig
            ? "rgba(16, 28, 42, 0.94)"
            : "rgba(16, 28, 42, 0.78)";
          roundRectPath(ctx, vx - 46, vent.trackTopY - 48, 92, 18, 6);
          ctx.fill();
          ctx.strokeStyle = isActiveRig
            ? vent.matched
              ? "#86c29d"
              : "#ffd27a"
            : "#687b75";
          ctx.lineWidth = isActiveRig ? 1.6 : 1;
          ctx.stroke();
          ctx.fillStyle = isActiveRig
            ? vent.matched
              ? "#91c6a2"
              : "#ffd27a"
            : "#b7c9bd";
          ctx.font = "700 9.5px Verdana, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(rigLabel, vx, vent.trackTopY - 36);
          ctx.textAlign = "left";
        }

        // Vent pedestal housing
        ctx.fillStyle = "#364c50";
        ctx.strokeStyle = vent.matched
          ? "#86c29d"
          : isActiveRig
          ? "#ffd27a"
          : "#8f856b";
        ctx.lineWidth = isActiveRig ? 2.8 : 2;
        roundRectPath(ctx, vx - 24, baseY - 46, 48, 46, 6);
        ctx.fill();
        ctx.stroke();

        // Steam chimney cap at top of track
        ctx.fillStyle = "#63766c";
        ctx.strokeStyle = "#d2be91";
        ctx.lineWidth = 2;
        roundRectPath(ctx, vx - 12, vent.trackTopY - 24, 24, 16, 4);
        ctx.fill();
        ctx.stroke();

        // Vertical brass pendulum track rail
        ctx.strokeStyle = "#22333b";
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(vx, vent.trackTopY);
        ctx.lineTo(vx, vent.trackBottomY);
        ctx.stroke();

        ctx.strokeStyle = "#91a8a3";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(vx, vent.trackTopY);
        ctx.lineTo(vx, vent.trackBottomY);
        ctx.stroke();

        // Track tick marks
        ctx.strokeStyle = "rgba(255, 241, 209, 0.35)";
        ctx.lineWidth = 1.5;
        for (let i = 0; i <= 4; i++) {
          const ty =
            vent.trackTopY + ((vent.trackBottomY - vent.trackTopY) * i) / 4;
          ctx.beginPath();
          ctx.moveTo(vx - 11, ty);
          ctx.lineTo(vx - 6, ty);
          ctx.moveTo(vx + 6, ty);
          ctx.lineTo(vx + 11, ty);
          ctx.stroke();
        }

        // All target cadence notches & flags along track
        const tolSpan =
          (vent.tolerance / (vent.maxCadence - vent.minCadence)) *
          (vent.trackBottomY - vent.trackTopY);
        const multiTarget = vent.targets && vent.targets.length > 1;

        (vent.targets || [vent.targetCadence]).forEach((tVal, tIdx) => {
          const tNorm =
            (tVal - vent.minCadence) / (vent.maxCadence - vent.minCadence);
          const ty =
            vent.trackTopY + (vent.trackBottomY - vent.trackTopY) * tNorm;
          const isActive = tIdx === (vent.activeTargetIndex || 0);
          const isDone = tIdx < (vent.activeTargetIndex || 0);

          if (isActive) {
            ctx.fillStyle = vent.matched
              ? "rgba(134, 194, 157, 0.42)"
              : "rgba(241, 198, 116, 0.28)";
            roundRectPath(ctx, vx - 14, ty - tolSpan, 28, tolSpan * 2, 4);
            ctx.fill();

            if (vent.targetShiftFlash > 0) {
              ctx.strokeStyle = `rgba(255, 210, 122, ${vent.targetShiftFlash})`;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(vx, ty, 20 + (1 - vent.targetShiftFlash) * 18, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          ctx.strokeStyle = isActive
            ? vent.matched
              ? "#86c29d"
              : "#ffd27a"
            : isDone
            ? "rgba(134, 194, 157, 0.45)"
            : "rgba(241, 198, 116, 0.45)";
          ctx.lineWidth = isActive ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.moveTo(vx - (isActive ? 18 : 13), ty);
          ctx.lineTo(vx + (isActive ? 18 : 13), ty);
          ctx.stroke();

          // Target tag on the right of track
          const tagW = multiTarget ? 72 : 62;
          ctx.fillStyle = isActive ? "#101c2a" : "rgba(16, 28, 42, 0.72)";
          roundRectPath(ctx, vx + 22, ty - 10, tagW, 20, 5);
          ctx.fill();
          ctx.strokeStyle = isActive
            ? vent.matched
              ? "#86c29d"
              : "#ffd27a"
            : isDone
            ? "rgba(134, 194, 157, 0.45)"
            : "rgba(241, 198, 116, 0.45)";
          ctx.lineWidth = isActive ? 1.8 : 1;
          ctx.stroke();

          ctx.fillStyle = isActive
            ? vent.matched
              ? "#91c6a2"
              : "#ffd27a"
            : isDone
            ? "rgba(145, 198, 162, 0.7)"
            : "rgba(255, 210, 122, 0.7)";
          ctx.font = isActive
            ? "700 10px Verdana, sans-serif"
            : "600 9.5px Verdana, sans-serif";
          const tagLabel = multiTarget
            ? isDone
              ? `✓ ${tVal.toFixed(1)}s`
              : `${tIdx + 1}: ${tVal.toFixed(1)}s`
            : `${tVal.toFixed(1)}s`;
          ctx.fillText(tagLabel, vx + 30, ty + 3.5);
        });

        // Draggable brass pendulum weight knob
        const knobHighlight = vent.dragging || vent.hovered;
        if (knobHighlight || vent.matchFlash > 0) {
          ctx.beginPath();
          ctx.arc(vx, knobY, 24 + vent.matchFlash * 8, 0, Math.PI * 2);
          ctx.fillStyle = vent.matched
            ? "rgba(134, 194, 157, 0.25)"
            : "rgba(255, 210, 122, 0.24)";
          ctx.fill();
        }

        ctx.fillStyle = vent.matched ? "#86c29d" : "#f1c674";
        ctx.strokeStyle = knobHighlight ? "#ffffff" : "#fff1d1";
        ctx.lineWidth = knobHighlight ? 2.5 : 2;
        roundRectPath(ctx, vx - 20, knobY - 11, 40, 22, 9);
        ctx.fill();
        ctx.stroke();

        // Grip grooves on weight
        ctx.strokeStyle = "#2b393e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(vx - 10, knobY - 3);
        ctx.lineTo(vx + 10, knobY - 3);
        ctx.moveTo(vx - 10, knobY + 3);
        ctx.lineTo(vx + 10, knobY + 3);
        ctx.stroke();

        // Helpful "DRAG" callout beside knob while untuned
        if (!vent.matched) {
          ctx.fillStyle = "rgba(16, 28, 42, 0.92)";
          roundRectPath(ctx, vx - 78, knobY - 11, 52, 22, 6);
          ctx.fill();
          ctx.strokeStyle = "#ffd27a";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = "#fff1d1";
          ctx.font = "700 10px Verdana, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("DRAG ↕", vx - 52, knobY + 3.5);
          ctx.textAlign = "left";
        }

        // Metronome dial & swinging needle inside vent housing
        const dialY = baseY - 23;
        ctx.fillStyle = "#203037";
        ctx.strokeStyle = vent.matched ? "#86c29d" : "#d2be91";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(vx, dialY, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Beat pulse ring on dial
        if (vent.beatPulse > 0) {
          ctx.strokeStyle = vent.matched
            ? `rgba(134, 194, 157, ${vent.beatPulse * 0.8})`
            : `rgba(255, 210, 122, ${vent.beatPulse * 0.7})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(vx, dialY, 16 + (1 - vent.beatPulse) * 14, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Oscillating needle
        const needleLen = 11;
        const nx = vx + Math.sin(vent.swingAngle) * needleLen;
        const ny = dialY - Math.cos(vent.swingAngle) * needleLen;
        ctx.strokeStyle = vent.matched ? "#91c6a2" : "#ffd27a";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(vx, dialY + 4);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Pivot dot
        ctx.fillStyle = "#fff1d1";
        ctx.beginPath();
        ctx.arc(vx, dialY + 4, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      });
    }

    _drawPlatforms(ctx, game) {
      for (const plat of game.platforms) {
        const vent =
          game.vents.find((v) => v.id === plat.ventId) || game.vents[0];
        const matched =
          plat.targetStage !== undefined
            ? Boolean(plat.stageMatched)
            : Boolean(vent && vent.matched);
        const locked = Boolean(plat.stageLocked);
        const cleared = Boolean(plat.stageCleared);

        // Soft glow when ready to board or disembark
        if (plat.boardingReady || plat.exitReady) {
          ctx.fillStyle = plat.boardingReady
            ? "rgba(134, 194, 157, 0.25)"
            : "rgba(255, 210, 122, 0.25)";
          roundRectPath(ctx, plat.x - 6, plat.y - 6, plat.w + 12, plat.h + 12, 10);
          ctx.fill();
        }

        // Platform body
        ctx.fillStyle = matched
          ? "#688477"
          : locked
          ? "#41545c"
          : cleared
          ? "#556f68"
          : "#55686d";
        ctx.strokeStyle = matched
          ? "#bdd09b"
          : locked
          ? "#7c9498"
          : cleared
          ? "#8bb89b"
          : "#e5a657";
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, plat.x, plat.y, plat.w, plat.h, 5);
        ctx.fill();
        ctx.stroke();

        // Brass deck rivets / struts along top
        ctx.strokeStyle = matched ? "#d1bf91" : locked ? "#768d8f" : "#c78e52";
        ctx.lineWidth = 2;
        for (let rx = plat.x + 16; rx < plat.x + plat.w - 10; rx += 22) {
          ctx.beginPath();
          ctx.moveTo(rx, plat.y + 3);
          ctx.lineTo(rx, plat.y + plat.h - 3);
          ctx.stroke();
        }

        // Status cue above platform
        let badgeText = matched ? "STEADY" : "UNTUNED";
        let badgeColor = matched ? "#91c6a2" : "#f0b85f";
        if (locked && vent && vent.targets) {
          const tVal = vent.targets[plat.targetStage];
          badgeText = `STAGE 2: ${tVal.toFixed(1)}s`;
          badgeColor = "#b7c9bd";
        } else if (cleared) {
          badgeText = "CLEARED";
          badgeColor = "#8bb89b";
        } else if (plat.boardingReady) {
          badgeText = "BOARD NOW";
          badgeColor = "#91c6a2";
        } else if (plat.exitReady) {
          badgeText = "EXIT →";
          badgeColor = "#ffd27a";
        } else if (plat.approaching) {
          badgeText = "APPROACHING";
          badgeColor = "#a8dcd0";
        }

        ctx.fillStyle = "rgba(16, 28, 42, 0.88)";
        roundRectPath(ctx, plat.x + plat.w / 2 - 48, plat.y - 26, 96, 19, 6);
        ctx.fill();
        ctx.strokeStyle = badgeColor;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.fillStyle = badgeColor;
        ctx.font = "700 10px Verdana, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(badgeText, plat.x + plat.w / 2, plat.y - 13);
        ctx.textAlign = "left";
      }
    }

    _drawParticlesAndRings(ctx, game) {
      for (const ring of game.rings) {
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = ring.alpha;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const pt of game.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.tint;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const ghost of game.dashGhosts || []) {
        const alpha = Math.max(0, (ghost.life / ghost.maxLife) * 0.45);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#86c29d";
        roundRectPath(ctx, ghost.x + 2, ghost.y + 6, ghost.w - 4, ghost.h - 10, 8);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawPlayer(ctx, p, gameState) {
      if (gameState === "LOST") return;

      const cx = p.x + p.w / 2;
      const bottomY = p.y + p.h;
      const walkBob = p.grounded ? Math.abs(Math.sin(p.walkPhase)) * 2.5 : 0;
      const isDashing = (p.dashTimer || 0) > 0;
      const stretchX = isDashing
        ? 1.24
        : 1 - p.jumpStretch * 0.12 + p.landSquash * 0.14;
      const stretchY = isDashing
        ? 0.84
        : 1 + p.jumpStretch * 0.14 - p.landSquash * 0.14;

      ctx.save();
      ctx.translate(cx, bottomY - walkBob);
      ctx.scale(stretchX * p.facing, stretchY);

      if (isDashing) {
        ctx.fillStyle = "rgba(134, 194, 157, 0.35)";
        ctx.beginPath();
        ctx.ellipse(-4, -21, 20, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground shadow
      if (p.grounded) {
        ctx.fillStyle = "rgba(10, 18, 28, 0.35)";
        ctx.beginPath();
        ctx.ellipse(0, walkBob, 14, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Feet / boots
      const stride = p.grounded ? Math.sin(p.walkPhase) * 5 : 4;
      ctx.fillStyle = "#355c67";
      ctx.strokeStyle = "#222b33";
      ctx.lineWidth = 2;
      roundRectPath(ctx, -10 + stride * 0.5, -9, 9, 9, 3);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 1 - stride * 0.5, -9, 9, 9, 3);
      ctx.fill();
      ctx.stroke();

      // Parka torso
      ctx.fillStyle = "#e9b56d";
      ctx.strokeStyle = "#2d282d";
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, -12, -34, 24, 27, 10);
      ctx.fill();
      ctx.stroke();

      // Scarf accent
      ctx.fillStyle = "#d57954";
      roundRectPath(ctx, -13, -24, 18, 6, 3);
      ctx.fill();

      // Explorer cap / hood
      ctx.fillStyle = "#314451";
      ctx.strokeStyle = "#2d282d";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -31, 11.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Face visor
      ctx.fillStyle = "#f4d08c";
      roundRectPath(ctx, -8, -30, 18, 12, 5);
      ctx.fill();

      // Eyes (facing right in local space)
      ctx.fillStyle = "#24313a";
      ctx.beginPath();
      ctx.arc(1, -24, 1.8, 0, Math.PI * 2);
      ctx.arc(7, -24, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawHUD(ctx, game) {
      const lvl = game.level;
      const vent = game.vents[0];

      // Top-left title & level badge
      ctx.fillStyle = "#fff1d1";
      ctx.font = "700 18px Verdana, sans-serif";
      ctx.fillText("GEYSER METRONOME", 24, 34);
      ctx.fillStyle = "#b7c9bd";
      ctx.font = "600 11px Verdana, sans-serif";
      ctx.fillText(`LEVEL ${lvl.code} · ${lvl.title.toUpperCase()}`, 25, 52);

      // Top-center adaptive coach prompt
      if (game.state === "PLAYING") {
        const prompt = game.getCoachPrompt();
        ctx.font = "600 12px Verdana, sans-serif";
        const textW = ctx.measureText(prompt).width;
        const pillW = Math.min(540, Math.max(300, textW + 34));
        const pillX = (this.width - pillW) / 2;

        ctx.fillStyle = "rgba(16, 28, 42, 0.88)";
        roundRectPath(ctx, pillX, 16, pillW, 34, 17);
        ctx.fill();
        ctx.strokeStyle = vent && vent.matched ? "#86c29d" : "#687b75";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = "#efe5cb";
        ctx.textAlign = "center";
        ctx.fillText(prompt, this.width / 2, 37);
        ctx.textAlign = "left";

        // Target change alert banner (e.g., Level 3 switching from 1.4s -> 3.0s)
        if (game.targetChangeTimer > 0 && game.targetChangeBanner) {
          const alpha = Math.min(1, game.targetChangeTimer * 1.4);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = "700 12px Verdana, sans-serif";
          const bw = Math.max(320, ctx.measureText(game.targetChangeBanner).width + 36);
          const bx = (this.width - bw) / 2;
          ctx.fillStyle = "rgba(42, 31, 24, 0.94)";
          roundRectPath(ctx, bx, 56, bw, 28, 10);
          ctx.fill();
          ctx.strokeStyle = "#ffd27a";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = "#ffd27a";
          ctx.textAlign = "center";
          ctx.fillText(game.targetChangeBanner, this.width / 2, 74);
          ctx.textAlign = "left";
          ctx.restore();
        }
      }

      // Top-right HUD buttons: Sound & Restart
      this._drawHudButton(
        ctx,
        game,
        "sound",
        742,
        18,
        88,
        30,
        game.sound && game.sound.muted ? "Sound: Off" : "Sound: On",
        "#1b2d3c",
        "#687b75"
      );
      this._drawHudButton(
        ctx,
        game,
        "restart",
        838,
        18,
        98,
        30,
        "Restart (R)",
        "#1b2d3c",
        "#b7a27a"
      );

      // Bottom-left Vent Cadence HUD Card(s)
      const isMultiVent = game.vents.length > 1;
      const isThreeVents = game.vents.length >= 3;
      game.vents.forEach((vItem, vIdx) => {
        const cardX = isThreeVents
          ? 20 + vIdx * 212
          : isMultiVent
          ? 24 + vIdx * 300
          : 24;
        const cardY = 434;
        const cardW = isThreeVents ? 204 : isMultiVent ? 288 : 368;
        const cardH = 90;
        const multiTarget = vItem.targets && vItem.targets.length > 1;
        const isActiveRig = !isMultiVent || vIdx === game.activeVentIndex;
        const stageTag = multiTarget
          ? ` (${(vItem.activeTargetIndex || 0) + 1}/${vItem.targets.length})`
          : "";
        const shortName = isThreeVents ? `V${vIdx + 1}` : vItem.label;

        ctx.fillStyle = isActiveRig
          ? "rgba(16, 28, 42, 0.95)"
          : "rgba(14, 24, 36, 0.84)";
        roundRectPath(ctx, cardX, cardY, cardW, cardH, 9);
        ctx.fill();
        ctx.strokeStyle =
          vItem.targetShiftFlash > 0
            ? "#ffd27a"
            : vItem.matched
            ? "#86c29d"
            : isActiveRig
            ? "#ffd27a"
            : "#536764";
        ctx.lineWidth = vItem.targetShiftFlash > 0 ? 2.8 : isActiveRig ? 2.2 : 1.5;
        ctx.stroke();

        // Status header: explicitly indicates active rig and match/miss status
        let statusText = `${shortName}${stageTag} · CADENCE MATCHED ✓`;
        if (isThreeVents) {
          statusText = `${shortName} · MATCHED ✓`;
        }
        let statusColor = "#91c6a2";
        if (!vItem.matched) {
          const diff = vItem.cadence - vItem.targetCadence;
          const missHint = diff < 0 ? "TOO FAST" : "TOO SLOW";
          if (isMultiVent) {
            statusText = isActiveRig
              ? `${shortName} · ACTIVE · ${missHint}`
              : `${shortName} · ${vIdx > game.activeVentIndex ? "NEXT" : "UNTUNED"}`;
          } else if (multiTarget) {
            statusText = `${vItem.label}${stageTag} · ${missHint} (MISSES TARGET)`;
          } else {
            statusText = `${vItem.label} · DRAG WEIGHT TO MATCH`;
          }
          statusColor = isActiveRig ? "#ffd27a" : "#c7b287";
        } else if (isMultiVent && isActiveRig) {
          statusText = `${shortName} · ACTIVE · MATCHED ✓`;
        }
        ctx.fillStyle = statusColor;
        ctx.font = isThreeVents
          ? "700 9.5px Verdana, sans-serif"
          : "700 10.5px Verdana, sans-serif";
        ctx.fillText(statusText, cardX + (isThreeVents ? 11 : 14), cardY + 22);

        // Beat indicator dot on top-right of card
        const pulseScale = 1 + vItem.beatPulse * 0.45;
        ctx.fillStyle = vItem.matched ? "#86c29d" : "#f1c674";
        ctx.beginPath();
        ctx.arc(
          cardX + cardW - (isThreeVents ? 15 : 20),
          cardY + 18,
          (isThreeVents ? 4.2 : 5) * pulseScale,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Target & Current numeric readouts
        if (isThreeVents) {
          ctx.fillStyle = "#fff0cf";
          ctx.font = "600 11px Verdana, sans-serif";
          ctx.fillText("Tgt", cardX + 11, cardY + 45);
          ctx.fillStyle = "#f1c674";
          ctx.font = "700 13px Verdana, sans-serif";
          ctx.fillText(`${vItem.targetCadence.toFixed(1)}s`, cardX + 38, cardY + 45);

          ctx.fillStyle = "#fff0cf";
          ctx.font = "600 11px Verdana, sans-serif";
          ctx.fillText("Cur", cardX + 98, cardY + 45);
          ctx.fillStyle = vItem.matched ? "#91c6a2" : "#ffcf87";
          ctx.font = "700 13px Verdana, sans-serif";
          ctx.fillText(`${vItem.cadence.toFixed(1)}s`, cardX + 126, cardY + 45);
        } else {
          ctx.fillStyle = "#fff0cf";
          ctx.font = "600 12.5px Verdana, sans-serif";
          ctx.fillText(
            multiTarget ? `Target ${vItem.activeTargetIndex + 1}` : "Target",
            cardX + 14,
            cardY + 45
          );
          ctx.fillStyle = "#f1c674";
          ctx.font = "700 14.5px Verdana, sans-serif";
          ctx.fillText(
            `${vItem.targetCadence.toFixed(1)}s`,
            cardX + (multiTarget ? 80 : isMultiVent ? 64 : 70),
            cardY + 45
          );

          ctx.fillStyle = "#fff0cf";
          ctx.font = "600 12.5px Verdana, sans-serif";
          ctx.fillText("Current", cardX + (isMultiVent ? 124 : 156), cardY + 45);
          ctx.fillStyle = vItem.matched ? "#91c6a2" : "#ffcf87";
          ctx.font = "700 14.5px Verdana, sans-serif";
          ctx.fillText(
            `${vItem.cadence.toFixed(1)}s`,
            cardX + (isMultiVent ? 184 : 220),
            cardY + 45
          );
        }

        // Interactive horizontal cadence slider inside card
        const sx = cardX + (isThreeVents ? 12 : isMultiVent ? 16 : 18);
        const sy = cardY + 72;
        const sw = isThreeVents ? 148 : isMultiVent ? 212 : 260;

        ctx.strokeStyle = "#3a5159";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + sw, sy);
        ctx.stroke();

        // Target markers on HUD slider
        (vItem.targets || [vItem.targetCadence]).forEach((tVal, tIdx) => {
          const targetT =
            (tVal - vItem.minCadence) / (vItem.maxCadence - vItem.minCadence);
          const tx = sx + sw * targetT;
          const isActiveTarget = tIdx === (vItem.activeTargetIndex || 0);
          ctx.strokeStyle = isActiveTarget
            ? "#ffd27a"
            : "rgba(183, 201, 189, 0.55)";
          ctx.lineWidth = isActiveTarget ? 2.8 : 1.8;
          ctx.beginPath();
          ctx.moveTo(tx, sy - (isActiveTarget ? 8 : 5));
          ctx.lineTo(tx, sy + (isActiveTarget ? 8 : 5));
          ctx.stroke();
        });

        // Filled bar & draggable handle on HUD slider
        const kx = sx + sw * vItem.weightPos;
        ctx.strokeStyle = vItem.matched ? "#86c29d" : "#d8a85e";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(kx, sy);
        ctx.stroke();

        ctx.fillStyle = vItem.matched ? "#86c29d" : "#f6d27d";
        ctx.strokeStyle = "#fff0cf";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(kx, sy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#a9c5ae";
        ctx.font = "600 10px Verdana, sans-serif";
        ctx.fillText(`${vItem.maxCadence.toFixed(1)}s`, sx + sw + 10, sy + 3);
      });

      // Pressure Warning HUD Card (bottom-center for 1 vent, top-left below title for 2 vents)
      if (game.eruption && game.eruption.enabled) {
        const er = game.eruption;
        const px = isMultiVent ? 24 : 404;
        const py = isMultiVent ? 62 : 434;
        const pw = 222;
        const ph = isMultiVent ? 74 : 90;

        let border = "#86c29d";
        let bg = "rgba(16, 28, 42, 0.94)";
        let header = `CALM · ${er.remaining.toFixed(1)}s`;
        let sub = isThreeVents
          ? "Crossing 3 open · Safe"
          : isMultiVent
          ? "Lower route open · Safe"
          : "Bridge open · Safe to cross";
        let barColor = "#86c29d";
        let textColor = "#91c6a2";

        if (er.phase === "warning") {
          border = "#f0b85f";
          bg = "rgba(40, 31, 40, 0.96)";
          header = `ERUPTION IN ${er.remaining.toFixed(1)}s`;
          sub = isThreeVents
            ? "Crossing 3 blocks soon"
            : isMultiVent
            ? "Lower route blocks soon"
            : "Wait on Safe Wait Ledge";
          barColor = "#ed9853";
          textColor = "#ffd08a";
        } else if (er.phase === "eruption") {
          border = "#e58c55";
          bg = "rgba(46, 25, 30, 0.96)";
          header = `ERUPTING · ${er.remaining.toFixed(1)}s`;
          sub = isThreeVents
            ? "Crossing 3 unsafe · Wait"
            : isMultiVent
            ? "Lower blocked · Use Bypass"
            : "Bridge unsafe · Stay back";
          barColor = "#e58c55";
          textColor = "#ff9e74";
        } else if (er.phase === "recovery") {
          border = "#9fd8cc";
          bg = "rgba(16, 32, 42, 0.95)";
          header = `RECOVERY · ${er.remaining.toFixed(1)}s`;
          sub = isThreeVents
            ? "Crossing 3 cooling · Safe"
            : isMultiVent
            ? "Lower cooling · Safe now"
            : "Cooling · Safe to cross";
          barColor = "#9fd8cc";
          textColor = "#a8dcd0";
        }

        ctx.fillStyle = bg;
        roundRectPath(ctx, px, py, pw, ph, 9);
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth = 2;
        ctx.stroke();

        // Shape icon (triangle for warning/eruption, circle for calm/recovery)
        if (er.phase === "warning" || er.phase === "eruption") {
          ctx.fillStyle = barColor;
          ctx.beginPath();
          ctx.moveTo(px + 20, py + 13);
          ctx.lineTo(px + 28, py + 27);
          ctx.lineTo(px + 12, py + 27);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#281f28";
          ctx.font = "700 10px Verdana, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("!", px + 20, py + 25);
          ctx.textAlign = "left";
        } else {
          ctx.fillStyle = barColor;
          ctx.beginPath();
          ctx.arc(px + 20, py + 20, 7, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = textColor;
        ctx.font = "700 11.5px Verdana, sans-serif";
        ctx.fillText(header, px + 36, py + 24);

        ctx.fillStyle = "#e7dfc7";
        ctx.font = "500 11px Verdana, sans-serif";
        ctx.fillText(sub, px + 14, py + (isMultiVent ? 44 : 48));

        const barW = pw - 28;
        const frac = er.duration > 0 ? Math.max(0, er.remaining / er.duration) : 0;
        ctx.fillStyle = "#2b3b44";
        roundRectPath(ctx, px + 14, py + (isMultiVent ? 56 : 64), barW, 8, 4);
        ctx.fill();
        if (frac > 0.01) {
          ctx.fillStyle = barColor;
          roundRectPath(
            ctx,
            px + 14,
            py + (isMultiVent ? 56 : 64),
            Math.max(6, barW * frac),
            8,
            4
          );
          ctx.fill();
        }
      }

      // Top-right Dual-Battery Dash HUD when dash is enabled
      if (lvl.features && lvl.features.dashEnabled) {
        const bx = 686;
        const by = 56;
        const bw = 250;
        const bh = 68;
        const totalPct = Math.round(
          ((game.batteries.left + game.batteries.right) / 2) * 100
        );

        ctx.fillStyle = "rgba(16, 28, 42, 0.93)";
        roundRectPath(ctx, bx, by, bw, bh, 8);
        ctx.fill();
        ctx.strokeStyle =
          game.dashState === "ACTIVE"
            ? "#ffd27a"
            : game.isRecharging
            ? "#86c29d"
            : "#687b75";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#d6ddc5";
        ctx.font = "700 10.5px Verdana, sans-serif";
        ctx.fillText("DASH BATTERIES", bx + 12, by + 18);

        let dashBadge = "READY";
        let dashBadgeColor = "#91c6a2";
        if (game.dashState === "ACTIVE") {
          dashBadge = "DASHING";
          dashBadgeColor = "#ffd27a";
        } else if (game.isRecharging) {
          dashBadge = "RECHARGING";
          dashBadgeColor = "#86c29d";
        } else if (game.dashState === "RECHARGING") {
          dashBadge = "LOW ENERGY";
          dashBadgeColor = "#f0b85f";
        }

        ctx.fillStyle = dashBadgeColor;
        ctx.font = "700 10px Verdana, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(dashBadge, bx + bw - 12, by + 18);
        ctx.textAlign = "left";

        // Cell 1 & Cell 2 bars
        const cellW = 86;
        const cellH = 14;
        const c1x = bx + 12;
        const c2x = bx + 106;
        const cy = by + 26;

        [game.batteries.left, game.batteries.right].forEach((val, idx) => {
          const cx = idx === 0 ? c1x : c2x;
          ctx.fillStyle = "#263b44";
          roundRectPath(ctx, cx, cy, cellW, cellH, 4);
          ctx.fill();
          if (val > 0.01) {
            ctx.fillStyle = val >= 0.9 ? "#86c29d" : "#f1c674";
            roundRectPath(ctx, cx, cy, Math.max(4, cellW * val), cellH, 4);
            ctx.fill();
          }
        });

        ctx.fillStyle = "#f1c674";
        ctx.font = "700 13px Verdana, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(`${totalPct}%`, bx + bw - 12, by + 38);
        ctx.textAlign = "left";

        ctx.fillStyle = "#a9c5ae";
        ctx.font = "600 10px Verdana, sans-serif";
        ctx.fillText("CELL 1", c1x, by + 56);
        ctx.fillText("CELL 2", c2x, by + 56);
        ctx.fillStyle = "#ffd27a";
        ctx.textAlign = "right";
        ctx.fillText("Shift", bx + bw - 12, by + 56);
        ctx.textAlign = "left";
      }

      // Bottom-right Controls Card
      const ctrlX = isThreeVents ? 658 : isMultiVent ? 626 : 638;
      const ctrlY = 446;
      const ctrlW = isThreeVents ? 282 : isMultiVent ? 310 : 298;
      const ctrlH = 78;
      ctx.fillStyle = "rgba(16, 28, 42, 0.9)";
      roundRectPath(ctx, ctrlX, ctrlY, ctrlW, ctrlH, 9);
      ctx.fill();
      ctx.strokeStyle = "#687b75";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#d6ddc5";
      ctx.font = "700 11px Verdana, sans-serif";
      ctx.fillText("CONTROLS", ctrlX + 14, ctrlY + 20);

      ctx.fillStyle = "#fff0cf";
      ctx.font = isThreeVents
        ? "500 10.2px Verdana, sans-serif"
        : "500 11px Verdana, sans-serif";
      if (lvl.features && lvl.features.dashEnabled) {
        ctx.fillText(
          "Move: A/D or ←/→  Jump: Space  Dash: Shift",
          ctrlX + (isThreeVents ? 10 : 12),
          ctrlY + 42
        );
        ctx.fillText(
          "Tune Vent: Drag or ↑ / ↓   Restart: R",
          ctrlX + (isThreeVents ? 10 : 12),
          ctrlY + 62
        );
      } else {
        ctx.fillText("Move: A / D or ← / →    Jump: Space", ctrlX + 14, ctrlY + 42);
        ctx.fillText("Tune Vent: Drag or ↑ / ↓  Restart: R", ctrlX + 14, ctrlY + 62);
      }
    }

    _drawHudButton(ctx, game, id, x, y, w, h, label, bg, border) {
      const hovered = this._registerButton(game, id, x, y, w, h);
      ctx.fillStyle = hovered ? "#2a4557" : bg;
      roundRectPath(ctx, x, y, w, h, 7);
      ctx.fill();
      ctx.strokeStyle = hovered ? "#ffd27a" : border;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "#fff1d1";
      ctx.font = "600 12px Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x + w / 2, y + h / 2 + 4);
      ctx.textAlign = "left";
    }

    _drawPrimaryButton(ctx, game, id, x, y, w, h, label, accent = "#86c29d") {
      const hovered = this._registerButton(game, id, x, y, w, h);
      ctx.fillStyle = hovered ? "#ffd27a" : accent;
      roundRectPath(ctx, x, y, w, h, 10);
      ctx.fill();
      ctx.strokeStyle = "#fff1d1";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#101e31";
      ctx.font = "700 14px Verdana, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, x + w / 2, y + h / 2 + 5);
      ctx.textAlign = "left";
    }

    _drawOverlayBackdrop(ctx) {
      ctx.fillStyle = "rgba(9, 17, 27, 0.72)";
      ctx.fillRect(0, 0, this.width, this.height);
    }

    _drawTitleOverlay(ctx, game) {
      this._drawOverlayBackdrop(ctx);

      const lvl = game.level;
      const perRow =
        GM.LEVELS.length > 6 ? 4 : GM.LEVELS.length > 4 ? 3 : GM.LEVELS.length;
      const rows = GM.LEVELS.length > 1 ? Math.ceil(GM.LEVELS.length / perRow) : 0;
      const boxW =
        GM.LEVELS.length > 6
          ? 680
          : GM.LEVELS.length > 4
          ? 640
          : GM.LEVELS.length > 3
          ? 660
          : GM.LEVELS.length > 2
          ? 600
          : 560;
      const boxH =
        rows >= 3 ? 420 : rows === 2 ? 382 : rows === 1 ? 344 : 310;
      const bx = (this.width - boxW) / 2;
      const by = (this.height - boxH) / 2;

      ctx.fillStyle = "rgba(16, 28, 42, 0.96)";
      roundRectPath(ctx, bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = "#b9a67e";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#f1c674";
      ctx.font = "700 12px Verdana, sans-serif";
      ctx.fillText(
        `LEVEL ${lvl.id} · ${lvl.title.toUpperCase()}`,
        this.width / 2,
        by + 36
      );

      ctx.fillStyle = "#fff1d1";
      ctx.font = "700 28px Verdana, sans-serif";
      ctx.fillText("GEYSER METRONOME", this.width / 2, by + 72);

      // Level selector pills when multiple levels exist (wraps cleanly into rows)
      let contentOffsetY = 0;
      if (GM.LEVELS.length > 1) {
        contentOffsetY = 38 + (rows - 1) * 36;
        const gap = 10;
        const rowGap = 8;
        const maxRowW = boxW - 44;
        const pillW = Math.min(
          216,
          Math.floor((maxRowW - gap * (perRow - 1)) / perRow)
        );
        const pillYStart = by + 90;

        for (let r = 0; r < rows; r++) {
          const slice = GM.LEVELS.slice(r * perRow, (r + 1) * perRow);
          const totalW = slice.length * pillW + (slice.length - 1) * gap;
          const startX = (this.width - totalW) / 2;
          const pillY = pillYStart + r * (28 + rowGap);

          slice.forEach((item, colIdx) => {
            const idx = r * perRow + colIdx;
            const px = startX + colIdx * (pillW + gap);
            const selected = idx === game.levelIndex;
            const hovered = this._registerButton(
              game,
              `select-level-${idx}`,
              px,
              pillY,
              pillW,
              28
            );
            ctx.fillStyle = selected
              ? "#2a4958"
              : hovered
              ? "#203645"
              : "#132230";
            roundRectPath(ctx, px, pillY, pillW, 28, 8);
            ctx.fill();
            ctx.strokeStyle = selected
              ? "#86c29d"
              : hovered
              ? "#ffd27a"
              : "#4c6266";
            ctx.lineWidth = selected ? 2 : 1.4;
            ctx.stroke();

            ctx.fillStyle = selected ? "#fff1d1" : "#b7c9bd";
            ctx.font = selected
              ? "700 10.5px Verdana, sans-serif"
              : "600 10.5px Verdana, sans-serif";
            ctx.fillText(
              `${item.code} · ${item.title}`,
              px + pillW / 2,
              pillY + 18
            );
          });
        }
      }

      ctx.fillStyle = "#c8d7cc";
      ctx.font = "400 13px Verdana, sans-serif";
      const summary =
        lvl.summary ||
        "Match the steam vent's rhythm, wait for a safe crossing window, and reach the exit.";
      // Split cleanly at ~64 chars on word boundary for crisp 2-line layout
      const words = summary.split(" ");
      let line1 = "";
      let line2 = "";
      for (const word of words) {
        if ((line1 + " " + word).trim().length <= 64 && line2 === "") {
          line1 = (line1 + " " + word).trim();
        } else {
          line2 = (line2 + " " + word).trim();
        }
      }
      ctx.fillText(line1, this.width / 2, by + 108 + contentOffsetY);
      if (line2) {
        ctx.fillText(line2, this.width / 2, by + 128 + contentOffsetY);
      }

      // Mini control chips
      const lines =
        lvl.features && lvl.features.dashEnabled
          ? [
              "Move: A / D or ← / →   ·   Jump: Space   ·   Dash: Shift",
              "Tune Vent 01: Drag weight (or ↑ / ↓)   ·   Restart: R",
              "Batteries recharge fastest on the safe Recharge Ledge",
            ]
          : [
              "Move: A / D or ← / →     ·     Jump: Space",
              "Tune Vent 01: Drag the brass pendulum weight with your mouse",
              "Instant Restart: R",
            ];
      ctx.fillStyle = "#e7dfc7";
      ctx.font = "600 12px Verdana, sans-serif";
      lines.forEach((line, i) => {
        ctx.fillText(line, this.width / 2, by + 168 + contentOffsetY + i * 22);
      });
      ctx.textAlign = "left";

      this._drawPrimaryButton(
        ctx,
        game,
        "start",
        this.width / 2 - 115,
        by + boxH - 64,
        230,
        42,
        `Start Level ${lvl.id} (Space)`
      );
    }

    _drawLostOverlay(ctx, game) {
      this._drawOverlayBackdrop(ctx);

      const boxW = 490;
      const boxH = 228;
      const bx = (this.width - boxW) / 2;
      const by = (this.height - boxH) / 2;

      ctx.fillStyle = "rgba(22, 27, 38, 0.96)";
      roundRectPath(ctx, bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = "#e58c55";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd08a";
      ctx.font = "700 24px Verdana, sans-serif";
      ctx.fillText(game.lostTitle || "Fell Into the Basin", this.width / 2, by + 54);

      ctx.fillStyle = "#e7dfc7";
      ctx.font = "400 13px Verdana, sans-serif";
      ctx.fillText(game.lostTip, this.width / 2, by + 98);

      ctx.fillStyle = "#a9c5ae";
      ctx.font = "500 12px Verdana, sans-serif";
      ctx.fillText("Press R or click below for an instant retry.", this.width / 2, by + 126);
      ctx.textAlign = "left";

      this._drawPrimaryButton(
        ctx,
        game,
        "restart",
        this.width / 2 - 105,
        by + 156,
        210,
        42,
        "Restart Level (R)",
        "#f1c674"
      );
    }

    _drawWonOverlay(ctx, game) {
      this._drawOverlayBackdrop(ctx);

      const lvl = game.level;
      const isFinal = Boolean(lvl.isFinal);
      const hasNext = game.levelIndex + 1 < GM.LEVELS.length;
      const boxW = isFinal ? 580 : 520;
      const boxH = isFinal ? 276 : 254;
      const bx = (this.width - boxW) / 2;
      const by = (this.height - boxH) / 2;
      const vent = game.vents[0];

      ctx.fillStyle = "rgba(16, 28, 42, 0.97)";
      roundRectPath(ctx, bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = isFinal ? "#ffd27a" : "#86c29d";
      ctx.lineWidth = isFinal ? 3 : 2.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = isFinal ? "#ffd27a" : "#91c6a2";
      ctx.font = "700 12px Verdana, sans-serif";
      ctx.fillText(
        isFinal
          ? `ALL ${GM.LEVELS.length} LEVELS COMPLETE · VICTORY`
          : `LEVEL ${lvl.id} COMPLETE`,
        this.width / 2,
        by + 42
      );

      ctx.fillStyle = "#fff1d1";
      ctx.font = "700 26px Verdana, sans-serif";
      ctx.fillText(
        isFinal ? "Geyser Metronome Complete!" : `${lvl.title} Cleared!`,
        this.width / 2,
        by + 78
      );

      ctx.fillStyle = "#d6ddc5";
      ctx.font = "400 13px Verdana, sans-serif";
      const tunedStatus =
        game.vents.length > 1
          ? `${game.vents.filter((v) => v.matched).length}/${game.vents.length} matched (${game.vents.map((v) => `${v.targetCadence.toFixed(1)}s`).join(" & ")})`
          : vent && vent.targets && vent.targets.length > 1
          ? vent.matched
            ? `Matched (${vent.targets.map((t) => `${t.toFixed(1)}s`).join(" & ")})`
            : `Targets ${vent.targets.map((t) => `${t.toFixed(1)}s`).join(" & ")}`
          : vent && vent.matched
          ? `Matched (${vent.targetCadence.toFixed(1)}s steady rhythm)`
          : "Crossed untuned";
      const ventSummaryLabel =
        game.vents.length > 1 ? "Vents" : vent ? vent.label : "Vent";
      ctx.fillText(
        `Time: ${game.levelTime.toFixed(1)}s   ·   ${ventSummaryLabel}: ${tunedStatus}`,
        this.width / 2,
        by + 120
      );
      ctx.fillText(
        lvl.completeSummary ||
          "You matched the rhythm and crossed safely to the exit.",
        this.width / 2,
        by + 146
      );
      if (isFinal) {
        ctx.fillStyle = "#a9c5ae";
        ctx.font = "600 12px Verdana, sans-serif";
        ctx.fillText(
          "Thank you for playing all 10 geothermal basins!",
          this.width / 2,
          by + 174
        );
      }
      ctx.textAlign = "left";

      if (isFinal) {
        this._drawPrimaryButton(
          ctx,
          game,
          "replay-all",
          this.width / 2 - 245,
          by + 204,
          178,
          42,
          "Play from Level 1",
          "#ffd27a"
        );
        this._drawHudButton(
          ctx,
          game,
          "replay",
          this.width / 2 - 53,
          by + 204,
          154,
          42,
          "Replay L10 (R)",
          "#1b2d3c",
          "#86c29d"
        );
        this._drawHudButton(
          ctx,
          game,
          "title",
          this.width / 2 + 115,
          by + 204,
          130,
          42,
          "Level Select",
          "#1b2d3c",
          "#b7a27a"
        );
        return;
      }

      const continueLabel = hasNext
        ? `Next: Level ${GM.LEVELS[game.levelIndex + 1].id} →`
        : "Continue →";

      this._drawPrimaryButton(
        ctx,
        game,
        "continue",
        this.width / 2 - 165,
        by + 182,
        175,
        42,
        continueLabel,
        "#86c29d"
      );

      this._drawHudButton(
        ctx,
        game,
        "replay",
        this.width / 2 + 25,
        by + 182,
        140,
        42,
        "Replay (R)",
        "#1b2d3c",
        "#b7a27a"
      );
    }

    _drawRoadmapOverlay(ctx, game) {
      this._drawOverlayBackdrop(ctx);

      const lvl = game.level;
      const nextNum = GM.LEVELS.length + 1;
      const boxW = 540;
      const boxH = 250;
      const bx = (this.width - boxW) / 2;
      const by = (this.height - boxH) / 2;

      ctx.fillStyle = "rgba(16, 28, 42, 0.96)";
      roundRectPath(ctx, bx, by, boxW, boxH, 14);
      ctx.fill();
      ctx.strokeStyle = "#ffd27a";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#ffd27a";
      ctx.font = "700 12px Verdana, sans-serif";
      ctx.fillText(`${lvl.title.toUpperCase()} MASTERED`, this.width / 2, by + 42);

      ctx.fillStyle = "#fff1d1";
      ctx.font = "700 24px Verdana, sans-serif";
      ctx.fillText("Ready for Future Levels", this.width / 2, by + 78);

      ctx.fillStyle = "#d6ddc5";
      ctx.font = "400 13px Verdana, sans-serif";
      const clearedText =
        GM.LEVELS.length === 1
          ? "Level 1 is complete!"
          : `Levels 1–${GM.LEVELS.length} are complete!`;
      ctx.fillText(
        `${clearedText} Additional levels (${nextNum}–10) can be added directly`,
        this.width / 2,
        by + 118
      );
      ctx.fillText(
        "into src/levels.js without changing the core game loop or physics.",
        this.width / 2,
        by + 140
      );
      ctx.textAlign = "left";

      this._drawPrimaryButton(
        ctx,
        game,
        "replay",
        this.width / 2 - 170,
        by + 178,
        170,
        42,
        `Replay Level ${lvl.id}`,
        "#86c29d"
      );

      this._drawHudButton(
        ctx,
        game,
        "title",
        this.width / 2 + 15,
        by + 178,
        155,
        42,
        "Level Select",
        "#1b2d3c",
        "#b7a27a"
      );
    }
  }

  GM.Renderer = Renderer;
})(window);
