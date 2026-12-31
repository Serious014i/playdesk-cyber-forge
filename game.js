(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const crEl = document.getElementById("crVal");
  const cpsEl = document.getElementById("cpsVal");
  const tierEl = document.getElementById("tierVal");
  const adBtn = document.getElementById("adBtn");
  const muteBtn = document.getElementById("muteBtn");
  const shopBar = document.getElementById("shopBar");

  const THUMB_MODE = new URLSearchParams(location.search).get("thumb") === "1";
  let W = 1280, H = 720, dpr = 1;
  let credits = 0, boostTimer = 0, muted = false, audioCtx = null, strikeAnim = 0;
  let sparks = [], pops = [];

  const rigs = [
    { name: "Plasma Hammer", baseCost: 15, count: 1, click: 3, cps: 0, color: "#fb923c" },
    { name: "Laser Anvil", baseCost: 50, count: 0, click: 0, cps: 6, color: "#38bdf8" },
    { name: "Nano Smelter", baseCost: 220, count: 0, click: 0, cps: 26, color: "#a855f7" },
    { name: "Quantum Press", baseCost: 960, count: 0, click: 0, cps: 110, color: "#34d399" },
    { name: "Star Core Kiln", baseCost: 4200, count: 0, click: 0, cps: 480, color: "#facc15" }
  ];

  try {
    const s = JSON.parse(localStorage.getItem("cyber_forge_save") || "null");
    if (s && typeof s.credits === "number") {
      credits = s.credits;
      if (Array.isArray(s.counts)) s.counts.forEach((c, i) => { if (rigs[i]) rigs[i].count = c; });
    }
  } catch (_) {}

  function saveState() {
    try { localStorage.setItem("cyber_forge_save", JSON.stringify({ credits, counts: rigs.map((r) => r.count) })); } catch (_) {}
  }

  function initAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function sfx(type) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.connect(g); g.connect(audioCtx.destination);
    osc.type = type === "buy" ? "sine" : "triangle";
    osc.frequency.setValueAtTime(type === "buy" ? 620 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(type === "buy" ? 960 : 780, now + 0.08);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.start(now); osc.stop(now + 0.11);
  }

  function fmt(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(Math.floor(n));
  }
  function getCost(r) { return Math.floor(r.baseCost * Math.pow(1.28, r.count)); }
  function getCps() {
    let s = 0;
    for (const r of rigs) s += r.cps * r.count;
    return s * (boostTimer > 0 ? 2 : 1);
  }
  function getClick() { return (2 + rigs[0].count * 3) * (boostTimer > 0 ? 2 : 1); }

  const nodes = [];
  function buildShop() {
    shopBar.textContent = "";
    nodes.length = 0;
    rigs.forEach((r) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "upgrade-btn";
      const nm = document.createElement("div"); nm.className = "u-name";
      const mt = document.createElement("div"); mt.className = "u-meta";
      btn.appendChild(nm); btn.appendChild(mt);
      btn.addEventListener("click", () => {
        initAudio();
        const cost = getCost(r);
        if (credits >= cost) { credits -= cost; r.count++; sfx("buy"); saveState(); syncHud(); }
      });
      shopBar.appendChild(btn);
      nodes.push({ btn, nm, mt, r });
    });
  }

  function syncHud() {
    crEl.textContent = fmt(credits);
    cpsEl.textContent = fmt(getCps()) + "/s";
    const total = rigs.reduce((a, b) => a + b.count, 0);
    tierEl.textContent = "MK-" + Math.max(1, Math.floor(total / 3) + 1);
    nodes.forEach(({ btn, nm, mt, r }) => {
      const cost = getCost(r);
      nm.textContent = r.name + " (" + r.count + ")";
      mt.textContent = fmt(cost) + " CR | " + (r.cps > 0 ? "+" + r.cps + "/s" : "+3/hit");
      btn.classList.toggle("ready", credits >= cost);
      btn.classList.toggle("disabled", credits < cost);
    });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth || 1280;
    H = canvas.clientHeight || window.innerHeight || 720;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnSparks(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 90 + Math.random() * 200;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5, color: Math.random() < 0.5 ? "#fde047" : "#fb923c" });
    }
  }

  let saveTick = 0;
  function update(dt) {
    if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
    credits += getCps() * dt;
    if (strikeAnim > 0) strikeAnim = Math.max(0, strikeAnim - dt * 5);

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      pops[i].y -= 45 * dt; pops[i].life -= dt;
      if (pops[i].life <= 0) pops.splice(i, 1);
    }
    saveTick += dt;
    if (saveTick >= 3) { saveTick = 0; saveState(); }
    syncHud();
  }

  function render() {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    bg.addColorStop(0, "#3b1224");
    bg.addColorStop(1, "#100710");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cx = W * 0.5, cy = H * 0.48;
    const sc = 1 + strikeAnim * 0.1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    ctx.fillStyle = "#334155";
    ctx.beginPath(); ctx.roundRect(-90, 22, 180, 44, 10); ctx.fill();
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-55, 66, 110, 34);

    ctx.fillStyle = "#f97316";
    ctx.beginPath(); ctx.moveTo(-80, 12); ctx.lineTo(80, 12); ctx.lineTo(108, 0); ctx.lineTo(80, -12); ctx.lineTo(-80, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#fde047"; ctx.lineWidth = 3; ctx.stroke();

    ctx.fillStyle = "#f8fafc";
    ctx.font = "800 15px system-ui"; ctx.textAlign = "center";
    ctx.fillText("TAP ANVIL TO FORGE", 0, 126);
    ctx.restore();

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const p of pops) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = "#fde047";
      ctx.font = "800 22px system-ui"; ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  canvas.addEventListener("pointerdown", (e) => {
    initAudio();
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const gain = getClick();
    credits += gain;
    strikeAnim = 1;
    spawnSparks(x, y, 12);
    pops.push({ x, y: y - 16, text: "+" + fmt(gain) + " CR", life: 0.85 });
    sfx("hit");
    syncHud();
  });

  adBtn.addEventListener("click", () => {
    const go = () => { boostTimer = 30; sfx("buy"); syncHud(); };
    if (window.PlayDeskAds) window.PlayDeskAds.requestRewarded(go, go); else go();
  });
  muteBtn.addEventListener("click", () => { muted = !muted; muteBtn.textContent = muted ? "MUTE" : "SFX"; });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!THUMB_MODE) update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resize);
  resize();
  buildShop();

  if (THUMB_MODE) {
    credits = 9640; boostTimer = 25;
    rigs[0].count = 7; rigs[1].count = 6; rigs[2].count = 4; rigs[3].count = 2; rigs[4].count = 1;
    spawnSparks(W * 0.5, H * 0.48, 28);
    pops = [{ x: W * 0.5, y: H * 0.34, text: "+46 CR", life: 1 }];
    syncHud();
  }

  requestAnimationFrame(loop);
})();
