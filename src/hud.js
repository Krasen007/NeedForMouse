import * as THREE from "three";
import { CIRCUIT_LENGTH, roadPoint, getActiveMapConfig, ROAD } from "./road.js";
import { COLORS, HUD_COLORS } from "./palette.js";

const METERS_TO_KMH = 3.6;
const METERS_TO_KM = 0.001;

export function formatOrdinal(pos) {
  const n = Math.max(1, Math.floor(pos));
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

export function formatOdometer(meters) {
  const m = Number.isFinite(meters) && meters > 0 ? meters : 0;
  const km = m * METERS_TO_KM;
  return `${km.toFixed(1).padStart(6, "0")} KM`;
}

export function computeHeatLevel(combo, shortcutActive = false, turboActive = false) {
  const safeCombo = Number.isFinite(combo) ? Math.max(0, combo) : 0;
  return Math.min(
    5,
    Math.floor(safeCombo / 2) + (shortcutActive || turboActive ? 1 : 0),
  );
}

export function speedToGearAndRpm(speedMps) {
  const kmh = Math.max(
    0,
    (Number.isFinite(speedMps) ? speedMps : 0) * METERS_TO_KMH,
  );
  const thresholds = [0, 42, 76, 108, 142, 178, 225];
  let gear = 1;
  for (let i = 1; i < thresholds.length; i++) {
    if (kmh >= thresholds[i]) gear = Math.min(6, i + 1);
  }
  const lo = thresholds[gear - 1];
  const hi = thresholds[gear] || 225;
  const frac = Math.min(1, Math.max(0, (kmh - lo) / Math.max(1, hi - lo)));
  // Keep RPM in lively 3.2..9.4k band while cruising
  const rpm = kmh < 1 ? 0.9 : 3.2 + frac * 5.8;
  return { kmh: Math.round(kmh), gear, rpm };
}

export function computeStandings(playerS, racers = []) {
  const ps = Number.isFinite(playerS) ? playerS : 0;
  const entries = [
    { name: "You", s: ps, isPlayer: true },
    ...racers.map((r) => ({
      name: r.name || "Racer",
      s: Number.isFinite(r.s) ? r.s : 0,
      isPlayer: false,
    })),
  ];
  entries.sort((a, b) => b.s - a.s);
  const playerRank = entries.findIndex((e) => e.isPlayer) + 1;
  return {
    playerRank,
    entries: entries.map((e, idx) => {
      const diffMeters = Math.round(e.s - ps);
      return {
        rank: idx + 1,
        name: e.name,
        isPlayer: e.isPlayer,
        gapText: e.isPlayer
          ? ""
          : `${diffMeters >= 0 ? "+" : "-"} ${Math.abs(diffMeters)} M`,
      };
    }),
  };
}

export function sampleTrackLoop(samples = 128) {
  const pt = new THREE.Vector3();
  const main = [];
  for (let i = 0; i < samples; i++) {
    const s = (i / samples) * CIRCUIT_LENGTH;
    roadPoint(s, 0, pt);
    main.push({ x: pt.x, z: pt.z });
  }
  const map = getActiveMapConfig();
  const branches = (map?.branches || []).map((b) => {
    const pts = [];
    const steps = 16;
    const start = b.center - b.len * 0.5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const s = start + t * b.len;
      const env = Math.sin(t * Math.PI);
      const off = b.side * (ROAD.driveHalf + env * 2.4);
      roadPoint(s, off, pt);
      pts.push({ x: pt.x, z: pt.z });
    }
    return pts;
  });
  return { main, branches, seed: map?.seed ?? 1 };
}

