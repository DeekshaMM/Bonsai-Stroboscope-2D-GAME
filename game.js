(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = {
    level: document.getElementById("hud-level"),
    score: document.getElementById("hud-score"),
    gear: document.getElementById("hud-gear"),
    gearCard: document.getElementById("hud-gear-card"),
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
      bounds: { minX: 168, maxX: 792, minY: 368, maxY: 458 },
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
    gameState.ripples = [];
    gameState.petals = createPetals(18);

    syncHUD();
    syncOverlay();
  }

  function syncHUD() {
    hud.level.textContent = String(gameState.level);
    hud.score.textContent = String(gameState.score);
    hud.gear.textContent = gameState.gearStatus;
    hud.gearCard.dataset.status = gameState.gearStateKey;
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
      gameState.level = 1 + Math.floor(gameState.score / 500);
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
      gameState.level = 1 + Math.floor(gameState.score / 500);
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

  function update(dt) {
    gameState.time += dt;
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

    if (gameState.mode !== "playing") return;

    // Smooth controllable garden caretaker movement
    const { player, keys } = gameState;
    let inputX = 0;
    let inputY = 0;
    if (keys.left) inputX -= 1;
    if (keys.right) inputX += 1;
    if (keys.up) inputY -= 1;
    if (keys.down) inputY += 1;

    if (inputX !== 0 && inputY !== 0) {
      const inv = 1 / Math.SQRT2;
      inputX *= inv;
      inputY *= inv;
    }

    const targetVx = inputX * player.speed;
    const targetVy = inputY * player.speed * 0.72;
    const smoothing = 1 - Math.exp(-12 * dt);

    player.vx += (targetVx - player.vx) * smoothing;
    player.vy += (targetVy - player.vy) * smoothing;

    player.x = Math.min(player.bounds.maxX, Math.max(player.bounds.minX, player.x + player.vx * dt));
    player.y = Math.min(player.bounds.maxY, Math.max(player.bounds.minY, player.y + player.vy * dt));

    const speedMag = Math.hypot(player.vx, player.vy);
    player.isMoving = speedMag > 14;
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

  function render() {
    const { width, height } = gameState;
    ctx.clearRect(0, 0, width, height);

    drawSkyAndHills(width, height);
    drawTerrace(width, height);
    drawBonsai(width, height);
    drawPlayer();
    drawStroboscope(width, height);
    drawPetals();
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

    canvas.addEventListener("pointerdown", () => {
      if (gameState.mode === "playing") {
        triggerPulse();
      }
    });

    overlay.btnStart.addEventListener("click", () => {
      if (gameState.mode === "paused") {
        togglePause();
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

      if (event.code === "Space") {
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
