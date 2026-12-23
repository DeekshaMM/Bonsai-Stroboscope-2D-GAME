(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hud = {
    score: document.getElementById("hud-score"),
    combo: document.getElementById("hud-combo"),
    hz: document.getElementById("hud-hz"),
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

    score: 0,
    bestScore: 0,
    combo: 0,
    lives: 3,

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
    gameState.score = 0;
    gameState.combo = 0;
    gameState.lives = 3;

    gameState.strobe.phase = 0;
    gameState.strobe.frequencyHz = 0.9;
    gameState.strobe.flashAlpha = 0;
    gameState.strobe.lastJudgment = "";
    gameState.strobe.judgmentTimer = 0;

    gameState.bonsai.potGlow = 0;
    gameState.ripples = [];
    gameState.petals = createPetals(18);

    syncHUD();
    syncOverlay();
  }

  function syncHUD() {
    hud.score.textContent = String(gameState.score);
    hud.combo.textContent = `${gameState.combo}x`;
    hud.hz.textContent = `${gameState.strobe.frequencyHz.toFixed(1)} Hz`;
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
      gameState.bestScore = Math.max(gameState.bestScore, gameState.score);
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
      strobe.lastJudgment = "Out of Phase";
      strobe.judgmentColor = "#a8524a";
      strobe.judgmentTimer = 0.7;
      spawnRipple("#a8524a", 1.4);

      if (gameState.lives <= 0) {
        gameState.mode = "gameover";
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
      syncHUD();
      syncOverlay();
    } else if (gameState.mode === "paused") {
      gameState.mode = "playing";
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

    // Advance stroboscope sweep
    strobe.phase += strobe.frequencyHz * dt * 0.65;
    if (strobe.phase > 1) {
      strobe.phase -= 1;
      gameState.combo = 0;
      syncHUD();
    }
  }

  function drawSkyAndHills(w, h) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#f5efe2");
    sky.addColorStop(0.58, "#e8e1d1");
    sky.addColorStop(1, "#d8cfbc");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm sun disc
    const sunGrad = ctx.createRadialGradient(w * 0.78, h * 0.22, 12, w * 0.78, h * 0.22, 160);
    sunGrad.addColorStop(0, "rgba(255, 248, 224, 0.95)");
    sunGrad.addColorStop(0.5, "rgba(255, 241, 200, 0.35)");
    sunGrad.addColorStop(1, "rgba(255, 241, 200, 0)");
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);

    // Distant misty hills
    ctx.fillStyle = "rgba(130, 145, 124, 0.22)";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.22, h * 0.56, w * 0.48, h * 0.68);
    ctx.quadraticCurveTo(w * 0.74, h * 0.5, w, h * 0.66);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(104, 122, 98, 0.2)";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.78);
    ctx.quadraticCurveTo(w * 0.3, h * 0.66, w * 0.6, h * 0.74);
    ctx.quadraticCurveTo(w * 0.82, h * 0.62, w, h * 0.72);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  }

  function drawTerrace(w, h) {
    // Wooden railing behind terrace
    ctx.strokeStyle = "rgba(96, 72, 52, 0.28)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.69);
    ctx.lineTo(w, h * 0.69);
    ctx.stroke();

    ctx.lineWidth = 3;
    for (let x = 40; x < w; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.69);
      ctx.lineTo(x, h * 0.8);
      ctx.stroke();
    }

    // Stone terrace deck
    const deck = ctx.createLinearGradient(0, h * 0.77, 0, h);
    deck.addColorStop(0, "#b9b3a4");
    deck.addColorStop(0.25, "#a7a091");
    deck.addColorStop(1, "#857f72");
    ctx.fillStyle = deck;
    ctx.fillRect(0, h * 0.77, w, h * 0.23);

    // Subtle stone ledge highlight
    ctx.fillStyle = "rgba(255, 250, 238, 0.35)";
    ctx.fillRect(0, h * 0.77, w, 4);

    // Low mossy stepping stone accents
    ctx.fillStyle = "rgba(92, 122, 82, 0.35)";
    ctx.beginPath();
    ctx.ellipse(w * 0.2, h * 0.86, 48, 12, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.8, h * 0.87, 56, 13, 0, 0, Math.PI * 2);
    ctx.fill();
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

  function render() {
    const { width, height } = gameState;
    ctx.clearRect(0, 0, width, height);

    drawSkyAndHills(width, height);
    drawTerrace(width, height);
    drawBonsai(width, height);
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

    gameState.lastTimestamp = performance.now();
    gameState.rafId = window.requestAnimationFrame(loop);
  }

  init();
})();