export function renderMinimap(ctx, size, track, player, racers = []) {
  if (!ctx || !track?.main?.length) return;
  const r = size * 0.5;
  const scale = 0.42; // world metres -> minimap pixels
  const px = Number.isFinite(player?.x) ? player.x : 0;
  const pz = Number.isFinite(player?.z) ? player.z : 0;
  const yaw = Number.isFinite(player?.yaw) ? player.yaw : 0;

  // Player forward in world is (-sin(yaw), -cos(yaw)); rotate so forward is -Y (up) on canvas
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const toMap = (wx, wz) => {
    const dx = wx - px;
    const dz = wz - pz;
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    return [r + rx * scale, r + rz * scale];
  };

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(r, r, r - 3, 0, Math.PI * 2);
  ctx.clip();

  // Dark radar fill
  ctx.fillStyle = HUD_COLORS.radarFill;
  ctx.fillRect(0, 0, size, size);

  // Subtle rotating city street-grid lines
  ctx.strokeStyle = HUD_COLORS.radarGrid;
  ctx.lineWidth = 1;
  const gridStep = 40;
  const gx0 = Math.floor((px - 220) / gridStep) * gridStep;
  const gz0 = Math.floor((pz - 220) / gridStep) * gridStep;
  for (let gx = gx0; gx <= px + 220; gx += gridStep) {
    const [x1, y1] = toMap(gx, pz - 220);
    const [x2, y2] = toMap(gx, pz + 220);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  for (let gz = gz0; gz <= pz + 220; gz += gridStep) {
    const [x1, y1] = toMap(px - 220, gz);
    const [x2, y2] = toMap(px + 220, gz);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Main procedural circuit loop (outer dark casing + bright NFS lime-yellow route)
  const drawPath = (pts, closed, stroke, width) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [mx, my] = toMap(pts[i].x, pts[i].z);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    if (closed) ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  };

  drawPath(track.main, true, HUD_COLORS.routeCasing, 8);
  drawPath(track.main, true, COLORS.lime, 4.5);

  // Shortcut branches in cyan
  for (const br of track.branches || []) {
    drawPath(br, false, COLORS.cyan, 3);
  }

  // Start/Finish line + checkpoint markers on the procedural loop
  const sf = track.main[0];
  const sfNext = track.main[1] || sf;
  if (sf) {
    const [sx, sy] = toMap(sf.x, sf.z);
    const [nx, ny] = toMap(sfNext.x, sfNext.z);
    const ang = Math.atan2(ny - sy, nx - sx) + Math.PI / 2;
    ctx.strokeStyle = COLORS.white;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(ang) * 6, sy - Math.sin(ang) * 6);
    ctx.lineTo(sx + Math.cos(ang) * 6, sy + Math.sin(ang) * 6);
    ctx.stroke();
  }
  for (const frac of [0.25, 0.5, 0.75]) {
    const cp = track.main[Math.floor(frac * track.main.length)];
    if (!cp) continue;
    const [cx, cy] = toMap(cp.x, cp.z);
    ctx.fillStyle = COLORS.cyan;
    ctx.strokeStyle = HUD_COLORS.checkpointOutline;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Rival racer markers
  const pt = new THREE.Vector3();
  for (const racer of racers) {
    roadPoint(racer.s, racer.lane || 0, pt);
    const [rx, ry] = toMap(pt.x, pt.z);
    ctx.fillStyle = COLORS.white;
    ctx.strokeStyle = HUD_COLORS.checkpointOutline;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Player arrow at center pointing up
  ctx.fillStyle = COLORS.cyan;
  ctx.strokeStyle = COLORS.white;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(r, r - 9);
  ctx.lineTo(r + 6.5, r + 6);
  ctx.lineTo(r, r + 3);
  ctx.lineTo(r - 6.5, r + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();

  // Outer radar ring
  ctx.strokeStyle = HUD_COLORS.outerRing;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(r, r, r - 3, 0, Math.PI * 2);
  ctx.stroke();
}

export function renderTachometer(ctx, size, rpm, boost = 0.88, fx = {}) {
  if (!ctx) return;
  const cx = size * 0.54;
  const cy = size * 0.52;
  const radius = size * 0.36;
  const startAngle = Math.PI * 0.75; // 135 deg
  const endAngle = Math.PI * 2.15; // 387 deg
  const span = endAngle - startAngle;
  const fxActive = !!fx.active;
  const fxTime = Number.isFinite(fx.time) ? fx.time : 0;
  const pulse = fxActive ? 0.5 + 0.5 * Math.sin(fxTime * 14) : 0;

  ctx.clearRect(0, 0, size, size);

  // Inner dark dial backing
  ctx.fillStyle = HUD_COLORS.tachometerFill;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Outer glowing cyan arc (0..7k) + redline arc (7..10k)
  const redSplit = startAngle + span * 0.72;
  ctx.lineCap = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = HUD_COLORS.tachometerCyan;
  ctx.shadowColor = HUD_COLORS.tachometerCyan;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 6, startAngle, redSplit);
  ctx.stroke();

  ctx.strokeStyle = HUD_COLORS.tachometerRed;
  ctx.shadowColor = HUD_COLORS.tachometerRed;
  ctx.shadowBlur = fxActive ? 14 + 12 * pulse : 0;
  ctx.lineWidth = fxActive ? 8.5 : 7;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 6, redSplit + 0.05, endAngle);
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.shadowBlur = 0;

  // Left-side nitrous boost arc
  const nStart = Math.PI * 0.82;
  const nEnd = Math.PI * 1.18;
  ctx.lineWidth = 4;
  ctx.strokeStyle = HUD_COLORS.boostTrack;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 18, nStart, nEnd);
  ctx.stroke();

  ctx.strokeStyle = HUD_COLORS.boostFill;
  ctx.beginPath();
  ctx.arc(
    cx,
    cy,
    radius + 18,
    nStart,
    nStart + (nEnd - nStart) * Math.min(1, Math.max(0, boost)),
  );
  ctx.stroke();

  // Nitrous bottle icon beneath the boost arc
  ctx.save();
  ctx.translate(cx - radius * 0.66, cy + radius * 0.74);
  ctx.rotate(-0.2);
  ctx.fillStyle = HUD_COLORS.boostTrack;
  ctx.strokeStyle = HUD_COLORS.boostFill;
  ctx.lineWidth = 1.6;
  ctx.fillRect(-6, -2, 12, 18);
  ctx.strokeRect(-6, -2, 12, 18);
  ctx.fillRect(-2, -8, 4, 6);
  ctx.fillStyle = HUD_COLORS.boostFill;
  ctx.fillRect(-4, 2, 8, 11);
  ctx.restore();

  // RPM Ticks 0..10
  ctx.font = 'bold 10px "Segoe UI", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const a = startAngle + t * span;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rOuter = radius - 3;
    const rInner = radius - 10;
    ctx.strokeStyle = i >= 8 ? HUD_COLORS.tickRed : HUD_COLORS.tickNeutral;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + ca * rInner, cy + sa * rInner);
    ctx.lineTo(cx + ca * rOuter, cy + sa * rOuter);
    ctx.stroke();

    const rNum = radius - 19;
    ctx.fillStyle = i >= 8 ? HUD_COLORS.numberRed : HUD_COLORS.numberNeutral;
    ctx.fillText(String(i), cx + ca * rNum, cy + sa * rNum);
  }

  // Animated RPM needle
  const rpmFrac = Math.min(
    1,
    Math.max(0, (Number.isFinite(rpm) ? rpm : 0) / 10),
  );
  const needleAngle = startAngle + rpmFrac * span;
  ctx.strokeStyle = HUD_COLORS.needle;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(
    cx + Math.cos(needleAngle) * (radius - 6),
    cy + Math.sin(needleAngle) * (radius - 6),
  );
  ctx.stroke();

  // Glowing needle cap
  ctx.fillStyle = HUD_COLORS.tachometerCyan;
  ctx.shadowColor = HUD_COLORS.tachometerCyan;
  ctx.shadowBlur = fxActive ? 12 + 6 * pulse : 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function createNfsHud() {
  const posEl = document.getElementById("nfs-pos");
  const standingsEl = document.getElementById("nfs-standings");
  const timeEl = document.getElementById("nfs-time");
  const lapEl = document.getElementById("nfs-lap");
  const progressEl = document.getElementById("nfs-progress");
  const minimapCanvas = document.getElementById("minimap-canvas");
  const tachoCanvas = document.getElementById("tacho-canvas");
  const speedEl = document.getElementById("speed-val");
  const gearEl = document.getElementById("gear-val");
  const odoEl = document.getElementById("odo-val");
  const heatEl = document.getElementById("nfs-heat");
  const heatFlames = document.querySelectorAll("#nfs-heat .heat-flame");

  const miniCtx = minimapCanvas?.getContext?.("2d") || null;
  const tachoCtx = tachoCanvas?.getContext?.("2d") || null;

  let track = sampleTrackLoop(128);
  let lastSeed = track.seed;
  let displaySpeed = null;

  function invalidateTrack() {
    track = sampleTrackLoop(128);
    lastSeed = track.seed;
  }

  function update({
    playerS = 0,
    playerX = 0,
    playerZ = 0,
    playerYaw = 0,
    speed = 0,
    dt = 1 / 60,
    totalDistance = 0,
    raceTime = 0,
    lap = 1,
    targetLaps = 1,
    racers = [],
    shortcutActive = false,
    combo = 0,
    turboActive = false,
  } = {}) {
    const activeSeed = getActiveMapConfig()?.seed ?? 1;
    if (activeSeed !== lastSeed) invalidateTrack();

    const rawSpeed = Number.isFinite(speed) ? speed : 0;
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
    if (displaySpeed === null) displaySpeed = rawSpeed;
    else
      displaySpeed += (rawSpeed - displaySpeed) * (1 - Math.exp(-safeDt * 2.2));

    // Standings & position
    const standings = computeStandings(playerS, racers);
    if (posEl) posEl.textContent = formatOrdinal(standings.playerRank);
    if (standingsEl) {
      standingsEl.innerHTML = standings.entries
        .map(
          (e) =>
            `<div class="lb-row${e.isPlayer ? " is-player" : ""}">` +
            `<span class="lb-rank">${e.rank}</span>` +
            `<span class="lb-name">${e.name}</span>` +
            `<span class="lb-gap">${e.gapText}</span>` +
            `</div>`,
        )
        .join("");
    }

    // Top-right timer, lap, progress
    if (timeEl)
      timeEl.textContent = (Number.isFinite(raceTime) ? raceTime : 0).toFixed(
        2,
      );
    if (lapEl)
      lapEl.textContent = `${Math.min(targetLaps, Math.max(1, lap))}/${targetLaps}`;
    const safeCombo = Number.isFinite(combo) ? Math.max(0, combo) : 0;
    const heatLevel = computeHeatLevel(safeCombo, shortcutActive, turboActive);
    if (heatEl) heatEl.classList.toggle("is-hot", heatLevel >= 4);
    for (let i = 0; i < heatFlames.length; i++) {
      heatFlames[i].classList.toggle("is-active", i < heatLevel);
    }
    const pct = Math.min(
      100,
      Math.max(
        0,
        Math.round(((playerS % CIRCUIT_LENGTH) / CIRCUIT_LENGTH) * 100),
      ),
    );
    if (progressEl) progressEl.textContent = `${pct}%`;

    // Minimap
    if (miniCtx && minimapCanvas) {
      renderMinimap(
        miniCtx,
        minimapCanvas.width,
        track,
        { x: playerX, z: playerZ, yaw: playerYaw },
        racers,
      );
    }

    // Tachometer, speed, gear, odometer
    const { kmh, gear, rpm } = speedToGearAndRpm(displaySpeed);
    if (speedEl) speedEl.textContent = String(kmh).padStart(3, "0");
    if (gearEl) gearEl.textContent = String(gear);
    if (odoEl) odoEl.textContent = formatOdometer(totalDistance);
    if (tachoCtx && tachoCanvas) {
      renderTachometer(
        tachoCtx,
        tachoCanvas.width,
        rpm,
        shortcutActive ? 1.0 : 0.82,
        { active: shortcutActive || turboActive, time: raceTime },
      );
    }
  }

  return { update, invalidateTrack };
}
