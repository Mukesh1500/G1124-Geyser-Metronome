(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  const PHYSICS = {
    gravity: 1450,
    maxFallSpeed: 760,
    moveSpeed: 236,
    groundAccel: 2200,
    groundFriction: 2000,
    airAccel: 1550,
    airFriction: 650,
    jumpVelocity: -560,
    coyoteDuration: 0.1,
    jumpBufferDuration: 0.12,
    dashSpeed: 580,
    dashDuration: 0.18,
    dashCooldown: 0.22,
    dashCost: 0.9,
  };

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function drainBatteries(batteries, amount) {
    let remaining = amount;
    if (batteries.right > 0) {
      const takeRight = Math.min(batteries.right, remaining);
      batteries.right -= takeRight;
      remaining -= takeRight;
    }
    if (remaining > 0 && batteries.left > 0) {
      const takeLeft = Math.min(batteries.left, remaining);
      batteries.left -= takeLeft;
      remaining -= takeLeft;
    }
  }

  function stepPlayer(player, dt, input, level, platforms, sound, batteries) {
    const wasGrounded = player.grounded;
    const dashEnabled = Boolean(
      level.features && level.features.dashEnabled && batteries
    );

    // Carry grounded player with moving platform before applying player input
    if (player.grounded && player.standingPlatform) {
      const plat = player.standingPlatform;
      player.x += plat.x - plat.prevX;
      player.y += plat.y - plat.prevY;
    }

    const axis = input.getMoveAxis();
    player.dashCooldown = Math.max(0, (player.dashCooldown || 0) - dt);

    // Trigger dash on Shift if enabled and enough battery energy is available
    const shiftPressed =
      input.wasPressed("ShiftLeft") || input.wasPressed("ShiftRight");
    if (
      dashEnabled &&
      shiftPressed &&
      (player.dashTimer || 0) <= 0 &&
      player.dashCooldown <= 0
    ) {
      const totalEnergy = batteries.left + batteries.right;
      if (totalEnergy >= PHYSICS.dashCost) {
        const dir = axis !== 0 ? axis : player.facing || 1;
        player.facing = dir;
        player.dashDir = dir;
        player.dashTimer = PHYSICS.dashDuration;
        player.dashCooldown = PHYSICS.dashCooldown;
        player.dashDrainRemaining = PHYSICS.dashCost;
        player.vx = dir * PHYSICS.dashSpeed;
        player.vy = 0;
        player.grounded = false;
        player.standingPlatform = null;
        player.onLedge = null;
        player.coyoteTimer = 0;
        if (sound && typeof sound.playDash === "function") {
          sound.playDash();
        }
      }
    }

    let justDashed = false;
    if ((player.dashTimer || 0) > 0) {
      justDashed = true;
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      if (batteries && player.dashDrainRemaining > 0) {
        const drainStep = Math.min(
          player.dashDrainRemaining,
          (PHYSICS.dashCost / PHYSICS.dashDuration) * dt
        );
        drainBatteries(batteries, drainStep);
        player.dashDrainRemaining -= drainStep;
      }
      player.vx = player.dashDir * PHYSICS.dashSpeed;
      player.vy = 0;
      if (player.dashTimer === 0) {
        player.vx = player.dashDir * PHYSICS.moveSpeed;
      }
    } else {
      // Horizontal velocity
      if (axis !== 0) {
        player.facing = axis;
        const accel = player.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
        const targetVx = axis * PHYSICS.moveSpeed;
        if (player.vx < targetVx) {
          player.vx = Math.min(targetVx, player.vx + accel * dt);
        } else if (player.vx > targetVx) {
          player.vx = Math.max(targetVx, player.vx - accel * dt);
        }
      } else {
        const decel = player.grounded ? PHYSICS.groundFriction : PHYSICS.airFriction;
        if (player.vx > 0) {
          player.vx = Math.max(0, player.vx - decel * dt);
        } else if (player.vx < 0) {
          player.vx = Math.min(0, player.vx + decel * dt);
        }
      }

      // Coyote time & jump buffer
      if (player.grounded) {
        player.coyoteTimer = PHYSICS.coyoteDuration;
      } else {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      }

      if (input.wasPressed("Space")) {
        player.jumpBufferTimer = PHYSICS.jumpBufferDuration;
      } else {
        player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
      }

      if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
        player.vy = PHYSICS.jumpVelocity;
        player.grounded = false;
        player.standingPlatform = null;
        player.onLedge = null;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
        player.jumpStretch = 1;
        if (sound) sound.playJump();
      }

      // Gravity
      player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);
    }

    const prevX = player.x;
    const prevY = player.y;
    const prevBottom = prevY + player.h;

    // Move horizontally and resolve static ledges
    player.x += player.vx * dt;
    player.x = Math.max(8, Math.min(level.world.width - player.w - 8, player.x));

    for (const ledge of level.ledges) {
      if (ledge.oneWay) continue;
      if (rectsOverlap(player, ledge)) {
        if (prevX + player.w <= ledge.x + 2) {
          player.x = ledge.x - player.w;
          player.vx = 0;
          if (player.dashTimer > 0) player.dashTimer = 0;
        } else if (prevX >= ledge.x + ledge.w - 2) {
          player.x = ledge.x + ledge.w;
          player.vx = 0;
          if (player.dashTimer > 0) player.dashTimer = 0;
        }
      }
    }

    // Move vertically and resolve static ledges + moving platforms
    player.y += player.vy * dt;
    player.grounded = false;
    player.standingPlatform = null;
    player.onLedge = null;

    for (const ledge of level.ledges) {
      if (rectsOverlap(player, ledge)) {
        if (player.vy >= 0 && prevBottom <= ledge.y + 10) {
          player.y = ledge.y - player.h;
          player.vy = 0;
          player.grounded = true;
          player.onLedge = ledge;
        } else if (!ledge.oneWay && player.vy < 0 && prevY >= ledge.y + ledge.h - 10) {
          player.y = ledge.y + ledge.h;
          player.vy = 0;
        }
      }
    }

    // Moving platforms (top-surface landing so jumping from below never snags)
    if (player.vy >= 0) {
      for (const plat of platforms) {
        const horizOverlap =
          player.x + player.w > plat.x + 2 && player.x < plat.x + plat.w - 2;
        if (!horizOverlap) continue;

        const currBottom = player.y + player.h;
        const platPrevTop = plat.prevY;
        const platCurrTop = plat.y;

        if (prevBottom <= platPrevTop + 10 && currBottom >= platCurrTop) {
          player.y = platCurrTop - player.h;
          player.vy = 0;
          player.grounded = true;
          player.standingPlatform = plat;
          break;
        }
      }
    }

    // Landing feedback
    if (!wasGrounded && player.grounded) {
      player.landSquash = 1;
      if (sound) sound.playLand();
    }

    // Visual animation timers
    player.jumpStretch = Math.max(0, player.jumpStretch - dt * 5);
    player.landSquash = Math.max(0, player.landSquash - dt * 6);
    if (player.grounded && Math.abs(player.vx) > 15) {
      player.walkPhase += dt * (Math.abs(player.vx) * 0.055);
    } else {
      player.walkPhase = 0;
    }

    // Check win / lose bounds
    const exitBox = {
      x: level.exit.x + 8,
      y: level.exit.y - level.exit.h + 10,
      w: level.exit.w - 16,
      h: level.exit.h - 10,
    };
    const reachedExit = rectsOverlap(player, exitBox);
    const fellInBasin = player.y + player.h * 0.4 > level.world.fallY;

    return { reachedExit, fellInBasin, dashing: justDashed };
  }

  GM.Physics = {
    PHYSICS,
    rectsOverlap,
    stepPlayer,
  };
})(window);
