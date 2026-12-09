(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  const PREVENT_SCROLL_CODES = new Set([
    "Space",
    "ArrowUp",
    "ArrowDown",
    "ArrowLeft",
    "ArrowRight",
  ]);

  class InputManager {
    constructor(canvas, logicalWidth, logicalHeight) {
      this.canvas = canvas;
      this.logicalWidth = logicalWidth;
      this.logicalHeight = logicalHeight;

      this.held = new Set();
      this.justPressed = new Set();

      this.pointer = {
        x: 0,
        y: 0,
        isDown: false,
        justPressed: false,
        justReleased: false,
        activeId: null,
      };

      this._bindEvents();
    }

    _toCanvasCoords(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        return { x: 0, y: 0 };
      }
      return {
        x: ((clientX - rect.left) / rect.width) * this.logicalWidth,
        y: ((clientY - rect.top) / rect.height) * this.logicalHeight,
      };
    }

    _bindEvents() {
      global.addEventListener("keydown", (e) => {
        if (PREVENT_SCROLL_CODES.has(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) {
          this.justPressed.add(e.code);
        }
        this.held.add(e.code);
      });

      global.addEventListener("keyup", (e) => {
        if (PREVENT_SCROLL_CODES.has(e.code)) {
          e.preventDefault();
        }
        this.held.delete(e.code);
      });

      global.addEventListener("blur", () => {
        this.held.clear();
        this.justPressed.clear();
        this.pointer.isDown = false;
        this.pointer.activeId = null;
      });

      this.canvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        const pos = this._toCanvasCoords(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        this.pointer.isDown = true;
        this.pointer.justPressed = true;
        this.pointer.activeId = e.pointerId;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch (_) {
          // Ignore if capture is unsupported
        }
      });

      this.canvas.addEventListener("pointermove", (e) => {
        const pos = this._toCanvasCoords(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
      });

      const handlePointerEnd = (e) => {
        const pos = this._toCanvasCoords(e.clientX, e.clientY);
        this.pointer.x = pos.x;
        this.pointer.y = pos.y;
        if (this.pointer.isDown) {
          this.pointer.isDown = false;
          this.pointer.justReleased = true;
        }
        if (this.pointer.activeId === e.pointerId) {
          this.pointer.activeId = null;
          try {
            if (this.canvas.hasPointerCapture(e.pointerId)) {
              this.canvas.releasePointerCapture(e.pointerId);
            }
          } catch (_) {
            // Ignore
          }
        }
      };

      this.canvas.addEventListener("pointerup", handlePointerEnd);
      this.canvas.addEventListener("pointercancel", handlePointerEnd);
    }

    isHeld(code) {
      return this.held.has(code);
    }

    wasPressed(code) {
      return this.justPressed.has(code);
    }

    getMoveAxis() {
      const left = this.isHeld("KeyA") || this.isHeld("ArrowLeft");
      const right = this.isHeld("KeyD") || this.isHeld("ArrowRight");
      return (right ? 1 : 0) - (left ? 1 : 0);
    }

    endFrame() {
      this.justPressed.clear();
      this.pointer.justPressed = false;
      this.pointer.justReleased = false;
    }
  }

  GM.InputManager = InputManager;
})(window);
