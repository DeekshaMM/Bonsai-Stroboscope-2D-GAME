(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = {
    level: document.getElementById("hud-level"),
    score: document.getElementById("hud-score"),
    gear: document.getElementById("hud-gear"),
    gearCard: document.getElementById("hud-gear-card"),
    emp: document.getElementById("hud-emp"),
    empCard: document.getElementById("hud-emp-card"),
    combo: document.getElementById("hud-combo"),
    lives: document.getElementById("hud-lives"),
  };

  const overlay = {
    root: document.getElementById("overlay"),
    kicker: document.getElementById("overlay-kicker"),
    title: document.getElementById("overlay-title"),
    text: document.getElementById("overlay-text"),
    btnStart: document.getElementById("btn-start"),
    btnReset: document.getElementById("btn-reset"),
    btnPause: document.getElementById("btn-pause"),
    btnRestart: document.getElementById("btn-restart"),
  };

  // Core game state
  const gameState = {
    mode: "title", // "title" | "playing" | "paused" | "gameover"
    width: 960,
    height: 540,
    dpr: 1,
    time: 0,
    lastTimestamp: 0,
    rafId: null,

    level: 1,
    unlockedLevel: 1,
    score: 0,
    bestScore: 0,
    combo: 0,
    lives: 3,
    gearStatus: "Ready",
    gearStateKey: "ready",

    strobe: {
      phase: 0,          // 0..1 sweeping toward resonance ring
      frequencyHz: 0.9,  // cycles per second
      targetPhase: 0.78, // golden ring alignment point
      windowPerfect: 0.055,
      windowGood: 0.115,
      flashAlpha: 0,
      lastJudgment: "",
      judgmentTimer: 0,
      judgmentColor: "#c99a3e",
    },

    bonsai: {
      swayAngle: 0,
      potGlow: 0,
    },

    player: {
      x: 270,
      y: 412,
      vx: 0,
      vy: 0,
      speed: 220,
      facing: 1,
      walkPhase: 0,
      isMoving: false,
      targetX: null,
      targetY: null,
      ridingPlatformId: null,
      bounds: { minX: 168, maxX: 792, minY: 368, maxY: 458 },
    },

    nodes: [
      { id: "n1", label: "West Terrace", x: 185, y: 342 },
      { id: "n2", label: "West Bridge", x: 265, y: 392 },
      { id: "n3", label: "Center Pad", x: 480, y: 446 },
      { id: "n4", label: "East Bridge", x: 695, y: 392 },
      { id: "n5", label: "East Terrace", x: 775, y: 342 },
    ],

    // Walkable terrace platforms & narrow connecting paths (collision boundaries)
    walkableZones: [
      { name: "west-terrace", x: 72, y: 312, w: 220, h: 66 },
      { name: "west-bridge", x: 235, y: 356, w: 72, h: 60 },
      { name: "main-terrace", x: 162, y: 368, w: 636, h: 92 },
      { name: "east-bridge", x: 653, y: 356, w: 72, h: 60 },
      { name: "east-terrace", x: 668, y: 312, w: 220, h: 66 },
    ],

    // Overgrowing branch knot obstacles that block direct paths across the terrace
    branchKnots: [
      { id: "k1", x: 406, y: 408, r: 21, bumpTimer: 0, minLevel: 1 },
      { id: "k2", x: 554, y: 408, r: 21, bumpTimer: 0, minLevel: 1 },
      { id: "k3", x: 300, y: 438, r: 17, bumpTimer: 0, minLevel: 1 },
      // Level 2+ split-lane branch knot obstacles
      { id: "k4", x: 480, y: 420, r: 16, bumpTimer: 0, minLevel: 2 },
      { id: "k5", x: 650, y: 438, r: 17, bumpTimer: 0, minLevel: 2 },
      { id: "k6", x: 330, y: 440, r: 13, bumpTimer: 0, minLevel: 2 },
      { id: "k7", x: 635, y: 440, r: 13, bumpTimer: 0, minLevel: 2 },
      { id: "k8", x: 253, y: 328, r: 14, bumpTimer: 0, minLevel: 1 },
      { id: "k9", x: 707, y: 328, r: 14, bumpTimer: 0, minLevel: 1 },
    ],
    knotBumpCooldown: 0,

    movingPlatforms: [
      { id: "moonstep", label: "Moonstep", x: 408, previousX: 408, y: 378, w: 44, h: 72, minX: 408, maxX: 438, crossingExitX: 450, speed: 38, direction: 1, dwellTimer: 1, dockDuration: 1 },
      { id: "stardrift", label: "Stardrift", x: 498, previousX: 498, y: 378, w: 44, h: 72, minX: 498, maxX: 528, crossingExitX: 540, speed: 31, direction: 1, dwellTimer: 0.6, dockDuration: 0.8 },
    ],
    movingGaps: [
      { minX: 420, maxX: 450, minY: 378, maxY: 450 },
      { minX: 510, maxX: 540, minY: 378, maxY: 450 },
    ],
    swingingVines: [
      { id: "vine1", x: 340, y: 292, length: 108, amplitude: 0.48, speed: 1.05, phase: 0, radius: 8, minLevel: 2 },
      { id: "vine2", x: 640, y: 290, length: 102, amplitude: 0.52, speed: 0.82, phase: 2.2, radius: 8, minLevel: 2 },
    ],
    level2Mission: {
      started: false,
      completed: false,
      requiredGearIds: ["g1", "g2", "g3"],
      frozenGearIds: [],
      requiredSwitchIds: ["s1", "s3"],
      activatedSwitchIds: [],
      crossedPlatformIds: [],
      avoidedVineIds: [],
      exit: { x: 775, y: 342, radius: 28 },
      exitHintCooldown: 0,
    },

    shutterDiscs: [
      { id: "d1", label: "West Shutter", x: 205, y: 356, radius: 24, angle: 0, speedLevel: 1, speeds: [0.8, 1.8, 3.0], cooldown: 0, cooldownMax: 1.6, flashAnim: 0 },
      { id: "d2", label: "East Shutter", x: 755, y: 358, radius: 24, angle: 0.9, speedLevel: 0, speeds: [0.8, 1.8, 3.0], cooldown: 0, cooldownMax: 1.6, flashAnim: 0 },
      { id: "d3", label: "Center Shutter", x: 480, y: 416, radius: 22, angle: 0.4, speedLevel: 1, speeds: [0.9, 1.9, 3.0], cooldown: 0, cooldownMax: 2.0, flashAnim: 0 },
    ],

    // Independent gear speeds and boarding angles form a route-wide Level 2 gear network.
    gears: [
      { id: "g1", label: "West Gear", x: 271, y: 382, outerR: 38, innerR: 22, teeth: 4, angle: 0, safeAngle: Math.PI / 2, baseSpeed: 1.55, linkedDiscId: "d1", freezeTimer: 0, interactCooldown: 0, minLevel: 1 },
      { id: "g2", label: "East Gear", x: 689, y: 382, outerR: 38, innerR: 22, teeth: 4, angle: 0.78, safeAngle: -Math.PI / 2, baseSpeed: -2.4, linkedDiscId: "d2", freezeTimer: 0, interactCooldown: 0, minLevel: 2 },
      { id: "g3", label: "Heartwood Gear", x: 480, y: 414, outerR: 30, innerR: 17, teeth: 5, angle: 0.35, safeAngle: 0, baseSpeed: 2.9, linkedDiscId: "d3", freezeTimer: 0, interactCooldown: 0, minLevel: 2 },
      { id: "g4", label: "Moss Gear", x: 360, y: 442, outerR: 21, innerR: 12, teeth: 3, angle: 1.2, safeAngle: Math.PI, baseSpeed: -1.35, freezeTimer: 0, interactCooldown: 0, minLevel: 2 },
      { id: "g5", label: "Moon Gear", x: 600, y: 442, outerR: 24, innerR: 14, teeth: 6, angle: 2.1, safeAngle: Math.PI / 3, baseSpeed: 2.15, freezeTimer: 0, interactCooldown: 0, minLevel: 2 },
    ],

    strobeBeams: [],

    switches: [
      { id: "s1", label: "West Switch", x: 352, y: 398, on: false, discIds: ["d1"], lockTimer: 0 },
      { id: "s2", label: "Array Switch", x: 480, y: 452, on: false, discIds: ["d1", "d3", "d2"], lockTimer: 0 },
      { id: "s3", label: "East Switch", x: 612, y: 396, on: true, discIds: ["d2"], lockTimer: 0 },
    ],

    emp: {
      timer: 7.5,
      interval: 9.0,
      lockDuration: 4.0,
      lastUsedSwitchId: null,
      wave: null,
    },

    hoverPos: { x: -100, y: -100 },
    interactHint: "",
    interactHintTimer: 0,

    // Gradual step-by-step guided instructions
    guide: {
      step: 0, // 0: move, 1: disc, 2: freeze gear, 3: done
      doneTimer: 5.5,
      movedDist: 0,
    },

    // Level 1 objective: freeze main gear at safe gap, then reach the exit point
    levelGoal: {
      x: 185,
      y: 342,
      radius: 26,
      gearFrozenOnce: false,
      completed: false,
    },

    keys: {
      left: false,
      right: false,
      up: false,
      down: false,
    },

    petals: [],
    ripples: [],
  };

  function createPetals(count) {
    const list = [];
    for (let i = 0; i < count; i += 1) {
      list.push({
        x: Math.random() * gameState.width,
        y: Math.random() * gameState.height,
        size: 3 + Math.random() * 4.5,
        speedX: -14 - Math.random() * 18,
        speedY: 10 + Math.random() * 16,
        driftPhase: Math.random() * Math.PI * 2,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.6,
        alpha: 0.45 + Math.random() * 0.4,
      });
    }
    return list;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    gameState.dpr = dpr;
    gameState.width = 960;
    gameState.height = 540;

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(
      (rect.width * dpr) / gameState.width,
      0,
      0,
      (rect.height * dpr) / gameState.height,
      0,
      0
    );
  }

  function resetState(nextMode = "playing") {
    gameState.mode = nextMode;
    gameState.level = 1;
    gameState.score = 0;
    gameState.combo = 0;
    gameState.lives = 3;
    gameState.gearStatus = nextMode === "playing" ? "Sweeping" : "Ready";
    gameState.gearStateKey = nextMode === "playing" ? "sweeping" : "ready";

    gameState.strobe.phase = 0;
    gameState.strobe.frequencyHz = 0.9;
    gameState.strobe.flashAlpha = 0;
    gameState.strobe.lastJudgment = "";
    gameState.strobe.judgmentTimer = 0;

    gameState.bonsai.potGlow = 0;
    gameState.player.x = 270;
    gameState.player.y = 412;
    gameState.player.vx = 0;
    gameState.player.vy = 0;
    gameState.player.facing = 1;
    gameState.player.walkPhase = 0;
    gameState.player.isMoving = false;
    gameState.player.targetX = null;
    gameState.player.targetY = null;
    gameState.player.ridingPlatformId = null;
    for (const disc of gameState.shutterDiscs) {
      disc.cooldown = 0;
      disc.flashAnim = 0;
    }
    for (const gear of gameState.gears) {
      gear.freezeTimer = 0;
      gear.interactCooldown = 0;
    }
    for (const platform of gameState.movingPlatforms) {
      platform.x = platform.minX;
      platform.previousX = platform.minX;
      platform.direction = 1;
      platform.dwellTimer = platform.dockDuration;
    }
    gameState.shutterDiscs[0].speedLevel = 1;
    gameState.shutterDiscs[1].speedLevel = 0;
    gameState.shutterDiscs[2].speedLevel = 1;
    gameState.switches[0].on = false;
    gameState.switches[1].on = false;
    gameState.switches[2].on = true;
    for (const sw of gameState.switches) {
      sw.lockTimer = 0;
    }
    gameState.emp.timer = 7.5;
    gameState.emp.lastUsedSwitchId = null;
    gameState.emp.wave = null;
    gameState.interactHint = "";
    gameState.interactHintTimer = 0;
    gameState.guide.step = 0;
    gameState.guide.doneTimer = 5.5;
    gameState.guide.movedDist = 0;
    gameState.levelGoal.gearFrozenOnce = false;
    gameState.levelGoal.completed = false;
    gameState.level2Mission.started = false;
    gameState.level2Mission.completed = false;
    gameState.level2Mission.frozenGearIds = [];
    gameState.level2Mission.activatedSwitchIds = [];
    gameState.level2Mission.crossedPlatformIds = [];
    gameState.level2Mission.avoidedVineIds = [];
    gameState.level2Mission.exitHintCooldown = 0;
    gameState.ripples = [];
    gameState.petals = createPetals(18);

    syncHUD();
    syncOverlay();
  }

  function initializeLevel2Mission() {
    const mission = gameState.level2Mission;
    mission.started = true;
    mission.completed = false;
    mission.frozenGearIds = [];
    mission.activatedSwitchIds = [];
    mission.crossedPlatformIds = [];
    mission.avoidedVineIds = [];
    mission.exitHintCooldown = 0;

    for (const sw of gameState.switches) {
      sw.on = false;
      sw.lockTimer = 0;
    }
    for (const disc of gameState.shutterDiscs) {
      disc.cooldown = 0;
      disc.flashAnim = 0;
    }
    for (const gear of gameState.gears) {
      gear.freezeTimer = 0;
      gear.interactCooldown = 0;
    }
    for (const platform of gameState.movingPlatforms) {
      platform.x = platform.minX;
      platform.previousX = platform.minX;
      platform.direction = 1;
      platform.dwellTimer = platform.dockDuration;
    }
    gameState.emp.timer = 7.5;
    gameState.emp.lastUsedSwitchId = null;
    gameState.emp.wave = null;
    gameState.player.ridingPlatformId = null;
    gameState.interactHint = "Watch the glowing docks; board each platform as it arrives";
    gameState.interactHintTimer = 3.2;
  }

  function syncHUD() {
    if (gameState.level >= 2 && !gameState.level2Mission.started) {
      initializeLevel2Mission();
    }
    hud.level.textContent = String(gameState.level);
    document.body.classList.toggle("forest-level", gameState.level >= 2);
    hud.score.textContent = String(gameState.score);
    hud.gear.textContent = gameState.gearStatus;
    hud.gearCard.dataset.status = gameState.gearStateKey;
    const anyLocked = gameState.switches.some((s) => s.lockTimer > 0);
    if (anyLocked) {
      hud.emp.textContent = "LOCKED";
      hud.empCard.dataset.status = "active";
    } else if (gameState.emp.timer <= 2.6 && gameState.mode === "playing") {
      hud.emp.textContent = `WARN ${gameState.emp.timer.toFixed(1)}s`;
      hud.empCard.dataset.status = "warning";
    } else {
      hud.emp.textContent = `${Math.ceil(gameState.emp.timer)}s`;
      hud.empCard.dataset.status = "idle";
    }
    hud.combo.textContent = `${gameState.combo}x`;
    hud.lives.textContent = String(gameState.lives);
    overlay.btnPause.disabled = gameState.mode !== "playing" && gameState.mode !== "paused";
    overlay.btnPause.textContent = gameState.mode === "paused" ? "Resume" : "Pause";
  }

  function syncOverlay() {
    if (gameState.mode === "playing") {
      overlay.root.classList.add("hidden");
      return;
    }

    overlay.root.classList.remove("hidden");

    if (gameState.mode === "title") {
      overlay.kicker.textContent = "Miniature Terrace";
      overlay.title.textContent = "Bonsai Stroboscope";
      overlay.text.innerHTML =
        "Watch the stroboscope ring sweep across the bonsai canopy. Press <strong>Space</strong> or click the terrace as the light aligns with the golden ring.";
      overlay.btnStart.textContent = "Begin Session";
      overlay.btnReset.hidden = true;
    } else if (gameState.mode === "paused") {
      overlay.kicker.textContent = "Session Paused";
      overlay.title.textContent = "Resting the Light";
      overlay.text.textContent = "Take a breath. Resume when you are ready to continue the stroboscope rhythm.";
      overlay.btnStart.textContent = "Resume";
      overlay.btnReset.hidden = false;
    } else if (gameState.mode === "levelclear") {
      if (gameState.level === 2) {
        overlay.kicker.textContent = "Forest Seal Restored";
        overlay.title.textContent = "Level 2 Cleared!";
        overlay.text.textContent =
          `You froze the West, Heartwood, and East gears, activated the correct switches, crossed both moving platforms, and avoided the swinging vines. The Forest Exit is open — Level 3 is unlocked! Score: ${gameState.score}`;
        overlay.btnStart.textContent = "Enter Level 3";
      } else {
        overlay.kicker.textContent = "Objective Complete";
        overlay.title.textContent = `Level ${gameState.level} Cleared!`;
        overlay.text.textContent = `You froze the gear at the safe boarding gap and reached the terrace exit. Score: ${gameState.score}`;
        overlay.btnStart.textContent = `Continue to Level ${gameState.level + 1}`;
      }
      overlay.btnReset.hidden = false;
    } else if (gameState.mode === "gameover") {
      overlay.kicker.textContent = "Session Complete";
      overlay.title.textContent = `Score: ${gameState.score}`;
      overlay.text.textContent = `Best score this visit: ${gameState.bestScore}. Ready for another quiet round on the terrace?`;
      overlay.btnStart.textContent = "Play Again";
      overlay.btnReset.hidden = true;
    }
  }

  function triggerPulse() {
    if (gameState.mode !== "playing") return;

    const { strobe } = gameState;
    const distance = Math.abs(strobe.phase - strobe.targetPhase);
    strobe.flashAlpha = 0.42;

    if (distance <= strobe.windowPerfect) {
      gameState.combo += 1;
      const points = 120 + gameState.combo * 20;
      gameState.score += points;
      gameState.bestScore = Math.max(gameState.bestScore, gameState.score);
      gameState.gearStatus = "Synced";
      gameState.gearStateKey = "synced";
      strobe.lastJudgment = "Harmony";
      strobe.judgmentColor = "#c99a3e";
      strobe.judgmentTimer = 0.75;
      gameState.bonsai.potGlow = 1;
      strobe.frequencyHz = Math.min(2.1, strobe.frequencyHz + 0.06);
      strobe.phase = 0;
      spawnRipple("#c99a3e", 2.2);
    } else if (distance <= strobe.windowGood) {
      gameState.combo += 1;
      const points = 60 + gameState.combo * 10;
      gameState.score += points;
      gameState.bestScore = Math.max(gameState.bestScore, gameState.score);
      gameState.gearStatus = "Synced";
      gameState.gearStateKey = "synced";
      strobe.lastJudgment = "Near";
      strobe.judgmentColor = "#5c7a52";
      strobe.judgmentTimer = 0.65;
      gameState.bonsai.potGlow = 0.6;
      strobe.frequencyHz = Math.min(2.1, strobe.frequencyHz + 0.03);
      strobe.phase = 0;
      spawnRipple("#5c7a52", 1.8);
    } else {
      gameState.combo = 0;
      gameState.lives = Math.max(0, gameState.lives - 1);
      gameState.gearStatus = "Off-Beat";
      gameState.gearStateKey = "miss";
      strobe.lastJudgment = "Out of Phase";
      strobe.judgmentColor = "#a8524a";
      strobe.judgmentTimer = 0.7;
      spawnRipple("#a8524a", 1.4);

      if (gameState.lives <= 0) {
        gameState.mode = "gameover";
        gameState.gearStatus = "Stopped";
        gameState.gearStateKey = "stopped";
        syncOverlay();
      }
    }

    syncHUD();
  }

  function spawnRipple(color, speed) {
    gameState.ripples.push({
      radius: 48,
      maxRadius: 210,
      alpha: 0.75,
      color,
      speed,
    });
  }

  function togglePause() {
    if (gameState.mode === "playing") {
      gameState.mode = "paused";
      gameState.gearStatus = "Paused";
      gameState.gearStateKey = "paused";
      syncHUD();
      syncOverlay();
    } else if (gameState.mode === "paused") {
      gameState.mode = "playing";
      gameState.gearStatus = "Sweeping";
      gameState.gearStateKey = "sweeping";
      gameState.lastTimestamp = performance.now();
      syncHUD();
      syncOverlay();
    }
  }

  function findBlockingKnot(x, y) {
    for (const knot of gameState.branchKnots) {
      if (knot.minLevel && gameState.level < knot.minLevel) continue;
      if (Math.hypot(x - knot.x, y - knot.y) < knot.r + 10) {
        return knot;
      }
    }
    return null;
  }

  function findBlockingGear(x, y) {
    if (gameState.level < 2) return null;
    for (const gear of gameState.gears) {
      if (gear.minLevel && gameState.level < gear.minLevel) continue;
      if (gear.freezeTimer > 0) continue;
      if (Math.hypot(x - gear.x, y - gear.y) < gear.outerR + 10) {
        return gear;
      }
    }
    return null;
  }

  function getVinePose(vine) {
    const angle = Math.sin(gameState.time * vine.speed + vine.phase) * vine.amplitude;
    return {
      tipX: vine.x + Math.sin(angle) * vine.length,
      tipY: vine.y + Math.cos(angle) * vine.length,
    };
  }

  function findBlockingVine(x, y) {
    if (gameState.level < 2) return null;
    for (const vine of gameState.swingingVines) {
      if (vine.minLevel && gameState.level < vine.minLevel) continue;
      const tip = getVinePose(vine);
      const dx = tip.tipX - vine.x;
      const dy = tip.tipY - vine.y;
      const lengthSquared = dx * dx + dy * dy;
      const projection = lengthSquared
        ? Math.max(0, Math.min(1, ((x - vine.x) * dx + (y - vine.y) * dy) / lengthSquared))
        : 0;
      const nearestX = vine.x + projection * dx;
      const nearestY = vine.y + projection * dy;
      if (Math.hypot(x - nearestX, y - nearestY) < vine.radius + 10) {
        return vine;
      }
    }
    return null;
  }

  function getMovingPlatformAt(x, y) {
    if (gameState.level < 2) return null;
    return gameState.movingPlatforms.find((platform) =>
      x >= platform.x &&
      x <= platform.x + platform.w &&
      y >= platform.y &&
      y <= platform.y + platform.h
    ) || null;
  }

  function isMovingGap(x, y) {
    return gameState.level >= 2 && gameState.movingGaps.some((gap) =>
      x >= gap.minX && x <= gap.maxX && y >= gap.minY && y <= gap.maxY
    );
  }

  function isForestMissionReady() {
    const mission = gameState.level2Mission;
    return mission.started &&
      mission.requiredGearIds.every((id) => mission.frozenGearIds.includes(id)) &&
      mission.requiredSwitchIds.every((id) => mission.activatedSwitchIds.includes(id)) &&
      gameState.movingPlatforms.every((platform) => mission.crossedPlatformIds.includes(platform.id)) &&
      gameState.swingingVines.every((vine) => mission.avoidedVineIds.includes(vine.id));
  }

  function recordForestTraversal(previousX, platformIdBeforeMovement) {
    if (gameState.level !== 2 || !gameState.level2Mission.started) return;
    const mission = gameState.level2Mission;
    const player = gameState.player;

    for (const vine of gameState.swingingVines) {
      const crossed =
        (previousX < vine.x && player.x >= vine.x) ||
        (previousX > vine.x && player.x <= vine.x);
      if (crossed && !findBlockingVine(player.x, player.y) && !mission.avoidedVineIds.includes(vine.id)) {
        mission.avoidedVineIds.push(vine.id);
      }
    }

    if (platformIdBeforeMovement && !player.ridingPlatformId) {
      const platform = gameState.movingPlatforms.find((item) => item.id === platformIdBeforeMovement);
      if (
        platform &&
        player.x > platform.crossingExitX &&
        !mission.crossedPlatformIds.includes(platform.id)
      ) {
        mission.crossedPlatformIds.push(platform.id);
      }
    }
  }

  function updateMovingPlatforms(dt) {
    if (gameState.level < 2) return;
    for (const platform of gameState.movingPlatforms) {
      platform.previousX = platform.x;
      if (platform.dwellTimer > 0) {
        platform.dwellTimer = Math.max(0, platform.dwellTimer - dt);
      } else {
        platform.x += platform.direction * platform.speed * dt;
        if (platform.x <= platform.minX) {
          platform.x = platform.minX;
          platform.direction = 1;
          platform.dwellTimer = platform.dockDuration;
        } else if (platform.x >= platform.maxX) {
          platform.x = platform.maxX;
          platform.direction = -1;
          platform.dwellTimer = platform.dockDuration;
        }
      }

      if (gameState.player.ridingPlatformId === platform.id) {
        gameState.player.x += platform.x - platform.previousX;
      }
    }
  }

  function isPointWalkable(x, y) {
    const pad = 10;
    let inZone = false;
    for (const z of gameState.walkableZones) {
      if (x >= z.x + pad && x <= z.x + z.w - pad && y >= z.y + pad && y <= z.y + z.h - pad) {
        inZone = true;
        break;
      }
    }
    if (!inZone || (isMovingGap(x, y) && !getMovingPlatformAt(x, y))) return false;

    // Block movement through overgrowing branch knot obstacles
    return !findBlockingKnot(x, y) && !findBlockingGear(x, y) && !findBlockingVine(x, y);
  }

  function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * gameState.width,
      y: ((event.clientY - rect.top) / rect.height) * gameState.height,
    };
  }

  function getNearbyInteractable(range = 68) {
    const { player, shutterDiscs, switches, gears } = gameState;
    let closest = null;
    let bestDist = range;

    if (gameState.level >= 2) {
      for (const gear of gears) {
        if (gear.minLevel && gameState.level < gear.minLevel) continue;
        if (gear.freezeTimer > 0) continue;
        const d = Math.hypot(player.x - gear.x, player.y - gear.y);
        if (d <= gear.outerR + 18 && d < bestDist) {
          bestDist = d;
          closest = { type: "gear", item: gear };
        }
      }
    }

    for (const disc of shutterDiscs) {
      const d = Math.hypot(player.x - disc.x, player.y - disc.y);
      if (d < bestDist) {
        bestDist = d;
        closest = { type: "disc", item: disc };
      }
    }
    for (const sw of switches) {
      const d = Math.hypot(player.x - sw.x, player.y - sw.y);
      if (d < bestDist) {
        bestDist = d;
        closest = { type: "switch", item: sw };
      }
    }
    return closest;
  }

  function attemptGearFreeze(gear, fromX, fromY) {
    gameState.strobeBeams.push({
      fromX,
      fromY,
      toX: gear.x,
      toY: gear.y,
      life: 0.45,
      maxLife: 0.45,
    });

    if (isGearGapOpen(gear)) {
      gear.freezeTimer = gameState.level >= 2 ? 3.4 : 2.6;
      if (
        gameState.level === 2 &&
        gameState.level2Mission.started &&
        gameState.level2Mission.requiredGearIds.includes(gear.id) &&
        !gameState.level2Mission.frozenGearIds.includes(gear.id)
      ) {
        gameState.level2Mission.frozenGearIds.push(gear.id);
      }
      gameState.levelGoal.gearFrozenOnce = true;
      if (gameState.guide.step === 2) {
        gameState.guide.step = 3;
      }
      gameState.combo += 1;
      const points = 120 + gameState.combo * 15;
      gameState.score += points;
      gameState.bestScore = Math.max(gameState.bestScore, gameState.score);
      gameState.interactHint = gameState.level >= 2
        ? `${gear.label}: FROZEN! +${points}`
        : `ALIGNED! +${points}`;
      gameState.gearStatus = "Frozen";
      gameState.gearStateKey = "synced";
      spawnRipple("#7cf2ff", 2.0);
    } else {
      gear.freezeTimer = 0;
      gameState.combo = 0;
      gameState.lives = Math.max(0, gameState.lives - 1);
      gameState.interactHint = gameState.level >= 2
        ? `${gear.label}: Wait for its marked gap`
        : "MISSED GAP! Try again";
      gameState.gearStatus = "Off-Beat";
      gameState.gearStateKey = "miss";
      spawnRipple("#f07167", 1.5);
      if (gameState.lives <= 0) {
        gameState.mode = "gameover";
        gameState.gearStatus = "Stopped";
        gameState.gearStateKey = "stopped";
        syncOverlay();
      }
    }
    gameState.interactHintTimer = 1.4;
  }

  function interactWithTarget(target) {
    if (!target || gameState.mode !== "playing") return;
    if (target.type === "disc") {
      const disc = target.item;
      if (disc.cooldown > 0) {
        gameState.interactHint = `${disc.label}: Recharging (${disc.cooldown.toFixed(1)}s)`;
        gameState.interactHintTimer = 0.85;
        return;
      }

      disc.cooldown = disc.cooldownMax;
      disc.flashAnim = 1;
      disc.speedLevel = (disc.speedLevel + 1) % disc.speeds.length;
      const labels = ["Slow", "Medium", "Sync"];

      if (gameState.guide.step === 1) {
        gameState.guide.step = 2;
      }

      // Canopy-pruning stroboscope mechanic: fire a flash beam toward the linked gear (or nearest gear)
      const linkedGear =
        gameState.gears.find((g) => g.linkedDiscId === disc.id) ||
        gameState.gears.reduce((best, g) =>
          Math.hypot(g.x - disc.x, g.y - disc.y) < Math.hypot(best.x - disc.x, best.y - disc.y) ? g : best
        );
      if (linkedGear) {
        attemptGearFreeze(linkedGear, disc.x, disc.y);
      } else {
        gameState.score += 25;
        gameState.interactHint = `${disc.label}: ${labels[disc.speedLevel]}`;
      }

      gameState.interactHintTimer = 1.4;
      spawnRipple("#ffd166", 1.9);
      syncHUD();
    } else if (target.type === "gear") {
      if (target.item.freezeTimer > 0) {
        gameState.interactHint = `${target.item.label}: Already frozen`;
        gameState.interactHintTimer = 1.1;
      } else if (target.item.interactCooldown > 0) {
        gameState.interactHint = `${target.item.label}: Wait for the marked gap`;
        gameState.interactHintTimer = 0.7;
      } else {
        target.item.interactCooldown = 0.75;
        attemptGearFreeze(target.item, gameState.player.x, gameState.player.y);
      }
      syncHUD();
    } else if (target.type === "switch") {
      const sw = target.item;
      if (sw.lockTimer > 0) {
        gameState.interactHint = `EMP Locked (${sw.lockTimer.toFixed(1)}s)`;
        gameState.interactHintTimer = 0.9;
        spawnRipple("#9b72ff", 1.2);
        return;
      }

      gameState.emp.lastUsedSwitchId = sw.id;
      sw.on = !sw.on;
      const mission = gameState.level2Mission;
      const isRequiredForestSwitch =
        gameState.level === 2 &&
        mission.started &&
        mission.requiredSwitchIds.includes(sw.id);
      const newlyActivatedForestSwitch =
        isRequiredForestSwitch &&
        sw.on &&
        !mission.activatedSwitchIds.includes(sw.id);
      if (newlyActivatedForestSwitch) {
        mission.activatedSwitchIds.push(sw.id);
      }
      let firedCount = 0;

      // Trigger the linked shutter disc stroboscope array
      if (sw.discIds && sw.discIds.length > 0) {
        for (const discId of sw.discIds) {
          const disc = gameState.shutterDiscs.find((d) => d.id === discId);
          if (disc && disc.cooldown <= 0) {
            interactWithTarget({ type: "disc", item: disc });
            firedCount += 1;
          }
        }
      }

      if (firedCount > 0) {
        gameState.interactHint = `${sw.label}: Fired ${firedCount} Disc${firedCount > 1 ? "s" : ""}`;
      } else {
        gameState.interactHint = `${sw.label}: ${sw.on ? "ON" : "OFF"}`;
      }
      if (newlyActivatedForestSwitch) {
        gameState.interactHint = `${sw.label} aligned (${mission.activatedSwitchIds.length}/${mission.requiredSwitchIds.length})`;
      } else if (gameState.level === 2 && sw.on && !isRequiredForestSwitch) {
        gameState.interactHint = "That switch is not keyed to the forest seal";
      }
      gameState.interactHintTimer = 1.3;
      gameState.score += 15;
      gameState.gearStatus = firedCount > 0 ? "Array Fired" : sw.on ? "Active" : "Sweeping";
      gameState.gearStateKey = sw.on ? "synced" : "sweeping";
      spawnRipple(sw.on ? "#5c9e52" : "#8f8d84", 1.5);
      syncHUD();
    }
  }

  function update(dt) {
    gameState.time += dt;
    updateMovingPlatforms(dt);
    gameState.level2Mission.exitHintCooldown = Math.max(0, gameState.level2Mission.exitHintCooldown - dt);
    gameState.bonsai.swayAngle = Math.sin(gameState.time * 0.9) * 0.03;
    gameState.bonsai.potGlow = Math.max(0, gameState.bonsai.potGlow - dt * 1.6);

    // Update drifting petals in all active states
    for (const petal of gameState.petals) {
      petal.x += petal.speedX * dt + Math.sin(gameState.time * 1.2 + petal.driftPhase) * 14 * dt;
      petal.y += petal.speedY * dt;
      petal.rotation += petal.rotSpeed * dt;

      if (petal.y > gameState.height + 16 || petal.x < -20) {
        petal.x = gameState.width + Math.random() * 80;
        petal.y = Math.random() * (gameState.height * 0.55) - 20;
      }
    }

    // Update ripples
    for (let i = gameState.ripples.length - 1; i >= 0; i -= 1) {
      const r = gameState.ripples[i];
      r.radius += r.speed * 130 * dt;
      r.alpha -= dt * 1.3;
      if (r.alpha <= 0 || r.radius >= r.maxRadius) {
        gameState.ripples.splice(i, 1);
      }
    }

    const { strobe } = gameState;
    strobe.flashAlpha = Math.max(0, strobe.flashAlpha - dt * 1.8);
    strobe.judgmentTimer = Math.max(0, strobe.judgmentTimer - dt);

    // Spin shutter discs & update cooldown / flash animations
    for (const disc of gameState.shutterDiscs) {
      disc.angle += disc.speeds[disc.speedLevel] * dt;
      if (disc.cooldown > 0) {
        disc.cooldown = Math.max(0, disc.cooldown - dt);
      }
      if (disc.flashAnim > 0) {
        disc.flashAnim = Math.max(0, disc.flashAnim - dt * 2.6);
      }
    }
    for (const gear of gameState.gears) {
      if (gear.minLevel && gameState.level < gear.minLevel) continue;
      gear.interactCooldown = Math.max(0, gear.interactCooldown - dt);
      if (gear.freezeTimer > 0) {
        gear.freezeTimer = Math.max(0, gear.freezeTimer - dt);
        // Fully frozen in stroboscope light
      } else {
        const linked = gameState.shutterDiscs.find((d) => d.id === gear.linkedDiscId);
        const speedFactor = linked ? [0.42, 0.75, 1.0][linked.speedLevel] : 1;
        gear.angle += gear.baseSpeed * speedFactor * dt;
      }
    }

    // Update stroboscope flash beams
    for (let i = gameState.strobeBeams.length - 1; i >= 0; i -= 1) {
      gameState.strobeBeams[i].life -= dt;
      if (gameState.strobeBeams[i].life <= 0) {
        gameState.strobeBeams.splice(i, 1);
      }
    }
    gameState.interactHintTimer = Math.max(0, gameState.interactHintTimer - dt);

    // Update switch EMP lock timers
    for (const sw of gameState.switches) {
      if (sw.lockTimer > 0) {
        sw.lockTimer = Math.max(0, sw.lockTimer - dt);
      }
    }

    // Update EMP pulse wave animation
    if (gameState.emp.wave) {
      gameState.emp.wave.radius += dt * 190;
      gameState.emp.wave.alpha -= dt * 1.4;
      if (gameState.emp.wave.alpha <= 0) {
        gameState.emp.wave = null;
      }
    }

    if (gameState.mode !== "playing") return;

    // Periodic EMP pulse locking the most recently used switch
    gameState.emp.timer -= dt;
    if (gameState.emp.timer <= 2.6 || gameState.switches.some((s) => s.lockTimer > 0)) {
      syncHUD();
    }
    if (gameState.emp.timer <= 0) {
      gameState.emp.timer = gameState.level >= 2 ? 7.2 : gameState.emp.interval;
      const targetSw =
        gameState.switches.find((s) => s.id === gameState.emp.lastUsedSwitchId) ||
        gameState.switches[0];
      if (targetSw) {
        targetSw.lockTimer = gameState.emp.lockDuration;
        gameState.emp.wave = { x: targetSw.x, y: targetSw.y, radius: 14, alpha: 0.9 };
        gameState.interactHint = `EMP Pulse! ${targetSw.label} locked`;
        gameState.interactHintTimer = 1.6;
        syncHUD();
      }
    }

    // Smooth controllable garden caretaker movement (keyboard or click-to-node)
    const { player, keys } = gameState;
    let inputX = 0;
    let inputY = 0;
    if (keys.left) inputX -= 1;
    if (keys.right) inputX += 1;
    if (keys.up) inputY -= 1;
    if (keys.down) inputY += 1;

    if (inputX !== 0 || inputY !== 0) {
      player.targetX = null;
      player.targetY = null;
      const inv = inputX !== 0 && inputY !== 0 ? 1 / Math.SQRT2 : 1;
      inputX *= inv;
      inputY *= inv;
    } else if (player.targetX !== null && player.targetY !== null) {
      const dx = player.targetX - player.x;
      const dy = player.targetY - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        inputX = dx / dist;
        inputY = dy / dist;
      } else {
        player.x = player.targetX;
        player.y = player.targetY;
        player.targetX = null;
        player.targetY = null;
      }
    }

    const xBeforeMovement = player.x;
    const platformIdBeforeMovement = player.ridingPlatformId;
    const targetVx = inputX * player.speed;
    const targetVy = inputY * player.speed * 0.78;
    const smoothing = 1 - Math.exp(-12 * dt);

    player.vx += (targetVx - player.vx) * smoothing;
    player.vy += (targetVy - player.vy) * smoothing;

    // Decay branch knot collision bump feedback
    for (const knot of gameState.branchKnots) {
      if (knot.bumpTimer > 0) {
        knot.bumpTimer = Math.max(0, knot.bumpTimer - dt);
      }
    }
    gameState.knotBumpCooldown = Math.max(0, gameState.knotBumpCooldown - dt);

    // Collision boundary check along platforms, narrow bridges & branch knots
    const nextX = player.x + player.vx * dt;
    const nextY = player.y + player.vy * dt;

    if (isPointWalkable(nextX, player.y)) {
      player.x = nextX;
    } else {
      const hitKnot = findBlockingKnot(nextX, player.y);
      const hitGear = findBlockingGear(nextX, player.y);
      const hitVine = findBlockingVine(nextX, player.y);
      if (hitKnot && gameState.knotBumpCooldown <= 0 && Math.abs(player.vx) > 20) {
        hitKnot.bumpTimer = 0.45;
        gameState.knotBumpCooldown = 0.55;
        gameState.interactHint = "Blocked by Branch Knot";
        gameState.interactHintTimer = 0.8;
      } else if (hitGear && gameState.knotBumpCooldown <= 0 && Math.abs(player.vx) > 20) {
        gameState.knotBumpCooldown = 0.65;
        gameState.interactHint = `${hitGear.label}: Wait for the marked gap, then press E`;
        gameState.interactHintTimer = 1.1;
      } else if (hitVine && gameState.knotBumpCooldown <= 0 && Math.abs(player.vx) > 20) {
        gameState.knotBumpCooldown = 0.65;
        gameState.interactHint = "Swinging vine! Wait for it to pass";
        gameState.interactHintTimer = 1.1;
      } else if (isMovingGap(nextX, player.y) && !getMovingPlatformAt(nextX, player.y)) {
        gameState.interactHint = "Moving platform is crossing — wait for it to dock";
        gameState.interactHintTimer = 1.1;
      }
      player.vx = 0;
    }

    if (isPointWalkable(player.x, nextY)) {
      player.y = nextY;
    } else {
      const hitKnot = findBlockingKnot(player.x, nextY);
      const hitGear = findBlockingGear(player.x, nextY);
      const hitVine = findBlockingVine(player.x, nextY);
      if (hitKnot && gameState.knotBumpCooldown <= 0 && Math.abs(player.vy) > 20) {
        hitKnot.bumpTimer = 0.45;
        gameState.knotBumpCooldown = 0.55;
        gameState.interactHint = "Blocked by Branch Knot";
        gameState.interactHintTimer = 0.8;
      } else if (hitGear && gameState.knotBumpCooldown <= 0 && Math.abs(player.vy) > 20) {
        gameState.knotBumpCooldown = 0.65;
        gameState.interactHint = `${hitGear.label}: Wait for the marked gap, then press E`;
        gameState.interactHintTimer = 1.1;
      } else if (hitVine && gameState.knotBumpCooldown <= 0 && Math.abs(player.vy) > 20) {
        gameState.knotBumpCooldown = 0.65;
        gameState.interactHint = "Swinging vine! Wait for it to pass";
        gameState.interactHintTimer = 1.1;
      } else if (isMovingGap(player.x, nextY) && !getMovingPlatformAt(player.x, nextY)) {
        gameState.interactHint = "Moving platform is crossing — wait for it to dock";
        gameState.interactHintTimer = 1.1;
      }
      player.vy = 0;
    }

    const ridingPlatform = isMovingGap(player.x, player.y)
      ? getMovingPlatformAt(player.x, player.y)
      : null;
    player.ridingPlatformId = ridingPlatform ? ridingPlatform.id : null;
    recordForestTraversal(xBeforeMovement, platformIdBeforeMovement);

    const speedMag = Math.hypot(player.vx, player.vy);
    player.isMoving = speedMag > 14;
    if (gameState.guide.step === 0 && player.isMoving) {
      gameState.guide.movedDist += speedMag * dt;
      if (gameState.guide.movedDist > 42) {
        gameState.guide.step = 1;
      }
    }
    if (gameState.guide.step === 3 && gameState.guide.doneTimer > 0) {
      gameState.guide.doneTimer = Math.max(0, gameState.guide.doneTimer - dt);
    }

    // Check Level 1 objective: reach designated exit point after freezing gear
    const goal = gameState.levelGoal;
    if (gameState.level === 1 && goal.gearFrozenOnce && !goal.completed) {
      if (Math.hypot(player.x - goal.x, player.y - goal.y) <= goal.radius + 8) {
        goal.completed = true;
        gameState.score += 250;
        gameState.bestScore = Math.max(gameState.bestScore, gameState.score);
        gameState.unlockedLevel = Math.max(gameState.unlockedLevel, 2);
        gameState.mode = "levelclear";
        gameState.gearStatus = "Cleared";
        gameState.gearStateKey = "synced";
        syncHUD();
        syncOverlay();
        return;
      }
    }
    if (gameState.level === 2 && !gameState.level2Mission.completed) {
      const mission = gameState.level2Mission;
      if (Math.hypot(player.x - mission.exit.x, player.y - mission.exit.y) <= mission.exit.radius) {
        if (isForestMissionReady()) {
          mission.completed = true;
          gameState.unlockedLevel = Math.max(gameState.unlockedLevel, 3);
          gameState.score += 400;
          gameState.bestScore = Math.max(gameState.bestScore, gameState.score);
          gameState.mode = "levelclear";
          gameState.gearStatus = "Forest Sealed";
          gameState.gearStateKey = "synced";
          syncHUD();
          syncOverlay();
          return;
        }
        if (mission.exitHintCooldown <= 0) {
          gameState.interactHint = "Forest exit sealed — finish every mission mark";
          gameState.interactHintTimer = 1.5;
          mission.exitHintCooldown = 2.2;
        }
      }
    }
    if (inputX !== 0) {
      player.facing = inputX > 0 ? 1 : -1;
    }
    if (player.isMoving) {
      player.walkPhase += dt * (7 + speedMag * 0.03);
    }

    // Advance stroboscope sweep
    strobe.phase += strobe.frequencyHz * dt * 0.65;
    if (strobe.phase > 1) {
      strobe.phase -= 1;
      gameState.combo = 0;
      syncHUD();
    }
  }

  function drawSkyAndHills(w, h) {
    // Bright, peaceful sunlit sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, "#8ed1f0");
    sky.addColorStop(0.45, "#c9ebd9");
    sky.addColorStop(0.85, "#f8ecc2");
    sky.addColorStop(1, "#f6dfb2");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm sun & soft rays
    const sunX = w * 0.78;
    const sunY = h * 0.2;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 175);
    sunGrad.addColorStop(0, "rgba(255, 252, 224, 0.98)");
    sunGrad.addColorStop(0.28, "rgba(255, 232, 154, 0.55)");
    sunGrad.addColorStop(1, "rgba(255, 232, 154, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // Soft drifting clouds
    const drift = (gameState.time * 8) % (w + 260);
    drawCloud(((140 + drift) % (w + 260)) - 130, 88, 1.0);
    drawCloud(((540 + drift * 0.65) % (w + 260)) - 130, 62, 0.8);
    drawCloud(((820 + drift * 0.45) % (w + 260)) - 130, 128, 0.65);

    // Distant colourful rolling hills
    ctx.fillStyle = "#8ec09f";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    ctx.quadraticCurveTo(w * 0.18, h * 0.42, w * 0.42, h * 0.54);
    ctx.quadraticCurveTo(w * 0.68, h * 0.36, w, h * 0.5);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#72ad82";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.65);
    ctx.quadraticCurveTo(w * 0.28, h * 0.5, w * 0.56, h * 0.62);
    ctx.quadraticCurveTo(w * 0.82, h * 0.46, w, h * 0.6);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  function drawCloud(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(255, 253, 245, 0.78)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(-26, 6, 26, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(26, 5, 28, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(-6, -10, 22, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawTerracePlatform(x, y, w, h, topColor, topHighlight, earthTop, earthBottom) {
    // Soft shadow under cliff
    ctx.fillStyle = "rgba(38, 56, 36, 0.16)";
    ctx.beginPath();
    ctx.roundRect(x - 6, y + 10, w + 12, h + 14, 24);
    ctx.fill();

    // Terracotta / earth cliff body
    const earth = ctx.createLinearGradient(0, y, 0, y + h);
    earth.addColorStop(0, earthTop);
    earth.addColorStop(1, earthBottom);
    ctx.fillStyle = earth;
    ctx.beginPath();
    ctx.roundRect(x, y + 14, w, h - 14, [18, 18, 22, 22]);
    ctx.fill();

    // Grassy top surface
    const grass = ctx.createLinearGradient(0, y, 0, y + 36);
    grass.addColorStop(0, topHighlight);
    grass.addColorStop(1, topColor);
    ctx.fillStyle = grass;
    ctx.beginPath();
    ctx.roundRect(x - 6, y, w + 12, 34, 20);
    ctx.fill();

    // Scalloped grass overhang edge
    ctx.fillStyle = topColor;
    for (let gx = x + 12; gx < x + w - 12; gx += 28) {
      ctx.beginPath();
      ctx.arc(gx, y + 28, 10, 0, Math.PI);
      ctx.fill();
    }
  }

  function drawTerrace(w, h) {
    // Back upper tier (left & right elevated gardens)
    drawTerracePlatform(w * 0.04, h * 0.56, w * 0.34, h * 0.3, "#58a34c", "#7bc962", "#9e6f4a", "#6e4a31");
    drawTerracePlatform(w * 0.62, h * 0.54, w * 0.34, h * 0.32, "#4f9b49", "#74c25e", "#9e6f4a", "#6e4a31");

    // Middle main centerpiece tier
    drawTerracePlatform(w * 0.14, h * 0.64, w * 0.72, h * 0.28, "#62ad50", "#89d66c", "#a8764e", "#744d31");

    // Winding warm soil paths on the main tier
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "#d9b98c";
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(w * 0.18, h * 0.7);
    ctx.bezierCurveTo(w * 0.28, h * 0.72, w * 0.32, h * 0.84, w * 0.44, h * 0.85);
    ctx.bezierCurveTo(w * 0.58, h * 0.86, w * 0.66, h * 0.72, w * 0.8, h * 0.71);
    ctx.stroke();

    ctx.strokeStyle = "#ecd3ab";
    ctx.lineWidth = 18;
    ctx.stroke();

    // Narrow soil/stone bridge paths connecting upper side terraces to main tier
    drawNarrowBridgePath(235, 354, 72, 56);
    drawNarrowBridgePath(653, 354, 72, 56);
    ctx.restore();

    // Decorative flat stepping stones along the soil path
    const steppingStones = [
      [w * 0.24, h * 0.72, 13, 6],
      [w * 0.3, h * 0.77, 15, 6.5],
      [w * 0.36, h * 0.83, 14, 6],
      [w * 0.46, h * 0.85, 16, 7],
      [w * 0.56, h * 0.83, 14, 6],
      [w * 0.66, h * 0.78, 15, 6.5],
      [w * 0.74, h * 0.73, 13, 6],
    ];
    for (const [sx, sy, rx, ry] of steppingStones) {
      ctx.fillStyle = "#b7b5a8";
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d6d4c8";
      ctx.beginPath();
      ctx.ellipse(sx - 2, sy - 1.5, rx * 0.65, ry * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Foreground lower green terrace edge
    drawTerracePlatform(-10, h * 0.84, w + 20, h * 0.22, "#4a9244", "#6fbf5c", "#8f613f", "#5e3d26");

    // Decorative garden boulders & pebbles
    drawDecorativeStone(w * 0.19, h * 0.65, 22, 13, "#8b9296", "#aeb5b9");
    drawDecorativeStone(w * 0.22, h * 0.67, 12, 8, "#7b8388", "#9ea6aa");
    drawDecorativeStone(w * 0.78, h * 0.63, 26, 15, "#858d91", "#aab2b6");
    drawDecorativeStone(w * 0.75, h * 0.66, 13, 8, "#767e82", "#9ca4a8");
    drawDecorativeStone(w * 0.12, h * 0.87, 19, 10, "#838b8e", "#a9b1b4");
    drawDecorativeStone(w * 0.87, h * 0.88, 22, 11, "#7d868a", "#a2abb0");

    // Tiny colourful garden flowers along the terraces
    const flowers = [
      [w * 0.1, h * 0.59, "#ff8fab"],
      [w * 0.14, h * 0.61, "#ffd166"],
      [w * 0.28, h * 0.6, "#ffffff"],
      [w * 0.68, h * 0.58, "#ff9f7f"],
      [w * 0.73, h * 0.6, "#ffd166"],
      [w * 0.86, h * 0.58, "#ff8fab"],
      [w * 0.26, h * 0.87, "#ff8fab"],
      [w * 0.34, h * 0.89, "#ffd166"],
      [w * 0.64, h * 0.88, "#ffffff"],
      [w * 0.72, h * 0.87, "#ff9f7f"],
    ];
    for (const [fx, fy, color] of flowers) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath();
      ctx.arc(fx, fy, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Miniature stone lantern (tōrō) on the right mid-tier
    drawStoneLantern(w * 0.71, h * 0.66);

    // Tiny colourful bonsai trees on side platforms
    drawMiniTree(w * 0.13, h * 0.58, 0.85, "#428b46", "#6ec165", "#ff9db5"); // blossom pine
    drawMiniTree(w * 0.27, h * 0.58, 0.72, "#2f7d4c", "#58b06d", null);      // emerald pine
    drawMiniTree(w * 0.78, h * 0.56, 0.88, "#d95f43", "#f48c5f", "#ffd166"); // autumn maple
    drawMiniTree(w * 0.88, h * 0.57, 0.7, "#e07a9a", "#f7a8be", "#ffe0e9");  // cherry tree
  }

  function drawForestSky(w, h) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#07111e");
    sky.addColorStop(0.55, "#102333");
    sky.addColorStop(1, "#183a42");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const moonGlow = ctx.createRadialGradient(w * 0.78, 95, 4, w * 0.78, 95, 190);
    moonGlow.addColorStop(0, "rgba(151, 221, 255, 0.22)");
    moonGlow.addColorStop(1, "rgba(85, 180, 214, 0)");
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(196, 232, 255, 0.8)";
    ctx.beginPath();
    ctx.arc(w * 0.78, 95, 25, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 48; i += 1) {
      const x = (i * 197 + 31) % w;
      const y = (i * 83 + 17) % 250;
      const twinkle = 0.3 + (Math.sin(gameState.time * 1.4 + i) + 1) * 0.25;
      ctx.fillStyle = `rgba(190, 231, 255, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(x, y, i % 7 === 0 ? 1.7 : 1, 0, Math.PI * 2);
      ctx.fill();
    }

    drawForestTreeSilhouette(28, 380, 1.15);
    drawForestTreeSilhouette(135, 344, 0.78);
    drawForestTreeSilhouette(864, 360, 0.9);
    drawForestTreeSilhouette(948, 390, 1.24);

    ctx.fillStyle = "rgba(75, 156, 166, 0.08)";
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.69, w * 0.62, 47, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(114, 198, 185, 0.07)";
    ctx.beginPath();
    ctx.ellipse(w * 0.48, h * 0.77, w * 0.58, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawForestTreeSilhouette(x, baseY, scale) {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#101d25";
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-7, -155);
    ctx.lineTo(-28, -188);
    ctx.lineTo(-4, -177);
    ctx.lineTo(1, -232);
    ctx.lineTo(15, -177);
    ctx.lineTo(38, -201);
    ctx.lineTo(19, -159);
    ctx.lineTo(25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawForestPlatforms(w, h) {
    drawForestIsland(54, 300, 250, 84);
    drawForestIsland(656, 300, 250, 84);
    drawForestIsland(126, 356, 708, 134);
    drawForestBridge(235, 350, 72, 65);
    drawForestBridge(653, 350, 72, 65);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(31, 98, 112, 0.85)";
    ctx.shadowColor = "#5ce9e2";
    ctx.shadowBlur = 17;
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(w * 0.17, h * 0.7);
    ctx.bezierCurveTo(w * 0.3, h * 0.68, w * 0.31, h * 0.83, w * 0.46, h * 0.82);
    ctx.bezierCurveTo(w * 0.62, h * 0.82, w * 0.66, h * 0.69, w * 0.83, h * 0.72);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(130, 248, 231, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 12]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    for (const gap of gameState.movingGaps) {
      ctx.fillStyle = "rgba(3, 10, 20, 0.96)";
      ctx.beginPath();
      ctx.moveTo(gap.minX, 350);
      ctx.lineTo(gap.maxX, 350);
      ctx.lineTo(gap.maxX, 490);
      ctx.lineTo(gap.maxX - 5, 484);
      ctx.lineTo(gap.minX + 18, 491);
      ctx.lineTo(gap.minX + 8, 484);
      ctx.lineTo(gap.minX + 3, 490);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(93, 231, 220, 0.68)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(gap.minX, 356);
      ctx.lineTo(gap.minX, 483);
      ctx.moveTo(gap.maxX, 356);
      ctx.lineTo(gap.maxX, 483);
      ctx.stroke();
    }

    for (let i = 0; i < 11; i += 1) {
      const x = 186 + i * 57;
      const y = 390 + Math.sin(i * 0.9) * 19;
      ctx.fillStyle = "rgba(155, 255, 238, 0.72)";
      ctx.shadowColor = "#74ffe7";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.ellipse(x, y, 3.2, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    drawForestTree(172, 353, 0.75);
    drawForestTree(786, 353, 0.72);
    drawForestTree(480, 358, 0.54);
    drawBlueMushroom(109, 333, 1);
    drawBlueMushroom(140, 337, 0.72);
    drawBlueMushroom(830, 333, 0.92);
    drawBlueMushroom(800, 339, 0.65);
    drawBlueMushroom(225, 457, 0.76);
    drawBlueMushroom(735, 459, 0.8);
    drawGlowingPlant(340, 455);
    drawGlowingPlant(622, 457);
    drawGlowingPlant(270, 348);
    drawGlowingPlant(691, 348);
    drawMovingPlatforms();
  }

  function drawMovingPlatforms() {
    for (const platform of gameState.movingPlatforms) {
      const trackY = platform.y + platform.h + 12;
      ctx.save();
      ctx.strokeStyle = "rgba(110, 231, 220, 0.62)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(platform.minX + platform.w / 2, trackY);
      ctx.lineTo(platform.maxX + platform.w / 2, trackY);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const dockX of [platform.minX, platform.maxX]) {
        const dockPulse = 0.55 + Math.sin(gameState.time * 4 + dockX) * 0.2;
        ctx.fillStyle = `rgba(158, 255, 222, ${dockPulse})`;
        ctx.shadowColor = "#74ffe7";
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(dockX + platform.w / 2, trackY, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.shadowColor = "#62f2e7";
      ctx.shadowBlur = 17;
      ctx.fillStyle = "#183843";
      ctx.beginPath();
      ctx.roundRect(platform.x, platform.y + 7, platform.w, platform.h, 12);
      ctx.fill();
      ctx.shadowBlur = 0;

      const surface = ctx.createLinearGradient(platform.x, platform.y, platform.x + platform.w, platform.y + platform.h);
      surface.addColorStop(0, "#75d7c1");
      surface.addColorStop(0.5, "#306e70");
      surface.addColorStop(1, "#21485c");
      ctx.fillStyle = surface;
      ctx.beginPath();
      ctx.roundRect(platform.x, platform.y, platform.w, platform.h, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(174, 255, 226, 0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();

      for (let runeY = platform.y + 13; runeY < platform.y + platform.h - 6; runeY += 15) {
        ctx.fillStyle = "rgba(203, 255, 231, 0.82)";
        ctx.beginPath();
        ctx.arc(platform.x + platform.w / 2, runeY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(226, 255, 243, 0.95)";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      const arrowX = platform.x + platform.w / 2;
      const arrowY = platform.y + platform.h / 2;
      ctx.moveTo(arrowX - platform.direction * 7, arrowY);
      ctx.lineTo(arrowX + platform.direction * 7, arrowY);
      ctx.moveTo(arrowX + platform.direction * 2, arrowY - 5);
      ctx.lineTo(arrowX + platform.direction * 7, arrowY);
      ctx.lineTo(arrowX + platform.direction * 2, arrowY + 5);
      ctx.stroke();
      ctx.restore();

      const atLeftDock = platform.x === platform.minX && platform.dwellTimer > 0;
      const atRightDock = platform.x === platform.maxX && platform.dwellTimer > 0;
      const isRiding = gameState.player.ridingPlatformId === platform.id;
      const nearPlatform =
        gameState.player.x >= platform.x - 26 &&
        gameState.player.x <= platform.x + platform.w + 26 &&
        gameState.player.y >= platform.y - 20 &&
        gameState.player.y <= platform.y + platform.h + 20;
      if (nearPlatform || isRiding) {
        const status = isRiding ? "RIDE" : atLeftDock ? "BOARD" : atRightDock ? "LAND" : "WAIT";
        drawPromptBadge(platform.x + platform.w / 2, platform.y - 14, `${platform.label}: ${status}`);
      }
    }
  }

  function drawSwingingVines() {
    for (const vine of gameState.swingingVines) {
      if (vine.minLevel && gameState.level < vine.minLevel) continue;
      const angle = Math.sin(gameState.time * vine.speed + vine.phase) * vine.amplitude;
      ctx.save();
      ctx.translate(vine.x, vine.y);
      ctx.rotate(angle);

      ctx.strokeStyle = "#5c9b72";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.shadowColor = "#67e8b3";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(5, vine.length * 0.48, 0, vine.length);
      ctx.stroke();
      ctx.shadowBlur = 0;

      for (let leafY = 30; leafY < vine.length - 16; leafY += 28) {
        const side = leafY % 2 === 0 ? 1 : -1;
        ctx.fillStyle = side > 0 ? "#52c98f" : "#378b79";
        ctx.beginPath();
        ctx.ellipse(side * 7, leafY, 8, 3.5, side * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "#bbffe4";
      ctx.shadowColor = "#75ffe2";
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, vine.length, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawForestIsland(x, y, w, h) {
    ctx.save();
    ctx.shadowColor = "rgba(55, 207, 220, 0.34)";
    ctx.shadowBlur = 20;
    ctx.fillStyle = "#152b3a";
    ctx.beginPath();
    ctx.roundRect(x, y + 15, w, h - 12, 25);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "#314b4c";
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 23);
    ctx.lineTo(x + 37, y + h);
    ctx.lineTo(x + w * 0.38, y + h - 8);
    ctx.lineTo(x + w * 0.62, y + h + 4);
    ctx.lineTo(x + w - 24, y + h - 6);
    ctx.lineTo(x + w - 8, y + 21);
    ctx.closePath();
    ctx.fill();

    const moss = ctx.createLinearGradient(0, y, 0, y + 34);
    moss.addColorStop(0, "#548c78");
    moss.addColorStop(1, "#254e4b");
    ctx.fillStyle = moss;
    ctx.beginPath();
    ctx.roundRect(x - 5, y, w + 10, 34, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(147, 255, 219, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 4, y + 1, w + 8, 31, 17);
    ctx.stroke();
    ctx.restore();
  }

  function drawForestBridge(x, y, w, h) {
    ctx.save();
    ctx.shadowColor = "rgba(85, 239, 230, 0.45)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#315854";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(142, 255, 230, 0.6)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 5);
    ctx.lineTo(x + 12, y + h - 5);
    ctx.moveTo(x + w - 12, y + 5);
    ctx.lineTo(x + w - 12, y + h - 5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawForestTree(x, y, scale) {
    const sway = Math.sin(gameState.time * 0.8 + x) * 0.025;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(sway);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#493c39";
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(0, 5);
    ctx.bezierCurveTo(-10, -31, 16, -57, 3, -102);
    ctx.moveTo(1, -46);
    ctx.quadraticCurveTo(-32, -61, -42, -80);
    ctx.moveTo(4, -67);
    ctx.quadraticCurveTo(32, -78, 42, -98);
    ctx.stroke();

    const canopy = [[-30, -83, 31], [20, -99, 34], [-4, -123, 32], [40, -74, 24]];
    for (let i = 0; i < canopy.length; i += 1) {
      const [cx, cy, radius] = canopy[i];
      ctx.fillStyle = i % 2 ? "#17685f" : "#1d8170";
      ctx.shadowColor = "#55f4d0";
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(162, 255, 219, 0.65)";
      ctx.beginPath();
      ctx.arc(cx - 8, cy - 9, 3, 0, Math.PI * 2);
      ctx.arc(cx + 9, cy + 6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBlueMushroom(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.shadowColor = "#48bfff";
    ctx.shadowBlur = 15;
    ctx.fillStyle = "#b5dff2";
    ctx.beginPath();
    ctx.roundRect(-4, -12, 8, 13, 4);
    ctx.fill();
    ctx.fillStyle = "#2587d0";
    ctx.beginPath();
    ctx.ellipse(0, -13, 13, 7, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(12, -6, 0, -6);
    ctx.quadraticCurveTo(-12, -6, -13, -13);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#c8f7ff";
    ctx.beginPath();
    ctx.arc(-5, -14, 1.5, 0, Math.PI * 2);
    ctx.arc(4, -12, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGlowingPlant(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = "#78dca6";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#67ffb5";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-2, -11, -8, -15);
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(2, -13, 8, -19);
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0, -10, 0, -22);
    ctx.stroke();
    ctx.fillStyle = "#b8ffbd";
    ctx.beginPath();
    ctx.arc(-8, -15, 2.2, 0, Math.PI * 2);
    ctx.arc(8, -19, 2.2, 0, Math.PI * 2);
    ctx.arc(0, -22, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawForestMotes() {
    for (let i = 0; i < 32; i += 1) {
      const phase = gameState.time * (0.32 + (i % 5) * 0.08) + i * 2.17;
      const x = (i * 149 + Math.sin(phase) * 22 + 960) % 960;
      const y = 70 + ((i * 97 + Math.cos(phase * 0.8) * 25 + gameState.time * (8 + i % 7)) % 420);
      const radius = 1.2 + (i % 3) * 0.6;
      ctx.fillStyle = i % 4 === 0 ? "rgba(146, 205, 255, 0.8)" : "rgba(129, 255, 211, 0.78)";
      ctx.shadowColor = i % 4 === 0 ? "#70beff" : "#71ffd5";
      ctx.shadowBlur = 11;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawNarrowBridgePath(x, y, w, h) {
    // Soft shadow beneath narrow bridge
    ctx.fillStyle = "rgba(40, 52, 34, 0.2)";
    ctx.beginPath();
    ctx.roundRect(x - 2, y + 6, w + 4, h, 10);
    ctx.fill();

    // Warm soil & timber border
    ctx.fillStyle = "#b58b60";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();

    ctx.fillStyle = "#e7cba0";
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 3, w - 12, h - 6, 6);
    ctx.fill();

    // Stepping slats
    ctx.fillStyle = "rgba(138, 104, 68, 0.35)";
    for (let sy = y + 10; sy < y + h - 6; sy += 14) {
      ctx.fillRect(x + 10, sy, w - 20, 4);
    }
  }

  function drawDecorativeStone(x, y, rx, ry, darkColor, lightColor) {
    ctx.fillStyle = "rgba(38, 52, 34, 0.22)";
    ctx.beginPath();
    ctx.ellipse(x + 2, y + ry * 0.55, rx, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = darkColor;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = lightColor;
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.22, y - ry * 0.22, rx * 0.62, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStoneLantern(x, y) {
    // Base & pillar
    ctx.fillStyle = "#8a8f91";
    ctx.beginPath();
    ctx.roundRect(x - 14, y - 6, 28, 8, 3);
    ctx.fill();
    ctx.fillStyle = "#a2a7a9";
    ctx.fillRect(x - 5, y - 24, 10, 18);

    // Warm glowing firebox
    const glow = ctx.createRadialGradient(x, y - 29, 2, x, y - 29, 22);
    glow.addColorStop(0, "rgba(255, 226, 130, 0.85)");
    glow.addColorStop(1, "rgba(255, 226, 130, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y - 29, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffe58f";
    ctx.fillRect(x - 6, y - 34, 12, 10);

    // Pagoda roof
    ctx.fillStyle = "#767c7e";
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 34);
    ctx.quadraticCurveTo(x, y - 48, x + 18, y - 34);
    ctx.closePath();
    ctx.fill();
  }

  function drawMiniTree(x, y, scale, darkLeaf, lightLeaf, accentColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(gameState.bonsai.swayAngle * 0.8);

    // Little shadow
    ctx.fillStyle = "rgba(38, 56, 36, 0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.strokeStyle = "#6e4c35";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -24, 2, -46);
    ctx.stroke();

    // Layered colourful canopy pads
    drawFoliagePad(-18, -36, 20, 11, darkLeaf, lightLeaf);
    drawFoliagePad(18, -42, 21, 11, darkLeaf, lightLeaf);
    drawFoliagePad(0, -56, 26, 13, darkLeaf, lightLeaf);

    if (accentColor) {
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.arc(-16, -39, 3, 0, Math.PI * 2);
      ctx.arc(16, -45, 3, 0, Math.PI * 2);
      ctx.arc(-4, -60, 3.5, 0, Math.PI * 2);
      ctx.arc(8, -56, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBonsai(w, h) {
    const baseX = w * 0.5;
    const baseY = h * 0.77;

    // Ground shadow
    ctx.fillStyle = "rgba(50, 42, 32, 0.22)";
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + 12, 118, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ceramic pot
    const potTopY = baseY - 22;
    const potGrad = ctx.createLinearGradient(baseX - 90, potTopY, baseX + 90, baseY + 14);
    potGrad.addColorStop(0, "#4b5a5f");
    potGrad.addColorStop(0.5, "#607076");
    potGrad.addColorStop(1, "#3c484c");
    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(baseX - 88, potTopY);
    ctx.lineTo(baseX + 88, potTopY);
    ctx.lineTo(baseX + 68, baseY + 12);
    ctx.lineTo(baseX - 68, baseY + 12);
    ctx.closePath();
    ctx.fill();

    // Pot rim
    ctx.fillStyle = "#6c7e84";
    ctx.beginPath();
    ctx.roundRect(baseX - 96, potTopY - 8, 192, 12, 5);
    ctx.fill();

    // Moss mound
    const mossGrad = ctx.createRadialGradient(baseX - 18, potTopY - 12, 8, baseX, potTopY - 6, 84);
    mossGrad.addColorStop(0, "#83a172");
    mossGrad.addColorStop(1, "#4f6d45");
    ctx.fillStyle = mossGrad;
    ctx.beginPath();
    ctx.ellipse(baseX, potTopY - 4, 82, 18, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Swaying trunk & foliage pads
    ctx.save();
    ctx.translate(baseX, potTopY - 8);
    ctx.rotate(gameState.bonsai.swayAngle);

    // Gnarled trunk
    ctx.strokeStyle = "#5c4330";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.bezierCurveTo(-18, -58, 34, -84, 18, -148);
    ctx.bezierCurveTo(6, -186, -24, -198, -18, -228);
    ctx.stroke();

    // Secondary branches
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(8, -112);
    ctx.quadraticCurveTo(-52, -124, -88, -142);
    ctx.moveTo(16, -142);
    ctx.quadraticCurveTo(64, -158, 102, -168);
    ctx.moveTo(-4, -186);
    ctx.quadraticCurveTo(40, -206, 62, -214);
    ctx.stroke();

    // Foliage pads
    drawFoliagePad(-92, -150, 62, 26, "#4d6d43", "#749664");
    drawFoliagePad(100, -176, 66, 28, "#47663e", "#6d8f5d");
    drawFoliagePad(-20, -236, 76, 30, "#4f7045", "#7ea26e");
    drawFoliagePad(56, -218, 48, 22, "#58784d", "#89ab79");

    // Subtle blossom buds
    const buds = [
      [-112, -154], [-74, -162], [82, -182], [122, -178],
      [-42, -244], [0, -246], [42, -224], [68, -214],
    ];
    ctx.fillStyle = "#e6a4b3";
    for (const [bx, by] of buds) {
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawFoliagePad(x, y, rx, ry, darkColor, lightColor) {
    ctx.fillStyle = darkColor;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = lightColor;
    ctx.beginPath();
    ctx.ellipse(x - 6, y - 2, rx * 0.86, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStroboscope(w, h) {
    const centerX = w * 0.5;
    const centerY = h * 0.42;
    const minRadius = 42;
    const maxRadius = 215;

    const targetRadius = minRadius + (maxRadius - minRadius) * gameState.strobe.targetPhase;
    const currentRadius = minRadius + (maxRadius - minRadius) * gameState.strobe.phase;

    // Golden target resonance ring
    ctx.save();
    ctx.strokeStyle = "rgba(201, 154, 62, 0.78)";
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(centerX, centerY, targetRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Active sweeping stroboscope ring
    if (gameState.mode === "playing" || gameState.mode === "paused") {
      const dist = Math.abs(gameState.strobe.phase - gameState.strobe.targetPhase);
      const inWindow = dist <= gameState.strobe.windowGood;
      ctx.strokeStyle = inWindow ? "rgba(255, 224, 140, 0.95)" : "rgba(255, 250, 236, 0.85)";
      ctx.lineWidth = inWindow ? 6 : 3.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, currentRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ripples from player pulses
    for (const r of gameState.ripples) {
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = Math.max(0, r.alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(centerX, centerY, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Judgment label
    if (gameState.strobe.judgmentTimer > 0 && gameState.strobe.lastJudgment) {
      ctx.font = "600 22px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = gameState.strobe.judgmentColor;
      ctx.globalAlpha = Math.min(1, gameState.strobe.judgmentTimer * 1.8);
      ctx.fillText(gameState.strobe.lastJudgment, centerX, centerY - targetRadius - 18);
      ctx.globalAlpha = 1;
    }

    // Brief stroboscope light flash
    if (gameState.strobe.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 250, 236, ${gameState.strobe.flashAlpha})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  function drawPetals() {
    for (const petal of gameState.petals) {
      ctx.save();
      ctx.translate(petal.x, petal.y);
      ctx.rotate(petal.rotation);
      ctx.fillStyle = `rgba(222, 150, 166, ${petal.alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, petal.size, petal.size * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    const { player, time } = gameState;
    const bob = player.isMoving
      ? Math.abs(Math.sin(player.walkPhase)) * 4.2
      : Math.sin(time * 2.8) * 1.4;
    const stride = player.isMoving ? Math.sin(player.walkPhase) * 6.5 : 0;
    const armSwing = player.isMoving ? Math.sin(player.walkPhase + Math.PI) * 0.35 : 0;
    const hatTilt = player.isMoving ? Math.sin(player.walkPhase * 0.5) * 0.05 : 0;

    ctx.save();
    ctx.translate(player.x, player.y);

    // Clear player identification ring + ground shadow
    const pulse = 0.55 + Math.sin(time * 4) * 0.15;
    ctx.strokeStyle = `rgba(255, 224, 112, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(38, 52, 34, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flip horizontally based on facing direction
    ctx.scale(player.facing, 1);

    // Feet / boots (animated stride)
    ctx.fillStyle = "#5c3d28";
    ctx.beginPath();
    ctx.ellipse(-5 + stride * 0.8, -2 - Math.max(0, -stride * 0.2), 5.5, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(5 - stride * 0.8, -2 - Math.max(0, stride * 0.2), 5.5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bob);

    // Back arm
    ctx.save();
    ctx.translate(-9, -22);
    ctx.rotate(-armSwing);
    ctx.fillStyle = "#2b6f78";
    ctx.beginPath();
    ctx.roundRect(-3.5, 0, 7, 13, 3.5);
    ctx.fill();
    ctx.restore();

    // Garden tunic body
    ctx.fillStyle = "#2f8591";
    ctx.beginPath();
    ctx.roundRect(-11, -28, 22, 24, [10, 10, 7, 7]);
    ctx.fill();

    // Cream apron with front pocket
    ctx.fillStyle = "#f7f1e1";
    ctx.beginPath();
    ctx.roundRect(-7, -23, 14, 18, [3, 3, 5, 5]);
    ctx.fill();
    ctx.fillStyle = "#e3d6bc";
    ctx.fillRect(-4, -14, 8, 5);

    // Head
    ctx.fillStyle = "#f4cba6";
    ctx.beginPath();
    ctx.arc(0, -36, 10.5, 0, Math.PI * 2);
    ctx.fill();

    // Cute eyes & rosy cheek
    ctx.fillStyle = "#2d2a26";
    ctx.beginPath();
    ctx.arc(3.5, -36.5, 1.8, 0, Math.PI * 2);
    ctx.arc(-1.8, -36.5, 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(235, 126, 126, 0.55)";
    ctx.beginPath();
    ctx.ellipse(6, -33.2, 2.6, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Woven straw hat (kasa) with coral-red ribbon for high visibility
    ctx.save();
    ctx.translate(0, -43);
    ctx.rotate(hatTilt);

    // Ribbon
    ctx.fillStyle = "#e05a4f";
    ctx.beginPath();
    ctx.ellipse(0, 1, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Conical hat brim
    ctx.fillStyle = "#e6b85c";
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.quadraticCurveTo(0, -18, 22, 2);
    ctx.closePath();
    ctx.fill();

    // Hat highlight
    ctx.fillStyle = "#f7d47c";
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-2, -13, 8, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Front arm holding tiny copper watering can
    ctx.save();
    ctx.translate(9, -22);
    ctx.rotate(armSwing * 0.8);
    ctx.fillStyle = "#3694a1";
    ctx.beginPath();
    ctx.roundRect(-3.5, 0, 7, 13, 3.5);
    ctx.fill();

    // Tiny watering can
    ctx.translate(4, 11);
    ctx.fillStyle = "#d9854a";
    ctx.beginPath();
    ctx.roundRect(-4, -3, 9, 8, 2);
    ctx.fill();
    ctx.strokeStyle = "#d9854a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, 1);
    ctx.lineTo(10, -4);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawTerraceInteractables() {
    const { nodes, shutterDiscs, switches, player, hoverPos } = gameState;
    const nearby = getNearbyInteractable();

    // Designated terrace stepping nodes
    for (const node of nodes) {
      const isHovered = Math.hypot(hoverPos.x - node.x, hoverPos.y - node.y) < 26;
      const isTarget = player.targetX !== null && Math.hypot(player.targetX - node.x, player.targetY - node.y) < 6;
      const isStanding = Math.hypot(player.x - node.x, player.y - node.y) < 24;

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(node.x, node.y + 4, 20, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = isStanding ? "rgba(255, 224, 122, 0.35)" : "rgba(255, 250, 232, 0.25)";
      ctx.fill();
      ctx.strokeStyle = isHovered || isTarget
        ? "rgba(255, 220, 95, 0.95)"
        : "rgba(235, 214, 165, 0.65)";
      ctx.lineWidth = isHovered || isTarget ? 2.5 : 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Interactive optical shutter discs
    for (const disc of shutterDiscs) {
      const isNear = nearby && nearby.type === "disc" && nearby.item.id === disc.id;
      const isHover = Math.hypot(hoverPos.x - disc.x, hoverPos.y - disc.y) < disc.radius + 10;
      const onCooldown = disc.cooldown > 0;

      ctx.save();
      ctx.translate(disc.x, disc.y);

      // Stand pole
      ctx.strokeStyle = "#6e523c";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 32);
      ctx.stroke();

      // Flash burst animation when activated
      if (disc.flashAnim > 0) {
        const expand = 1 + (1 - disc.flashAnim) * 0.9;
        ctx.fillStyle = `rgba(255, 245, 190, ${disc.flashAnim * 0.55})`;
        ctx.beginPath();
        ctx.arc(0, 0, disc.radius * expand, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(255, 232, 130, ${disc.flashAnim * 0.9})`;
        ctx.lineWidth = 4 * disc.flashAnim;
        ctx.beginPath();
        ctx.arc(0, 0, disc.radius * (expand + 0.18), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Highlight halo when near or hovered
      if (isNear || isHover) {
        ctx.strokeStyle = onCooldown ? "rgba(180, 185, 188, 0.7)" : "rgba(255, 224, 112, 0.9)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, disc.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Cooldown countdown progress arc around the disc rim
      if (onCooldown) {
        const ratio = disc.cooldown / disc.cooldownMax;
        ctx.strokeStyle = "rgba(124, 242, 255, 0.85)";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, disc.radius + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
      }

      // Rotating slotted shutter disc
      ctx.rotate(disc.angle);
      ctx.fillStyle = onCooldown ? "#4f4a45" : "#5b4838";
      ctx.beginPath();
      ctx.arc(0, 0, disc.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = onCooldown ? "#9aa0a6" : disc.speedLevel === 2 ? "#ffd166" : "#d9b98c";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Slotted openings
      ctx.fillStyle = onCooldown ? "#b8bec2" : "#f8ecc2";
      for (let i = 0; i < 4; i += 1) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        ctx.beginPath();
        ctx.roundRect(-4, -disc.radius + 5, 8, 9, 2);
        ctx.fill();
        ctx.restore();
      }

      // Center activation indicator hub
      ctx.fillStyle = onCooldown ? "#8d99ae" : "#74e886";
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      if (onCooldown) {
        drawPromptBadge(disc.x, disc.y - disc.radius - 16, `${disc.cooldown.toFixed(1)}s`);
      } else if (isNear) {
        drawPromptBadge(disc.x, disc.y - disc.radius - 16, "[E] Flash");
      }
    }

    // Interactive garden switches (with conduit lines & EMP lock indicator)
    for (const sw of switches) {
      const isNear = nearby && nearby.type === "switch" && nearby.item.id === sw.id;
      const isHover = Math.hypot(hoverPos.x - sw.x, hoverPos.y - sw.y) < 24;
      const isLocked = sw.lockTimer > 0;
      const empTargetId = gameState.emp.lastUsedSwitchId || gameState.switches[0].id;
      const isEmpWarning = !isLocked && gameState.mode === "playing" && gameState.emp.timer <= 2.6 && sw.id === empTargetId;

      if (sw.discIds && (isNear || isHover || sw.on)) {
        for (const discId of sw.discIds) {
          const disc = shutterDiscs.find((d) => d.id === discId);
          if (!disc) continue;
          ctx.save();
          ctx.strokeStyle = isLocked
            ? "rgba(165, 118, 255, 0.55)"
            : isNear || isHover
              ? "rgba(255, 224, 112, 0.72)"
              : "rgba(116, 232, 134, 0.35)";
          ctx.lineWidth = isNear || isHover ? 2.5 : 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.moveTo(sw.x, sw.y);
          ctx.lineTo(disc.x, disc.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(sw.x, sw.y);

      // EMP lock pulsing halo + countdown arc
      if (isLocked) {
        const ratio = Math.min(1, sw.lockTimer / gameState.emp.lockDuration);
        const pulse = 0.65 + Math.sin(gameState.time * 14) * 0.25;
        ctx.strokeStyle = `rgba(170, 128, 255, ${pulse})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, -4, 24, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "#d9c2ff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -4, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
      } else if (isEmpWarning) {
        const pulse = 0.55 + Math.sin(gameState.time * 18) * 0.35;
        ctx.strokeStyle = `rgba(186, 134, 255, ${pulse})`;
        ctx.lineWidth = 3.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, -4, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Crackling electrical sparks around the threatened switch
        ctx.strokeStyle = "#e3c8ff";
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i += 1) {
          const a = gameState.time * 9 + (i * Math.PI * 2) / 3;
          const x1 = Math.cos(a) * 14;
          const y1 = Math.sin(a) * 14 - 4;
          const x2 = Math.cos(a + 0.35) * 26;
          const y2 = Math.sin(a + 0.35) * 26 - 4;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo((x1 + x2) * 0.5 + Math.sin(gameState.time * 30 + i) * 4, (y1 + y2) * 0.5);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      } else if (isNear || isHover) {
        ctx.strokeStyle = "rgba(255, 224, 112, 0.9)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Wooden switch base
      ctx.fillStyle = isLocked ? "#4d3e5e" : "#6e523c";
      ctx.beginPath();
      ctx.roundRect(-12, -5, 24, 12, 4);
      ctx.fill();

      // Lever arm
      ctx.strokeStyle = isLocked ? "#b6a3cc" : "#d9d4c7";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(sw.on ? 8 : -8, -16);
      ctx.stroke();

      // Glowing knob
      ctx.fillStyle = isLocked ? "#a678ff" : sw.on ? "#62d16b" : "#d96b5f";
      ctx.beginPath();
      ctx.arc(sw.on ? 8 : -8, -16, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      if (isLocked) {
        drawPromptBadge(sw.x, sw.y - 38, `EMP ${sw.lockTimer.toFixed(1)}s`);
      } else if (isEmpWarning) {
        drawPromptBadge(sw.x, sw.y - 42, `EMP IN ${gameState.emp.timer.toFixed(1)}s`);
      } else if (isNear) {
        drawPromptBadge(sw.x, sw.y - 34, "[E] Switch");
      }
    }

    // Expanding EMP shockwave ring
    if (gameState.emp.wave) {
      const wv = gameState.emp.wave;
      ctx.save();
      ctx.strokeStyle = `rgba(176, 132, 255, ${Math.max(0, wv.alpha)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(wv.x, wv.y, wv.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Brief interaction status toast above player
    if (gameState.interactHintTimer > 0 && gameState.interactHint) {
      ctx.save();
      ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.globalAlpha = Math.min(1, gameState.interactHintTimer * 1.4);
      const toastWidth = Math.max(136, ctx.measureText(gameState.interactHint).width + 24);
      ctx.fillStyle = "rgba(43, 41, 36, 0.85)";
      ctx.beginPath();
      ctx.roundRect(player.x - toastWidth / 2, player.y - 88, toastWidth, 22, 8);
      ctx.fill();
      ctx.fillStyle = "#fff8e6";
      ctx.fillText(gameState.interactHint, player.x, player.y - 73);
      ctx.restore();
    }
  }

  function drawPromptBadge(x, y, label) {
    ctx.save();
    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    const badgeWidth = Math.max(64, ctx.measureText(label).width + 16);
    ctx.fillStyle = "rgba(43, 41, 36, 0.85)";
    ctx.beginPath();
    ctx.roundRect(x - badgeWidth / 2, y - 10, badgeWidth, 18, 6);
    ctx.fill();
    ctx.fillStyle = "#ffe28a";
    ctx.fillText(label, x, y + 3);
    ctx.restore();
  }

  function isGearGapOpen(gear) {
    const sector = (Math.PI * 2) / gear.teeth;
    const safeAngle = gear.safeAngle === undefined ? Math.PI / 2 : gear.safeAngle;
    const local = (((safeAngle - gear.angle) % sector) + sector) % sector;
    const distFromCenter = Math.abs(local - sector / 2);
    return distFromCenter < sector * 0.34;
  }

  function drawForestGearLinks() {
    const activeGears = gameState.gears
      .filter((gear) => !gear.minLevel || gameState.level >= gear.minLevel)
      .sort((a, b) => a.x - b.x);
    if (activeGears.length < 2) return;

    ctx.save();
    ctx.strokeStyle = "rgba(102, 240, 218, 0.48)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.shadowColor = "#55e9dd";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(activeGears[0].x, activeGears[0].y);
    for (let i = 1; i < activeGears.length; i += 1) {
      const previous = activeGears[i - 1];
      const gear = activeGears[i];
      const midX = (previous.x + gear.x) / 2;
      const midY = (previous.y + gear.y) / 2 - 20;
      ctx.quadraticCurveTo(midX, midY, gear.x, gear.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawTerraceGears() {
    for (const gear of gameState.gears) {
      if (gear.minLevel && gameState.level < gear.minLevel) continue;
      const gapOpen = isGearGapOpen(gear);
      const isFrozen = gear.freezeTimer > 0;
      const sector = (Math.PI * 2) / gear.teeth;
      const toothArc = sector * 0.36;

      ctx.save();
      ctx.translate(gear.x, gear.y);

      // Soft ground shadow
      ctx.fillStyle = "rgba(38, 46, 32, 0.28)";
      ctx.beginPath();
      ctx.arc(0, 5, gear.outerR, 0, Math.PI * 2);
      ctx.fill();

      // Clear frozen stroboscope halo & remaining-freeze timer ring
      if (isFrozen) {
        const ratio = Math.min(1, gear.freezeTimer / (gameState.level >= 2 ? 3.4 : 2.6));
        const pulse = 0.75 + Math.sin(gameState.time * 12) * 0.2;
        ctx.strokeStyle = `rgba(145, 240, 255, ${0.55 * pulse})`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, gear.outerR + 8, 0, Math.PI * 2);
        ctx.stroke();

        // Countdown progress arc
        ctx.strokeStyle = "#7cf2ff";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, gear.outerR + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.stroke();
      }

      ctx.save();
      ctx.rotate(gear.angle);

      // Draw visually identifiable green SAFE GAP arcs between gear teeth
      for (let i = 0; i < gear.teeth; i += 1) {
        const gapStart = i * sector + toothArc * 0.5;
        const gapEnd = (i + 1) * sector - toothArc * 0.5;
        ctx.fillStyle = isFrozen ? "rgba(122, 247, 148, 0.8)" : "rgba(110, 224, 130, 0.42)";
        ctx.strokeStyle = isFrozen ? "#eaffef" : "rgba(182, 255, 194, 0.85)";
        ctx.lineWidth = isFrozen ? 2.5 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, gear.outerR - 2, gapStart, gapEnd);
        ctx.arc(0, 0, gear.innerR, gapEnd, gapStart, true);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Solid fast-spinning metallic gear teeth (tinted icy-slate when frozen)
      for (let i = 0; i < gear.teeth; i += 1) {
        const mid = i * sector;
        ctx.fillStyle = isFrozen ? "#4b6b78" : gameState.level >= 2 ? "#294754" : "#5c4a3c";
        ctx.strokeStyle = isFrozen ? "#b8f2ff" : gameState.level >= 2 ? "#72d7d0" : "#d9a959";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, gear.outerR, mid - toothArc * 0.5, mid + toothArc * 0.5);
        ctx.arc(0, 0, gear.innerR - 2, mid + toothArc * 0.5, mid - toothArc * 0.5, true);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Inner gear ring & hub
      ctx.fillStyle = isFrozen ? "#36505b" : "#463a30";
      ctx.beginPath();
      ctx.arc(0, 0, gear.innerR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isFrozen ? "#7cf2ff" : "#c99a3e";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = isFrozen ? "#9effc6" : gapOpen ? "#74e886" : "#f07167";
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      const safeAngle = gear.safeAngle === undefined ? Math.PI / 2 : gear.safeAngle;
      const markerRadius = gear.outerR + 6;
      ctx.save();
      ctx.translate(Math.cos(safeAngle) * markerRadius, Math.sin(safeAngle) * markerRadius);
      ctx.rotate(safeAngle + Math.PI / 2);
      ctx.fillStyle = gapOpen ? "#74e886" : "#ffd166";
      ctx.strokeStyle = gameState.level >= 2 ? "#10232f" : "#2b2924";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(-7, 5);
      ctx.lineTo(7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Clear crossing status indicator badge above gear hub
      ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      const badgeW = isFrozen ? 84 : 48;
      const badgeText = isFrozen ? (gapOpen ? "FROZEN • GAP" : "FROZEN") : (gapOpen ? "GAP" : "WAIT");
      ctx.fillStyle = isFrozen ? "rgba(22, 54, 66, 0.9)" : "rgba(35, 32, 28, 0.82)";
      ctx.beginPath();
      ctx.roundRect(-badgeW / 2, -gear.outerR - 22, badgeW, 17, 6);
      ctx.fill();
      ctx.fillStyle = isFrozen ? "#98f5ff" : gapOpen ? "#88f298" : "#ff9b93";
      ctx.fillText(badgeText, 0, -gear.outerR - 10);

      ctx.restore();

      const nearby = getNearbyInteractable();
      if (nearby && nearby.type === "gear" && nearby.item.id === gear.id && !isFrozen) {
        drawPromptBadge(gear.x, gear.y + gear.outerR + 27, gapOpen ? "[E] Freeze" : "Wait for gap");
      }
    }
  }

  function drawStrobeBeams() {
    for (const beam of gameState.strobeBeams) {
      const alpha = Math.max(0, beam.life / beam.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#fff6c2";
      ctx.lineWidth = 14 * alpha + 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(beam.fromX, beam.fromY);
      ctx.lineTo(beam.toX, beam.toY);
      ctx.stroke();

      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 5 * alpha + 2;
      ctx.stroke();

      // Impact flash ring on gear
      ctx.fillStyle = `rgba(255, 244, 180, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(beam.toX, beam.toY, 44 * (1.15 - alpha * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBranchKnots() {
    for (const knot of gameState.branchKnots) {
      if (knot.minLevel && gameState.level < knot.minLevel) continue;
      const isBumped = knot.bumpTimer > 0;
      const shakeX = isBumped ? Math.sin(gameState.time * 48) * 3.5 * (knot.bumpTimer / 0.45) : 0;

      ctx.save();
      ctx.translate(knot.x + shakeX, knot.y);

      // Warning ring when player bumps into the branch knot
      if (isBumped) {
        const alpha = Math.min(1, knot.bumpTimer * 2.4);
        ctx.strokeStyle = `rgba(240, 128, 96, ${alpha})`;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, knot.r + 7, knot.r * 0.72 + 6, -0.15, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Ground shadow
      ctx.fillStyle = "rgba(38, 46, 32, 0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 6, knot.r + 4, knot.r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Twisted woody knot body
      ctx.fillStyle = "#5c3f2b";
      ctx.beginPath();
      ctx.ellipse(0, 0, knot.r, knot.r * 0.68, -0.15, 0, Math.PI * 2);
      ctx.fill();

      // Bark swirl ridges
      ctx.strokeStyle = "#8a6142";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-2, -1, knot.r * 0.58, 0.2, Math.PI * 1.4);
      ctx.stroke();

      ctx.strokeStyle = "#3e2a1c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(3, 1, knot.r * 0.36, 0.8, Math.PI * 1.85);
      ctx.stroke();

      // Moss & tiny overgrown leaf sprouts
      ctx.fillStyle = "#5ca34e";
      ctx.beginPath();
      ctx.ellipse(-knot.r * 0.45, -knot.r * 0.25, 7, 4.5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(knot.r * 0.4, -knot.r * 0.2, 6, 4, 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#8fd471";
      ctx.beginPath();
      ctx.ellipse(-knot.r * 0.45, -knot.r * 0.35, 4.5, 2.5, -0.4, 0, Math.PI * 2);
      ctx.fill();

      // Tiny blossom accent
      ctx.fillStyle = "#f29cb0";
      ctx.beginPath();
      ctx.arc(knot.r * 0.48, -knot.r * 0.32, 2.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawGuideBanner() {
    if (gameState.mode !== "playing" || gameState.level >= 2) return;
    const { step, doneTimer } = gameState.guide;
    if (step === 3 && doneTimer <= 0) return;

    const messages = [
      "Step 1/4: Move with WASD / Arrows or click a stepping pad.",
      "Step 2/4: Approach a Shutter Disc and press E or click it to flash.",
      "Step 3/4: Flash when the green GAP aligns with the bottom marker to freeze the gear.",
      "Step 4/4: Nice! Watch for EMP warnings and navigate around branch knots.",
    ];
    const text = messages[step];
    const alpha = step === 3 ? Math.min(1, doneTimer * 0.9) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "600 13px 'Segoe UI', system-ui, sans-serif";
    const textW = ctx.measureText(text).width;
    const pillW = Math.min(gameState.width - 60, textW + 32);
    const pillX = (gameState.width - pillW) / 2;
    const pillY = 16;

    ctx.fillStyle = "rgba(43, 41, 36, 0.82)";
    ctx.strokeStyle = "rgba(255, 224, 130, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, 30, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#fff8e6";
    ctx.fillText(text, gameState.width / 2, pillY + 19.5);
    ctx.restore();
  }

  function drawLevelExit() {
    if (gameState.level !== 1) return;
    const goal = gameState.levelGoal;
    const unlocked = goal.gearFrozenOnce;
    const pulse = 0.65 + Math.sin(gameState.time * 5) * 0.25;

    ctx.save();
    ctx.translate(goal.x, goal.y);

    // Glowing exit pad ring
    ctx.fillStyle = unlocked ? `rgba(116, 232, 134, ${0.32 * pulse})` : "rgba(215, 195, 145, 0.22)";
    ctx.beginPath();
    ctx.ellipse(0, 6, goal.radius, goal.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = unlocked ? "#88f298" : "rgba(235, 200, 120, 0.7)";
    ctx.lineWidth = unlocked ? 3 : 2;
    ctx.beginPath();
    ctx.ellipse(0, 6, goal.radius, goal.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Miniature gate posts (torii-inspired exit marker)
    ctx.strokeStyle = unlocked ? "#5ed975" : "#a8825a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(-14, -22);
    ctx.moveTo(14, 4);
    ctx.lineTo(14, -22);
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, -22);
    ctx.lineTo(20, -22);
    ctx.stroke();

    ctx.restore();

    drawPromptBadge(goal.x, goal.y - 36, unlocked ? "EXIT OPEN" : "EXIT");
  }

  function drawForestExit() {
    if (gameState.level !== 2) return;
    const { exit } = gameState.level2Mission;
    const unlocked = isForestMissionReady();
    const pulse = 0.6 + Math.sin(gameState.time * 4.5) * 0.25;
    const glow = unlocked ? "#74ffd0" : "#438c88";

    ctx.save();
    ctx.translate(exit.x, exit.y);
    ctx.shadowColor = glow;
    ctx.shadowBlur = unlocked ? 22 : 12;
    ctx.fillStyle = unlocked
      ? `rgba(94, 255, 202, ${0.22 + pulse * 0.18})`
      : "rgba(60, 145, 145, 0.16)";
    ctx.beginPath();
    ctx.ellipse(0, 7, 29, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = glow;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -2, 20, Math.PI, Math.PI * 2);
    ctx.lineTo(20, 7);
    ctx.moveTo(-20, -2);
    ctx.lineTo(-20, 7);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = unlocked ? "#c4ffe9" : "#75c9bd";
    ctx.beginPath();
    ctx.arc(0, -2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawPromptBadge(exit.x, exit.y - 34, unlocked ? "FOREST EXIT OPEN" : "EXIT SEALED");
  }

  function drawForestMission() {
    if (gameState.level !== 2 || !gameState.level2Mission.started) return;
    const mission = gameState.level2Mission;
    const rows = [
      [`GEARS WEST/HEART/EAST ${mission.frozenGearIds.length}/${mission.requiredGearIds.length}`, mission.frozenGearIds.length === mission.requiredGearIds.length],
      [`SWITCHES WEST + EAST ${mission.activatedSwitchIds.length}/${mission.requiredSwitchIds.length}`, mission.activatedSwitchIds.length === mission.requiredSwitchIds.length],
      [`BRIDGES ${mission.crossedPlatformIds.length}/${gameState.movingPlatforms.length}`, mission.crossedPlatformIds.length === gameState.movingPlatforms.length],
      [`VINES AVOIDED ${mission.avoidedVineIds.length}/${gameState.swingingVines.length}`, mission.avoidedVineIds.length === gameState.swingingVines.length],
      [isForestMissionReady() ? "EXIT: OPEN" : "EXIT: SEALED", isForestMissionReady()],
    ];

    ctx.save();
    ctx.fillStyle = "rgba(5, 18, 28, 0.88)";
    ctx.strokeStyle = "rgba(100, 235, 205, 0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(16, 16, 202, 146, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#9effde";
    ctx.fillText("FOREST SEAL", 29, 37);
    ctx.font = "600 9px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#bdd2d5";
    ctx.fillText("Watch the docks; board as platforms arrive", 29, 51);
    ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
    for (let i = 0; i < rows.length; i += 1) {
      const y = 67 + i * 16;
      ctx.fillStyle = rows[i][1] ? "#92f2bd" : "#bdd2d5";
      ctx.fillText(`${rows[i][1] ? "OK" : "--"}  ${rows[i][0]}`, 29, y);
    }
    ctx.restore();
  }

  function render() {
    const { width, height } = gameState;
    ctx.clearRect(0, 0, width, height);

    if (gameState.level >= 2) {
      drawForestSky(width, height);
      drawForestPlatforms(width, height);
      drawForestGearLinks();
      drawSwingingVines();
    } else {
      drawSkyAndHills(width, height);
      drawTerrace(width, height);
    }
    drawLevelExit();
    drawForestExit();
    drawBranchKnots();
    drawTerraceGears();
    drawStrobeBeams();
    drawTerraceInteractables();
    if (gameState.level >= 2) {
      drawForestMotes();
    } else {
      drawBonsai(width, height);
    }
    drawPlayer();
    drawStroboscope(width, height);
    drawPetals();
    drawGuideBanner();
    drawForestMission();
  }

  function loop(timestamp) {
    if (!gameState.lastTimestamp) {
      gameState.lastTimestamp = timestamp;
    }
    const rawDt = (timestamp - gameState.lastTimestamp) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    gameState.lastTimestamp = timestamp;

    update(dt);
    render();

    gameState.rafId = window.requestAnimationFrame(loop);
  }

  function init() {
    resizeCanvas();
    gameState.petals = createPetals(18);
    syncHUD();
    syncOverlay();

    window.addEventListener("resize", resizeCanvas);

    canvas.addEventListener("pointermove", (event) => {
      gameState.hoverPos = getCanvasPoint(event);
    });

    canvas.addEventListener("pointerdown", (event) => {
      if (gameState.mode !== "playing") return;
      const pt = getCanvasPoint(event);

      // Click directly on a shutter disc to interact (or walk closer if far)
      for (const disc of gameState.shutterDiscs) {
        if (Math.hypot(pt.x - disc.x, pt.y - disc.y) <= disc.radius + 10) {
          if (Math.hypot(gameState.player.x - disc.x, gameState.player.y - disc.y) < 88) {
            interactWithTarget({ type: "disc", item: disc });
          } else {
            gameState.player.targetX = disc.x;
            gameState.player.targetY = Math.min(gameState.player.bounds.maxY, disc.y + 42);
          }
          return;
        }
      }

      // Click directly on a switch to interact (or walk closer if far)
      for (const sw of gameState.switches) {
        if (Math.hypot(pt.x - sw.x, pt.y - sw.y) <= 24) {
          if (Math.hypot(gameState.player.x - sw.x, gameState.player.y - sw.y) < 88) {
            interactWithTarget({ type: "switch", item: sw });
          } else {
            gameState.player.targetX = sw.x;
            gameState.player.targetY = Math.min(gameState.player.bounds.maxY, sw.y + 20);
          }
          return;
        }
      }

      if (gameState.level >= 2) {
        for (const gear of gameState.gears) {
          if (gear.minLevel && gameState.level < gear.minLevel) continue;
          if (Math.hypot(pt.x - gear.x, pt.y - gear.y) > gear.outerR + 10) continue;
          if (Math.hypot(gameState.player.x - gear.x, gameState.player.y - gear.y) < 82) {
            interactWithTarget({ type: "gear", item: gear });
          } else {
            const approachOffset = gear.outerR + 22;
            gameState.player.targetX = Math.max(
              gameState.player.bounds.minX,
              Math.min(
                gameState.player.bounds.maxX,
                gear.x + (gameState.player.x < gear.x ? -approachOffset : approachOffset)
              )
            );
            gameState.player.targetY = Math.max(
              gameState.player.bounds.minY,
              Math.min(gameState.player.bounds.maxY, gear.y)
            );
          }
          return;
        }
      }

      // Click a designated terrace node to move smoothly to it
      for (const node of gameState.nodes) {
        if (Math.hypot(pt.x - node.x, pt.y - node.y) <= 30) {
          gameState.player.targetX = node.x;
          gameState.player.targetY = node.y;
          return;
        }
      }

      // Otherwise trigger the stroboscope pulse
      triggerPulse();
    });

    overlay.btnStart.addEventListener("click", () => {
      if (gameState.mode === "paused") {
        togglePause();
      } else if (gameState.mode === "levelclear") {
        const nextLevel = gameState.level + 1;
        if (nextLevel > gameState.unlockedLevel) return;
        gameState.level = nextLevel;
        gameState.mode = "playing";
        gameState.gearStatus = "Sweeping";
        gameState.gearStateKey = "sweeping";
        gameState.lastTimestamp = performance.now();
        syncHUD();
        syncOverlay();
      } else {
        resetState("playing");
      }
    });

    overlay.btnReset.addEventListener("click", () => resetState("playing"));
    overlay.btnPause.addEventListener("click", togglePause);
    overlay.btnRestart.addEventListener("click", () => resetState("playing"));

    window.addEventListener("keydown", (event) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") gameState.keys.left = true;
      if (event.code === "ArrowRight" || event.code === "KeyD") gameState.keys.right = true;
      if (event.code === "ArrowUp" || event.code === "KeyW") gameState.keys.up = true;
      if (event.code === "ArrowDown" || event.code === "KeyS") gameState.keys.down = true;

      if (event.code === "KeyE" || event.code === "Enter") {
        const target = getNearbyInteractable();
        if (target) {
          interactWithTarget(target);
        }
      } else if (event.code === "Space") {
        event.preventDefault();
        if (gameState.mode === "playing") {
          triggerPulse();
        } else if (gameState.mode === "title" || gameState.mode === "gameover") {
          resetState("playing");
        }
      } else if (event.code === "KeyP") {
        togglePause();
      } else if (event.code === "KeyR") {
        resetState("playing");
      }
    });

    window.addEventListener("keyup", (event) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") gameState.keys.left = false;
      if (event.code === "ArrowRight" || event.code === "KeyD") gameState.keys.right = false;
      if (event.code === "ArrowUp" || event.code === "KeyW") gameState.keys.up = false;
      if (event.code === "ArrowDown" || event.code === "KeyS") gameState.keys.down = false;
    });

    gameState.lastTimestamp = performance.now();
    gameState.rafId = window.requestAnimationFrame(loop);
  }

  init();
})();