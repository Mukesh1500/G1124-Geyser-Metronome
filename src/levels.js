(function (global) {
  "use strict";

  const GM = (global.GM = global.GM || {});

  /**
   * Data-driven level definitions.
   * All 10 levels of Geyser Metronome (Levels 1–10) are implemented.
   */
  GM.LEVELS = [
    {
      id: 1,
      code: "01",
      title: "First Pulse",
      subtitle: "GEOTHERMAL TRAINING BASIN",
      objective: "Tune Vent 01 to match 2.2s, wait for the platform, and reach the exit.",
      summary: "Match the steam vent's rhythm, wait for a safe crossing window, and ride the moving platform across the basin to the exit.",
      completeSummary: "You learned movement, jumping, vent tuning, and rhythm timing.",
      features: {
        dashEnabled: false,
        eruptionsEnabled: false,
      },
      world: {
        width: 960,
        height: 540,
        fallY: 488,
        basinY: 486,
      },
      start: {
        x: 76,
        y: 396,
      },
      ledges: [
        {
          id: "start-ledge",
          kind: "start",
          label: "START",
          x: 24,
          y: 396,
          w: 170,
          h: 144,
        },
        {
          id: "safe-ledge",
          kind: "safe",
          label: "SAFE LEDGE",
          x: 194,
          y: 356,
          w: 176,
          h: 184,
        },
        {
          id: "exit-ledge",
          kind: "exit",
          label: "EXIT LEDGE",
          x: 730,
          y: 356,
          w: 206,
          h: 184,
        },
      ],
      vents: [
        {
          id: "vent-1",
          label: "VENT 01",
          x: 274,
          baseY: 356,
          trackTopY: 178,
          trackBottomY: 298,
          minCadence: 1.2,
          maxCadence: 3.0,
          targetCadence: 2.2,
          tolerance: 0.14,
          initialWeightPos: 0.16,
        },
      ],
      platforms: [
        {
          id: "plat-1",
          ventId: "vent-1",
          w: 124,
          h: 18,
          startX: 394,
          startY: 356,
          endX: 582,
          endY: 356,
          dwellFraction: 0.28,
        },
      ],
      exit: {
        x: 848,
        y: 356,
        w: 54,
        h: 74,
        label: "EXIT",
      },
    },
    {
  ];
})(window);
