/**
 * Quyuan Rizhao 3D Campus — Character Skins, Third-Person Walk & Drivable Dayun Heavy Truck.
 * Clean modular add-on loaded via window.quyuanHost bridge from campus/walk-7727ab04059a.js.
 */

const SKINS = [
  {
    id: "yellow",
    name: "小黄胖",
    tag: "圆滚滚萌宠",
    url: "./extras/skin-yellow.glb?v=3",
    thumb: "./extras/thumb-yellow.webp?v=2",
    seatOffset: [0, 0.08, -0.02],
    seatScale: 0.72,
    camTargetY: 1.24,
  },
  {
    id: "girl",
    name: "红围巾",
    tag: "冬日短发",
    url: "./extras/skin-girl.glb?v=3",
    thumb: "./extras/thumb-girl.webp?v=2",
    seatOffset: [0, 0.02, -0.04],
    seatScale: 0.80,
    camTargetY: 1.32,
  },
];

const TRUCK_URL = "./extras/dayun-truck.glb?v=3";

const PASSPORT_KEY = "quyuan_passport_v1";
const RALLY_BEST_KEY = "quyuan_rally_best_v1";
const RALLY_START = { x: -615, z: -54.8, y: 0 };
const RALLY_CHECKPOINTS = [
  { id: "bridge",     name: "智慧桥",   x: -516,    z: -53.3,  y: 2.09 },
  { id: "crest",      name: "校徽石",   x: -357.67, z: -31.48, y: 0.14 },
  { id: "riyue",      name: "日月广场", x: -186,    z: 6,      y: 0.15 },
  { id: "sun_hall",   name: "阳光会场", x: -176.01, z: -136.9, y: 3.57 },
  { id: "west_track", name: "西田径场", x: -424,    z: -180,   y: -1.8 },
  { id: "west_gate",  name: "西门冲线", x: -615,    z: -54.8,  y: 0.0  },
];
const RALLY_CP_RADIUS = 16;
const LANDMARKS = [
  { id: "west_gate",  name: "西门",     tag: "日照校区西大门",   spot: 0,  x: -615,    z: -54.8,   r: 22 },
  { id: "bridge",     name: "智慧桥",   tag: "西门大道跨水主桥", spot: 1,  x: -516,    z: -53.3,   r: 22 },
  { id: "library",    name: "图书馆",   tag: "水岸红墙与玻璃连桥", spot: 4, x: -534,   z: 24,      r: 24, alt: [[-537.2, 57.25]] },
  { id: "crest",      name: "校徽石",   tag: "中轴林荫道校徽石", spot: 11, x: -357.67, z: -31.48,  r: 22 },
  { id: "riyue",      name: "日月广场", tag: "曲园中轴中心广场", spot: 2,  x: -186,    z: 6,       r: 22 },
  { id: "building_c", name: "C 楼",     tag: "弧形窗格与标志门廊", spot: 3, x: -182,   z: -49,     r: 20 },
  { id: "sun_hall",   name: "阳光会场", tag: "红柱环廊与下沉圆台", spot: 10, x: -176.01, z: -136.9, r: 24, alt: [[-186.81, -152.11]] },
  { id: "west_track", name: "西田径场", tag: "西区标准田径操场", spot: 6,  x: -424,    z: -180,    r: 26 },
  { id: "red_bridge", name: "红拱桥",   tag: "池畔红拱桥与水岸", spot: 21, x: -263.78, z: -221.87, r: 20 },
  { id: "music_hall", name: "音乐厅",   tag: "东区音乐厅与连廊", spot: 13, x: 106.56,  z: -163.41, r: 24, alt: [[102.79, -174.3], [110.57, -152]] },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;

function initExtras() {
  const host = window.quyuanHost;
  if (!host || !host.scene || !host.THREE) return;

  const { scene, camera, renderer, canvas, walk, invalidate, THREE } = host;
  const loader = host.THREE.gltfLoader || new THREE.GLTFLoader();
  const Matrix4Ctor = THREE.Matrix4 || new THREE.Group().matrix.constructor;

  // ---- URL params & saved preferences ----
  const qs = new URLSearchParams(location.search);
  let savedSkin = null;
  try { savedSkin = localStorage.getItem("quyuan_skin"); } catch {}
  const urlSkin = qs.get("skin");
  const validSkinIds = new Set(SKINS.map(s => s.id));
  const validLandmarkIds = new Set(LANDMARKS.map(l => l.id));
  function readPassport() {
    try {
      const ids=JSON.parse(localStorage.getItem(PASSPORT_KEY) || "[]");
      return new Set(Array.isArray(ids) ? ids.filter(id=>validLandmarkIds.has(id)) : []);
    } catch { return null; }
  }
  const savedPassport = readPassport() || new Set();
  let savedRallyBest = null;
  try {
    const rawBest = parseFloat(localStorage.getItem(RALLY_BEST_KEY) || "");
    if (Number.isFinite(rawBest) && rawBest > 0) savedRallyBest = rawBest;
  } catch {}

  const state = {
    skinId: validSkinIds.has(urlSkin) ? urlSkin : (validSkinIds.has(savedSkin) ? savedSkin : SKINS[0].id),
    thirdPerson: qs.get("tp") === "1" || qs.get("view") === "3p" || qs.has("skin") || qs.get("truck") === "1",
    wantAutoTruck: qs.get("truck") === "1",
    drawerOpen: false,
    passportOpen: false,
    snapOpen: false,
    snapDataUrl: "",
    snapFileName: "",
    snapCanvas: null,
    passportVisited: savedPassport,
    lastPassportCheck: 0,
    passportArmedAt: 0,
    passportResetConfirmUntil: 0,

    // Character avatar runtime
    avatarRoot: new THREE.Group(),
    avatarModels: new Map(), // id -> { root, parts }
    avatarLoading: new Set(),
    avatarInFlight: null, // { id, token, promise }
    skinLoadToken: 0,
    charHeading: 0,
    charHeadingInit: false,
    walkPhase: 0,
    idleTime: 0,
    lastFootX: 0,
    lastFootZ: 0,
    smoothSpeed: 0,

    // 3rd-person camera state
    camDistFoot: 4.3,
    camDistTruck: 11.4,
    camPos: new THREE.Vector3(),
    camTarget: new THREE.Vector3(),
    camReady: false,
    truckCockpitView: false,
    inStory: false,

    // Dayun heavy truck runtime
    truckLoaded: false,
    truckLoading: false,
    truckLoadToken: 0,
    truckLoadPromise: null,
    truckOpToken: 0,
    truckSpawned: false,
    driving: false,
    truckRoot: new THREE.Group(),
    truckChassis: null,
    truckDriverAnchor: null,
    truckSteerFL: null,
    truckSteerFR: null,
    truckWheels: [],
    truckHeadlights: [],
    truckTaillights: [],
    truckHazards: [],
    truckHazardMat: null,
    truckSpotL: null,
    truckSpotR: null,
    truckBeams: [],
    lightsOn: false,
    lightMode: 0, // 0: off, 1: headlights, 2: headlights + 1.8Hz 4-corner amber hazards

    // Truck physics
    tx: -598,
    tz: -54.8,
    ty: 0,
    tHeading: Math.PI * 0.5, // facing east along West Gate avenue
    tSpeed: 0,
    tSteer: 0,
    tWheelSpin: 0,
    tPitch: 0,
    tRoll: 0,
    tSuspPitch: 0,
    tSuspRoll: 0,
    braking: false,
    turbo: false,
    lastTruckShadow: 0,
    hornUntil: 0,

    // Building demolition system ("百吨王拆建筑")
    destructibles: [],
    destructiblesById: new Map(),
    demolishedIds: new Set(),
    demolishedZones: [], // { id, minX, maxX, minZ, maxZ, baseY }
    collapsing: [],      // active 1.15s collapse animations
    debris: [],          // 3D tumbling rubble chunks (pooled)
    dustPuffs: [],       // expanding billowing dust clouds
    debrisGroup: new THREE.Group(),
    camShake: 0,
    demoComboCount: 0,
    demoComboUntil: 0,
    restoreGraceUntil: 0,
    raycaster: new THREE.Raycaster(),

    // Campus Rally Time Trial ("大运百吨王 · 曲园环校计时赛")
    rallyActive: false,
    rallyIndex: 0,
    rallyStartAt: 0,
    rallyBestMs: savedRallyBest,
    rallyGate: null, // { group, markerGroup, pillarMat, markerMat, geos, baseMarkerY, phase }
  };

  state.avatarRoot.name = "QuyuanPlayerAvatar";
  state.avatarRoot.visible = false;
  scene.add(state.avatarRoot);

  state.truckRoot.name = "QuyuanDayunTruck";
  state.truckRoot.visible = false;
  scene.add(state.truckRoot);

  state.debrisGroup.name = "QuyuanDemolitionVFX";
  scene.add(state.debrisGroup);

  // ---- Build Curated Destructible Campus Building Registry ----
  const DESTRUCTIBLE_GROUPS = new Set(["Teaching", "Residence", "Housing"]);
  const DESTRUCTIBLE_IDS = new Set([
    "sun", "lib", "c", "axis_west_gate", "axis_confucius", "quyuan",
    "north_gate", "south_gate", "red_arch", "binzhou_bridge",
    "art_stone", "food_site", "street_gate", "street_bridge", "street_courts",
  ]);
  const rubbleGeo = new THREE.BoxGeometry(1, 1, 1);
  const dustGeo = new THREE.SphereGeometry(1, 10, 8);
  const rubbleMatCache = new Map();
  function getRubbleMat(hex) {
    if (!rubbleMatCache.has(hex)) {
      rubbleMatCache.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.86, metalness: 0.06 }));
    }
    return rubbleMatCache.get(hex);
  }

  function samplePalette(nodes) {
    const cols = [];
    for (const n of nodes) {
      if (!n || !n.isMesh) continue;
      const mats = Array.isArray(n.material) ? n.material : [n.material];
      for (const m of mats) {
        if (m && m.color && typeof m.color.getHex === "function") {
          const hex = m.color.getHex();
          if (hex > 0x050505 && !cols.includes(hex)) cols.push(hex);
        }
        if (cols.length >= 4) break;
      }
      if (cols.length >= 4) break;
    }
    if (!cols.length) return [0x9e3c32, 0xc9c0b2, 0x35434d, 0xd8cfc2];
    // Ensure lively architectural contrast (brick/concrete/glass accents) in debris chunks
    if (cols.length < 3) cols.push(0x9b3b31, 0x434c54, 0xc7bfb2);
    return cols;
  }

  function initDestructibles() {
    if (!host.assets) return;
    const fineList = host.fineBuildings || [];
    for (const asset of host.assets.values()) {
      if (!asset || !asset.nodes || !asset.nodes.length || !asset.box) continue;
      if (!DESTRUCTIBLE_GROUPS.has(asset.group) && !DESTRUCTIBLE_IDS.has(asset.id)) continue;
      const box = asset.box.clone();
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      if (size.y < 0.8) continue; // skip completely flat decals
      const fineEntry = fineList.find(fb => fb.id === asset.id) || null;
      const entry = {
        id: asset.id,
        name: asset.name || asset.id,
        asset,
        fineEntry,
        box,
        pivot: new THREE.Vector3(center.x, box.min.y, center.z),
        size,
        palette: samplePalette(asset.nodes),
        savedNodes: null,
        savedFine: null,
      };
      state.destructibles.push(entry);
      state.destructiblesById.set(entry.id, entry);
    }
  }
  initDestructibles();

  // Soft contact shadow disc helper
  function makeContactShadow(rx, rz, opacity = 0.34) {
    const geo = new THREE.CircleGeometry(1, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0b171b,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(rx, 1, rz);
    m.position.y = 0.035;
    m.renderOrder = 2;
    return m;
  }

  const avatarShadow = makeContactShadow(0.46, 0.46, 0.32);
  state.avatarRoot.add(avatarShadow);
  const truckShadow = makeContactShadow(1.65, 4.15, 0.38);
  state.truckRoot.add(truckShadow);

  // ---- Toast helper (reuses native #walkTip!) ----
  let tipTimer = 0;
  function showTip(msg, ms = 2400) {
    const el = document.getElementById("walkTip");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  // ---- Campus Rally Time Trial ("大运百吨王 · 曲园环校计时赛") ----
  function formatRallyTime(ms) {
    const safe = Math.max(0, ms);
    const tenths = Math.floor(safe / 100);
    const mins = Math.floor(tenths / 600);
    const secs = Math.floor((tenths % 600) / 10);
    const d = tenths % 10;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${d}`;
  }

  function saveRallyBest(ms) {
    try {
      localStorage.setItem(RALLY_BEST_KEY, String(Math.round(ms)));
    } catch {}
  }

  function playRallyChime(stepNum, isFinish = false) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume()?.catch?.(() => {});
      const now = audioCtx.currentTime;
      const notes = isFinish
        ? [
            [523.25, 0.00, 0.20, "triangle", 0.14],
            [659.25, 0.08, 0.22, "triangle", 0.14],
            [783.99, 0.16, 0.24, "triangle", 0.15],
            [1046.50, 0.25, 0.34, "sine", 0.16],
            [1318.51, 0.34, 0.56, "sine", 0.15],
          ]
        : (() => {
            const scale = [523.25, 587.33, 659.25, 783.99, 880.0];
            const base = scale[clamp((stepNum || 1) - 1, 0, scale.length - 1)];
            return [
              [base, 0.00, 0.18, "triangle", 0.12],
              [base * 1.498, 0.09, 0.28, "sine", 0.13],
            ];
          })();
      for (const [freq, offset, dur, type, vol] of notes) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + offset);
        g.gain.setValueAtTime(0.0008, now + offset);
        g.gain.linearRampToValueAtTime(vol, now + offset + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0008, now + offset + dur);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      }
    } catch {}
  }

  function sampleGateGround(x, z, hintY = 0) {
    const tries = [hintY, 2, 0.2, 0, -1.8, 3.5];
    for (let i = 0; i < tries.length; i++) {
      const refY = tries[i];
      if (!Number.isFinite(refY)) continue;
      const fy = walk.floor(x, z, refY);
      if (Number.isFinite(fy)) return fy;
    }
    return 0;
  }

  function disposeRallyGate() {
    const gate = state.rallyGate;
    if (!gate) return;
    if (gate.group && gate.group.parent) {
      gate.group.parent.remove(gate.group);
    }
    for (let i = 0; i < gate.geos.length; i++) {
      gate.geos[i]?.dispose?.();
    }
    gate.pillarMat?.dispose?.();
    gate.markerMat?.dispose?.();
    state.rallyGate = null;
  }

  function ensureRallyGate() {
    if (state.rallyGate) return state.rallyGate;
    const group = new THREE.Group();
    group.name = "QuyuanRallyCheckpointGate";

    // Pure verified host.THREE primitives (5 meshes total, 2 shared unlit MeshBasicMaterials, castShadow=false)
    const pillarGeo = new THREE.CylinderGeometry(0.32, 0.44, 10.2, 10, 1, false);
    const archGeo = new THREE.BoxGeometry(10.4, 0.72, 0.72);
    const coneGeo = new THREE.ConeGeometry(1.18, 2.0, 4);

    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xffcf54,
      transparent: true,
      opacity: 0.90,
      toneMapped: false,
    });
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0x52f2cc,
      transparent: true,
      opacity: 0.96,
      toneMapped: false,
    });

    const pillarL = new THREE.Mesh(pillarGeo, pillarMat);
    pillarL.position.set(-4.8, 5.1, 0);
    pillarL.castShadow = false;
    pillarL.receiveShadow = false;

    const pillarR = new THREE.Mesh(pillarGeo, pillarMat);
    pillarR.position.set(4.8, 5.1, 0);
    pillarR.castShadow = false;
    pillarR.receiveShadow = false;

    const archBar = new THREE.Mesh(archGeo, pillarMat);
    archBar.position.set(0, 10.1, 0);
    archBar.castShadow = false;
    archBar.receiveShadow = false;

    const markerGroup = new THREE.Group();
    markerGroup.position.set(0, 13.0, 0);

    const diamondTop = new THREE.Mesh(coneGeo, markerMat);
    diamondTop.position.set(0, 1.0, 0);
    diamondTop.castShadow = false;
    diamondTop.receiveShadow = false;

    const diamondBot = new THREE.Mesh(coneGeo, markerMat);
    diamondBot.position.set(0, -1.0, 0);
    diamondBot.rotation.x = Math.PI;
    diamondBot.castShadow = false;
    diamondBot.receiveShadow = false;

    markerGroup.add(diamondTop, diamondBot);
    group.add(pillarL, pillarR, archBar, markerGroup);
    scene.add(group);

    state.rallyGate = {
      group,
      markerGroup,
      pillarMat,
      markerMat,
      geos: [pillarGeo, archGeo, coneGeo],
      baseMarkerY: 13.0,
      phase: 0,
    };
    return state.rallyGate;
  }

  function positionRallyGateForIndex(idx) {
    const cp = RALLY_CHECKPOINTS[idx];
    if (!cp) return;
    const gate = ensureRallyGate();
    const gy = sampleGateGround(cp.x, cp.z, cp.y);
    const prev = idx === 0 ? RALLY_START : RALLY_CHECKPOINTS[idx - 1];
    const approachHeading = Math.atan2(cp.x - prev.x, -(cp.z - prev.z));

    gate.group.position.set(cp.x, gy, cp.z);
    gate.group.rotation.set(0, -approachHeading, 0);
    gate.group.visible = true;

    const isFinish = idx === RALLY_CHECKPOINTS.length - 1;
    gate.pillarMat.color.setHex(isFinish ? 0x4ef2c8 : 0xffcf54);
    gate.markerMat.color.setHex(isFinish ? 0xffe27a : 0x52f2cc);
  }

  function updateRallyHUD(now) {
    const hud = document.getElementById("exRallyHUD");
    if (!hud) return;
    const show = state.rallyActive && state.driving && walk.active && !state.inStory && !walk.studySit;
    if (hud.hidden === show) hud.hidden = !show;
    if (!show) return;

    const cp = RALLY_CHECKPOINTS[state.rallyIndex];
    if (!cp) return;

    const dx = cp.x - state.tx;
    const dz = cp.z - state.tz;
    const dist = Math.round(Math.hypot(dx, dz));
    const targetHeading = Math.atan2(dx, -dz);
    const relDeg = (wrapAngle(targetHeading - state.tHeading) * 180) / Math.PI;

    const stepEl = document.getElementById("exRallyStep");
    const targetEl = document.getElementById("exRallyTarget");
    const distEl = document.getElementById("exRallyDist");
    const arrowEl = document.getElementById("exRallyArrow");
    const timeEl = document.getElementById("exRallyTime");
    const bestEl = document.getElementById("exRallyBest");

    const stepTxt = `${state.rallyIndex + 1}/${RALLY_CHECKPOINTS.length}`;
    if (stepEl && stepEl.textContent !== stepTxt) stepEl.textContent = stepTxt;
    if (targetEl && targetEl.textContent !== cp.name) targetEl.textContent = cp.name;
    const distTxt = `${dist}m`;
    if (distEl && distEl.textContent !== distTxt) distEl.textContent = distTxt;
    const rotation = "rotate(" + relDeg.toFixed(1) + "deg)";
    if (arrowEl && arrowEl.style.transform !== rotation) arrowEl.style.transform = rotation;

    const timeTxt = formatRallyTime(now - state.rallyStartAt);
    if (timeEl && timeEl.textContent !== timeTxt) timeEl.textContent = timeTxt;

    const bestTxt = state.rallyBestMs !== null ? `最佳 ${formatRallyTime(state.rallyBestMs)}` : "首次挑战";
    if (bestEl && bestEl.textContent !== bestTxt) bestEl.textContent = bestTxt;
  }

  function stopRally(silent = false) {
    const wasActive = state.rallyActive;
    state.rallyActive = false;
    state.rallyIndex = 0;
    state.rallyStartAt = 0;
    disposeRallyGate();
    const hud = document.getElementById("exRallyHUD");
    if (hud) hud.hidden = true;
    syncUI();
    if (wasActive) {
      if (!silent) showTip("已结束曲园环校计时赛", 1800);
      invalidate();
    }
  }

  async function startRally() {
    if (state.inStory || walk.studySit) return;
    if (!state.driving) {
      await enterTruck();
      if (!state.driving || !walk.active || state.inStory || walk.studySit) return;
    }

    const firstCp = RALLY_CHECKPOINTS[0];
    const startHeading = Math.atan2(firstCp.x - RALLY_START.x, -(firstCp.z - RALLY_START.z));
    const ground = probeTruckGround(RALLY_START.x, RALLY_START.z, startHeading, RALLY_START.y, walk.floor);
    if (ground) {
      state.tx = RALLY_START.x;
      state.tz = RALLY_START.z;
      state.ty = ground.y;
      state.tHeading = startHeading;
      state.tPitch = ground.pitch;
      state.tRoll = ground.roll;
    } else {
      const spot = findNearbyRoadSpot(RALLY_START.x, RALLY_START.z, RALLY_START.y, startHeading, walk.floor);
      state.tx = spot.x;
      state.tz = spot.z;
      state.ty = spot.y;
      state.tHeading = startHeading;
      state.tPitch = spot.pitch;
      state.tRoll = spot.roll;
    }

    state.tSpeed = 0;
    state.tSteer = 0;
    state.braking = false;
    state.turbo = false;
    state.camReady = false;
    state.drawerOpen = false;
    state.passportOpen = false;
    syncTruckTransform();
    walk.setPose(state.tx, state.tz, state.ty, startHeading, -0.17);
    renderer.shadowMap.needsUpdate = true;

    state.rallyActive = true;
    state.rallyIndex = 0;
    state.rallyStartAt = performance.now();
    positionRallyGateForIndex(0);
    updateRallyHUD(state.rallyStartAt);
    playRallyChime(1, false);
    syncUI();
    if (canvas && typeof canvas.focus === "function") canvas.focus({ preventScroll: true });
    showTip("🏁 曲园环校计时赛发车！直行冲向第 1 门：智慧桥！", 3200);
    invalidate();
  }

  function toggleRally() {
    if (state.rallyActive) stopRally(false);
    else startRally();
  }

  function updateRally(dt, now) {
    if (!state.rallyActive || !state.driving || !walk.active || state.inStory || walk.studySit) {
      return false;
    }
    const cp = RALLY_CHECKPOINTS[state.rallyIndex];
    if (!cp) {
      stopRally(true);
      return false;
    }

    // Gentle bobbing, spinning diamond & subtle beacon pulse on the active checkpoint gate
    const gate = state.rallyGate;
    if (gate) {
      gate.phase += dt;
      gate.markerGroup.position.y = gate.baseMarkerY + Math.sin(gate.phase * 3.2) * 0.65;
      gate.markerGroup.rotation.y += dt * 1.9;
      gate.pillarMat.opacity = 0.84 + Math.sin(gate.phase * 4.2) * 0.11;
    }

    // Check 16m gate crossing
    const dist = Math.hypot(state.tx - cp.x, state.tz - cp.z);
    if (dist <= RALLY_CP_RADIUS) {
      const passedNum = state.rallyIndex + 1;
      const total = RALLY_CHECKPOINTS.length;
      if (passedNum >= total) {
        const elapsedMs = Math.max(100, now - state.rallyStartAt);
        const isRecord = state.rallyBestMs === null || elapsedMs < state.rallyBestMs;
        if (isRecord) {
          state.rallyBestMs = elapsedMs;
          saveRallyBest(elapsedMs);
        }
        playRallyChime(total, true);
        stopRally(true);
        const timeStr = formatRallyTime(elapsedMs);
        showTip(
          isRecord
            ? `🏆 环校完赛！用时 ${timeStr} · 刷新纪录！`
            : `🏁 环校完赛！用时 ${timeStr} · 最佳 ${formatRallyTime(state.rallyBestMs)}`,
          4600
        );
        return false;
      }

      state.rallyIndex++;
      const nextCp = RALLY_CHECKPOINTS[state.rallyIndex];
      positionRallyGateForIndex(state.rallyIndex);
      playRallyChime(passedNum, false);
      showTip(`通过 ${passedNum}/${total} 门：${cp.name}！下一门 → ${nextCp.name}`, 2400);
    }

    updateRallyHUD(now);
    return true;
  }

  // ---- Web Audio Dayun Heavy Air Horn ("叭——！！") ----
  let audioCtx = null;
  function playPassportChime(completed = false) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume()?.catch?.(() => {});
      const now = audioCtx.currentTime;
      const notes = completed
        ? [[587.33, 0, 0.24], [739.99, 0.09, 0.24], [880.0, 0.18, 0.28], [1174.66, 0.28, 0.48]]
        : [[587.33, 0, 0.22], [880.0, 0.11, 0.34]];
      for (const [freq, offset, dur] of notes) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + offset);
        g.gain.setValueAtTime(0.0008, now + offset);
        g.gain.linearRampToValueAtTime(completed ? 0.13 : 0.11, now + offset + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, now + offset + dur);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      }
    } catch {}
  }

  function refreshPassport() {
    const fresh = readPassport();
    if (!fresh) return;
    const reset = fresh.size === 0 && state.passportVisited.size > 0;
    state.passportVisited = fresh;
    if (reset) state.passportArmedAt = performance.now() + 1800;
    syncUI();
  }
  window.addEventListener("storage", e=>{ if (!e.key || e.key===PASSPORT_KEY) refreshPassport(); });
  window.addEventListener("pageshow", refreshPassport);
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) refreshPassport();});
  function savePassport() {
    try {
      localStorage.setItem(PASSPORT_KEY, JSON.stringify([...state.passportVisited]));
    } catch {}
  }

  function landmarkDistance(lm, px, pz) {
    let best = Math.hypot(px - lm.x, pz - lm.z);
    if (lm.alt) {
      for (let i = 0; i < lm.alt.length; i++) {
        const d = Math.hypot(px - lm.alt[i][0], pz - lm.alt[i][1]);
        if (d < best) best = d;
      }
    }
    return best;
  }

  function markLandmarkVisited(lm) {
    if (!lm || state.passportVisited.has(lm.id)) return false;
    // Re-read pending visits from other tabs before committing the current stamp.
    const latest = readPassport();
    if (latest) state.passportVisited = latest;
    if (state.passportVisited.has(lm.id)) { syncUI(); return false; }
    state.passportVisited.add(lm.id);
    savePassport();
    const count = state.passportVisited.size;
    const total = LANDMARKS.length;
    const completed = count >= total;
    playPassportChime(completed);
    if (completed) {
      showTip(`🏆 曲园全地标通关！已集齐 ${count}/${total} 处打卡印章！`, 4200);
    } else {
      showTip(`打卡成功：${lm.name} (${count}/${total})`, 2600);
    }
    syncUI();
    return true;
  }

  function checkPassportProximity(px, pz, now) {
    if (!walk.active || state.inStory || walk.studySit) return;
    if (now < state.passportArmedAt || now - state.lastPassportCheck < 350) return;
    state.lastPassportCheck = now;
    if (state.passportVisited.size >= LANDMARKS.length) return;
    for (let i = 0; i < LANDMARKS.length; i++) {
      const lm = LANDMARKS[i];
      if (state.passportVisited.has(lm.id)) continue;
      if (landmarkDistance(lm, px, pz) <= lm.r) {
        markLandmarkVisited(lm);
        break;
      }
    }
  }

  function teleportToLandmark(lm) {
    if (!lm || state.inStory || walk.studySit) return;
    state.passportOpen = false;
    state.drawerOpen = false;
    state.passportResetConfirmUntil = 0;
    const alreadyVisited = state.passportVisited.has(lm.id);
    state.lastPassportCheck = 0;
    state.passportArmedAt = 0;
    walk.start(lm.spot);
    syncUI();
    if (alreadyVisited) {
      showTip(`已抵达：${lm.name}（已打卡）`, 1800);
    }
    invalidate();
  }

  function copyPassportSummary() {
    const visited = LANDMARKS.filter(l => state.passportVisited.has(l.id));
    const count = visited.length;
    const total = LANDMARKS.length;
    const names = visited.map(l => l.name).join(" · ");
    const rank = count >= total ? "🏆 曲园全地标通关！" : count >= 5 ? "✨ 曲园深度漫游者" : "📍 曲园漫步旅人";
    const shareUrl = `${location.origin}${location.pathname}`;
    const text =
      `【曲园打卡护照 · 曲阜师范大学日照校区】\n` +
      `${rank} 已打卡 ${count}/${total} 处校园地标` +
      (names ? `\n足迹：${names}` : "\n正准备开启三维曲园漫步！") +
      `\n一起来逛三维曲园：${shareUrl}`;

    const onSuccess = () => showTip(`已复制打卡成绩 (${count}/${total})，快分享给同学吧！`, 2400);
    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0";
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (ok) onSuccess();
        else showTip("复制失败，请手动分享当前页面链接", 2200);
      } catch {
        showTip("复制失败，请手动分享当前页面链接", 2200);
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(onSuccess, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function resetPassport() {
    if (state.passportVisited.size === 0) {
      showTip("还没有打卡记录，快在校园里逛一逛吧！", 1800);
      return;
    }
    const now = performance.now();
    if (now > state.passportResetConfirmUntil) {
      state.passportResetConfirmUntil = now + 3500;
      syncUI();
      showTip("再点一次「确认重置」即可清空打卡记录", 2200);
      return;
    }
    state.passportResetConfirmUntil = 0;
    state.passportVisited.clear();
    savePassport();
    state.lastPassportCheck = 0;
    state.passportArmedAt = now + 1800;
    syncUI();
    showTip("已重置曲园打卡护照", 2000);
  }

  function playDayunHorn() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume()?.catch?.(() => {});
      const now = audioCtx.currentTime;
      const dur = 0.62;
      const master = audioCtx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.linearRampToValueAtTime(0.24, now + 0.04);
      master.gain.setValueAtTime(0.22, now + dur - 0.14);
      master.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const filter = audioCtx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(980, now);
      filter.Q.setValueAtTime(2.6, now);

      filter.connect(master);
      master.connect(audioCtx.destination);

      // Authentic Chinese heavy truck dual-tone air horn (deep major-third brass chord ~168Hz + 212Hz + sub)
      for (const [freq, type, vol] of [
        [168, "sawtooth", 0.46],
        [211, "sawtooth", 0.42],
        [336, "triangle", 0.18],
        [84, "triangle", 0.28],
      ]) {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.985, now + dur);
        g.gain.value = vol;
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      }
      state.hornUntil = performance.now() + 650;
      showTip("大运重卡：叭——！！", 1100);
    } catch {}
  }

  // ---- Web Audio Layered Crash + Concrete Crumble + Glass Shatter SFX ----
  function playDemolishSound() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume()?.catch?.(() => {});
      const now = audioCtx.currentTime;

      // 1. Sub-bass heavy impact boom
      const boomOsc = audioCtx.createOscillator();
      const boomGain = audioCtx.createGain();
      boomOsc.type = "triangle";
      boomOsc.frequency.setValueAtTime(118, now);
      boomOsc.frequency.exponentialRampToValueAtTime(26, now + 0.42);
      boomGain.gain.setValueAtTime(0.45, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      boomOsc.connect(boomGain);
      boomGain.connect(audioCtx.destination);
      boomOsc.start(now);
      boomOsc.stop(now + 0.50);

      // 2. Concrete collapse & tumbling rubble roar (filtered noise)
      const dur = 1.05;
      const sampleCount = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < sampleCount; i++) {
        const white = Math.random() * 2 - 1;
        prev = prev * 0.65 + white * 0.35;
        ch[i] = prev;
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      const lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + dur);
      const ng = audioCtx.createGain();
      ng.gain.setValueAtTime(0.38, now);
      ng.gain.exponentialRampToValueAtTime(0.002, now + dur);
      noise.connect(lp);
      lp.connect(ng);
      ng.connect(audioCtx.destination);
      noise.start(now);

      // 3. Brief crisp glass/brick shatter burst
      const hp = audioCtx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(2400, now);
      const hg = audioCtx.createGain();
      hg.gain.setValueAtTime(0.16, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      const shatter = audioCtx.createBufferSource();
      shatter.buffer = buf;
      shatter.connect(hp);
      hp.connect(hg);
      hg.connect(audioCtx.destination);
      shatter.start(now, 0, 0.30);
    } catch {}
  }

  // ---- Subtle Ascending Web Audio Power-Chord Chime for Demolition Combos ----
  function playDemoComboChime(combo) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume()?.catch?.(() => {});
      const now = audioCtx.currentTime + 0.11;
      // Ascending roots: 2-combo D4, 3-combo E4, 4-combo F#4, 5+-combo A4
      const roots = [293.66, 329.63, 369.99, 440.0];
      const root = roots[Math.min(Math.max(combo - 2, 0), roots.length - 1)];
      const freqs = combo >= 5
        ? [root, root * 1.498, root * 2.0, root * 2.52]
        : [root, root * 1.498, root * 2.0];

      const lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2200, now);
      lp.frequency.exponentialRampToValueAtTime(920, now + 0.56);

      const master = audioCtx.createGain();
      master.gain.setValueAtTime(0.001, now);
      master.gain.linearRampToValueAtTime(0.11, now + 0.035);
      master.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      lp.connect(master);
      master.connect(audioCtx.destination);

      freqs.forEach((freq, idx) => {
        const t0 = now + idx * 0.055;
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = idx === 0 ? "triangle" : "sawtooth";
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.55 : 0.28, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.46);
        osc.connect(g);
        g.connect(lp);
        osc.start(t0);
        osc.stop(t0 + 0.48);
      });
    } catch {}
  }

  // ---- 3D Live Polaroid Souvenir Compositor (1200x1500 PNG) ----
  function getCurrentSpotInfo() {
    const domName = document.getElementById("walkName")?.textContent?.trim() || "";
    const [px, pz] = state.driving ? [state.tx, state.tz] : walk.view;
    let nearest = LANDMARKS[0];
    let bestDist = Infinity;
    for (let i = 0; i < LANDMARKS.length; i++) {
      const d = landmarkDistance(LANDMARKS[i], px, pz);
      if (d < bestDist) {
        bestDist = d;
        nearest = LANDMARKS[i];
      }
    }
    const spotName = domName || nearest?.name || "曲园 · 日照";
    const subTag = (nearest && bestDist <= 85) ? nearest.tag : "曲阜师范大学 · 日照校区";
    return { spotName, subTag, nearestName: nearest?.name || "", bestDist };
  }

  function formatTodayDate() {
    const d = new Date();
    const p2 = n => String(n).padStart(2, "0");
    return {
      dotted: `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`,
      compact: `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`,
      film: `'${String(d.getFullYear()).slice(-2)} ${p2(d.getMonth() + 1)} ${p2(d.getDate())}`,
    };
  }

  function drawPolaroidRoundedRect(c, x, y, w, h, r) {
    const k = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + k, y);
    c.arcTo(x + w, y, x + w, y + h, k);
    c.arcTo(x + w, y + h, x, y + h, k);
    c.arcTo(x, y + h, x, y, k);
    c.arcTo(x, y, x + w, y, k);
    c.closePath();
  }

  function drawPolaroidStamp(c, cx, cy) {
    const w = 176, h = 84;
    c.save();
    c.translate(cx, cy);
    c.rotate(-0.055);
    drawPolaroidRoundedRect(c, -w / 2, -h / 2, w, h, 8);
    c.fillStyle = "#9c3b2f";
    c.fill();
    c.strokeStyle = "rgba(255, 246, 232, 0.78)";
    c.lineWidth = 2.4;
    drawPolaroidRoundedRect(c, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 4);
    c.stroke();
    c.fillStyle = "#fff7ea";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = '700 28px "Songti SC","STSong","Noto Serif CJK SC","SimSun",Georgia,serif';
    c.fillText("曲园 · 日照", 0, -7);
    c.fillStyle = "rgba(255, 243, 224, 0.86)";
    c.font = '600 11px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
    c.fillText("QFNU · 3D MEMORY", 0, 21);
    c.restore();
  }

  function composePolaroidCanvas() {
    if (!canvas || !renderer) return null;
    // Force a fresh synchronous WebGL render right before reading drawing buffer!
    renderer.render(scene, camera);
    const cw = canvas.width || 0;
    const ch = canvas.height || 0;
    if (cw < 2 || ch < 2) return null;

    const W = 1200, H = 1500;
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const c = out.getContext("2d");
    if (!c) return null;

    const SF = '"Songti SC","STSong","Noto Serif CJK SC","SimSun",Georgia,serif';
    const SS = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif';
    const KF = '"Kaiti SC","STKaiti","KaiTi","Songti SC",serif';

    // 1. Warm archival cream frame background + subtle deterministic paper grain
    const bgGrad = c.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#faf4e8");
    bgGrad.addColorStop(1, "#f2e8d6");
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, W, H);

    c.save();
    c.fillStyle = "rgba(96, 76, 52, 0.042)";
    let seed = 20261226;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 520; i++) {
      const sz = 1 + rand() * 2;
      c.fillRect(rand() * W, rand() * H, sz, sz);
    }
    c.restore();

    // Archival hairline border
    c.strokeStyle = "rgba(20, 48, 53, 0.14)";
    c.lineWidth = 2;
    c.strokeRect(24, 24, W - 48, H - 48);

    // 2. Crisp 4:3 live 3D screenshot window (1056 x 792 exact 4:3)
    const px = 72, py = 74, pw = 1056, ph = 792;
    c.save();
    c.shadowColor = "rgba(16, 36, 42, 0.20)";
    c.shadowBlur = 24;
    c.shadowOffsetY = 10;
    c.fillStyle = "#11272e";
    c.fillRect(px, py, pw, ph);
    c.restore();

    const targetRatio = pw / ph; // 4/3
    const srcRatio = cw / ch;
    let sx = 0, sy = 0, sw = cw, sh = ch;
    if (srcRatio > targetRatio) {
      sw = ch * targetRatio;
      sx = (cw - sw) * 0.5;
    } else {
      sh = cw / targetRatio;
      sy = (ch - sh) * 0.5;
    }

    c.save();
    c.beginPath();
    c.rect(px, py, pw, ph);
    c.clip();
    c.drawImage(canvas, sx, sy, sw, sh, px, py, pw, ph);

    // Gentle warm film edge vignette
    const vig = c.createRadialGradient(
      px + pw * 0.5, py + ph * 0.5, ph * 0.36,
      px + pw * 0.5, py + ph * 0.5, pw * 0.72
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(9,22,28,0.22)");
    c.fillStyle = vig;
    c.fillRect(px, py, pw, ph);

    // Subtle film date stamp in bottom-right corner of the 3D frame
    const dateInfo = formatTodayDate();
    c.shadowColor = "rgba(255, 112, 28, 0.55)";
    c.shadowBlur = 8;
    c.font = '700 26px monospace';
    c.fillStyle = "rgba(255, 166, 78, 0.90)";
    c.textAlign = "right";
    c.textBaseline = "bottom";
    c.fillText(dateInfo.film, px + pw - 22, py + ph - 18);
    c.restore();

    // Inner + outer crisp photo borders
    c.strokeStyle = "rgba(255, 248, 234, 0.40)";
    c.lineWidth = 1.5;
    c.strokeRect(px + 10, py + 10, pw - 20, ph - 20);
    c.strokeStyle = "rgba(18, 43, 49, 0.24)";
    c.lineWidth = 2;
    c.strokeRect(px, py, pw, ph);

    // 3. Polaroid archival chin typography & metadata
    const spot = getCurrentSpotInfo();
    const passCount = state.passportVisited.size;
    const passTotal = LANDMARKS.length;
    const chinTop = py + ph + 54;

    // Crimson vertical accent + current spot name
    c.fillStyle = "#9c3b2f";
    c.fillRect(px, chinTop + 4, 8, 54);

    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillStyle = "#122c33";
    c.font = `700 50px ${SF}`;
    let spotTitle = spot.spotName;
    while (spotTitle.length > 2 && c.measureText(spotTitle).width > 760) {
      spotTitle = spotTitle.slice(0, -1);
    }
    c.fillText(spotTitle, px + 26, chinTop);

    c.fillStyle = "#4d676d";
    c.font = `500 22px ${SS}`;
    c.fillText(`曲阜师范大学 · 日照校区  |  ${spot.subTag}`, px + 26, chinTop + 68);

    // Crimson "曲园 · 日照" archival stamp on the right
    drawPolaroidStamp(c, px + pw - 96, chinTop + 46);

    // Passport progress pill + optional Dayun Heavy Truck perspective badge
    const pillY = chinTop + 134;
    const passText = passCount >= passTotal
      ? `已打卡 ${passCount}/${passTotal} · 全地标通关`
      : `已打卡 ${passCount}/${passTotal}`;
    c.font = `700 22px ${SS}`;
    const passW = Math.ceil(c.measureText(passText).width) + 42;
    drawPolaroidRoundedRect(c, px, pillY, passW, 46, 23);
    c.fillStyle = "#15343b";
    c.fill();
    c.strokeStyle = "rgba(249, 207, 133, 0.55)";
    c.lineWidth = 1.6;
    c.stroke();
    c.fillStyle = "#ffdf99";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(passText, px + 21, pillY + 23);

    let nextPillX = px + passW + 14;
    if (state.driving) {
      const truckText = "大运重卡视角";
      const truckW = Math.ceil(c.measureText(truckText).width) + 42;
      drawPolaroidRoundedRect(c, nextPillX, pillY, truckW, 46, 23);
      c.fillStyle = "#9c3b2f";
      c.fill();
      c.strokeStyle = "rgba(255, 224, 166, 0.60)";
      c.lineWidth = 1.6;
      c.stroke();
      c.fillStyle = "#fff6e5";
      c.fillText(truckText, nextPillX + 21, pillY + 23);
      nextPillX += truckW + 14;
    }

    // Poetic handwritten souvenir caption
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillStyle = "#2b464d";
    c.font = `400 28px ${KF}`;
    const poetic = state.driving
      ? "开着大运重卡巡游三维校园，吹过曲园十二月的海风。"
      : "在三维曲园走过红墙与水岸，收藏这一刻的日照海风。";
    c.fillText(poetic, px, pillY + 76);

    // Bottom hairline rule & official footer
    const footY = H - 108;
    c.strokeStyle = "rgba(20, 48, 53, 0.16)";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(px, footY - 22);
    c.lineTo(px + pw, footY - 22);
    c.stroke();

    c.fillStyle = "#5f7477";
    c.font = `600 21px ${SS}`;
    c.textAlign = "left";
    c.textBaseline = "top";
    c.fillText("曲园十二月 · quyuan-december.pages.dev", px, footY);

    c.fillStyle = "#7c5848";
    c.font = `600 21px ${SS}`;
    c.textAlign = "right";
    c.fillText(`拍摄日期 · ${dateInfo.dotted}`, px + pw, footY);

    return { canvas: out, dateInfo };
  }

  function closeSnapModal() {
    state.snapOpen = false;
    state.snapCanvas = null;
    state.snapDataUrl = "";
    const modal = document.getElementById("exSnapModal");
    if (modal) modal.hidden = true;
    const img = document.getElementById("exSnapPreview");
    if (img) img.removeAttribute("src");
    syncUI();
    if (canvas && typeof canvas.focus === "function") {
      canvas.focus({ preventScroll: true });
    }
  }

  function flashSnapDownloadBtn(label = "已开始下载 ✓") {
    const btn = document.getElementById("exSnapDownloadBtn");
    if (!btn) return;
    btn.textContent = label;
    clearTimeout(btn._resetTimer);
    btn._resetTimer = setTimeout(() => {
      if (btn) btn.textContent = "保存高清 PNG";
    }, 1800);
  }

  function downloadSnapPng() {
    const fn = state.snapFileName || `quyuan-3d-polaroid-${formatTodayDate().compact}.png`;
    try {
      if (state.snapCanvas && typeof state.snapCanvas.toBlob === "function") {
        state.snapCanvas.toBlob(blob => {
          if (!blob) {
            if (state.snapDataUrl) {
              const a = document.createElement("a");
              a.href = state.snapDataUrl;
              a.download = fn;
              document.body.appendChild(a);
              a.click();
              a.remove();
              flashSnapDownloadBtn();
            }
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = fn;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          flashSnapDownloadBtn();
          showTip("高清 3D 拍立得 PNG 已开始下载", 2200);
        }, "image/png");
      } else if (state.snapDataUrl) {
        const a = document.createElement("a");
        a.href = state.snapDataUrl;
        a.download = fn;
        document.body.appendChild(a);
        a.click();
        a.remove();
        flashSnapDownloadBtn();
        showTip("高清 3D 拍立得 PNG 已开始下载", 2200);
      }
    } catch {
      flashSnapDownloadBtn("请长按上方图片保存");
      showTip("请长按预览图保存至相册", 2200);
    }
  }

  function capturePolaroidSnapshot() {
    if (!walk.active || state.inStory || walk.studySit) return false;
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
      const res = composePolaroidCanvas();
      if (!res || !res.canvas) {
        showTip("拍摄失败，请稍后重试", 2000);
        return false;
      }
      const dataUrl = res.canvas.toDataURL("image/png");
      state.snapCanvas = res.canvas;
      state.snapDataUrl = dataUrl;
      state.snapFileName = `quyuan-3d-polaroid-${res.dateInfo.compact}.png`;
      state.passportOpen = false;
      state.drawerOpen = false;
      state.passportResetConfirmUntil = 0;
      state.snapOpen = true;

      const modal = document.getElementById("exSnapModal");
      const img = document.getElementById("exSnapPreview");
      if (img) img.src = dataUrl;
      if (modal) modal.hidden = false;
      syncUI();
      showTip("3D 拍立得纪念照已显影！可保存高清 PNG 或长按存图", 2400);
      return true;
    } catch (err) {
      console.warn("3D snapshot failed:", err);
      showTip("拍摄失败，请稍后重试", 2000);
      return false;
    }
  }

  // ---- Demolish a Campus Building & Spawn 3D Rubble + Billowing Dust ----
  function snapshotNodes(objs) {
    return objs.filter(Boolean).map(o => {
      o.updateWorldMatrix(true, false);
      const origWorld = o.matrixWorld.clone();
      const parentInv = o.parent
        ? o.parent.matrixWorld.clone().invert()
        : new Matrix4Ctor();
      return {
        obj: o,
        pos: o.position.clone(),
        quat: o.quaternion.clone(),
        scale: o.scale.clone(),
        vis: o.visible,
        origWorld,
        parentInv,
      };
    });
  }

  function spawnDebrisAndDust(entry, hitPt, impactDir, impactSpeed) {
    const baseY = clamp(Math.min(entry.box.min.y, state.ty), -2.5, 6.0);
    const maxDebris = 280;
    const count = Math.min(54, Math.max(30, Math.round(22 + Math.cbrt(entry.size.x * entry.size.y * entry.size.z) * 1.4)));

    // Keep global rubble pool bounded for silky 60fps even after demolishing 20+ buildings!
    while (state.debris.length + count > maxDebris && state.debris.length > 0) {
      const old = state.debris.shift();
      state.debrisGroup.remove(old.mesh);
    }

    const spreadX = Math.min(entry.size.x * 0.42, 16);
    const spreadZ = Math.min(entry.size.z * 0.42, 16);
    const spreadY = Math.min(entry.size.y * 0.72, 14);
    const blast = clamp(impactSpeed * 0.72, 7.5, 22);

    for (let i = 0; i < count; i++) {
      const hex = entry.palette[i % entry.palette.length];
      const m = new THREE.Mesh(rubbleGeo, getRubbleMat(hex));
      const sx = 0.38 + Math.random() * 1.05;
      const sy = 0.28 + Math.random() * 0.85;
      const sz = 0.38 + Math.random() * 1.05;
      m.scale.set(sx, sy, sz);
      // 45% erupt right from impact point, 55% burst from across the collapsing facade!
      const nearHit = i < count * 0.45;
      const px = nearHit
        ? hitPt.x + (Math.random() - 0.5) * 4.2
        : entry.pivot.x + (Math.random() - 0.5) * spreadX * 2;
      const pz = nearHit
        ? hitPt.z + (Math.random() - 0.5) * 4.2
        : entry.pivot.z + (Math.random() - 0.5) * spreadZ * 2;
      const py = baseY + 0.8 + Math.random() * (nearHit ? Math.min(5.5, spreadY) : spreadY);
      m.position.set(px, py, pz);
      m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      m.castShadow = i < 18;
      m.receiveShadow = true;
      state.debrisGroup.add(m);

      const outX = px - hitPt.x;
      const outZ = pz - hitPt.z;
      const outLen = Math.hypot(outX, outZ) || 1;
      const vx = impactDir.x * blast * (0.45 + Math.random() * 0.75) + (outX / outLen) * (2.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 4.5;
      const vz = impactDir.z * blast * (0.45 + Math.random() * 0.75) + (outZ / outLen) * (2.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 4.5;
      const vy = 4.2 + Math.random() * (nearHit ? 10.5 : 7.5);
      state.debris.push({
        mesh: m,
        vx, vy, vz,
        rx: (Math.random() - 0.5) * 9.5,
        ry: (Math.random() - 0.5) * 9.5,
        rz: (Math.random() - 0.5) * 9.5,
        floorY: baseY + sy * 0.45,
        settled: false,
      });
    }

    // Soft billowing dust clouds positioned ahead at impact site (never blocking chase camera!)
    const puffCount = 14;
    for (let i = 0; i < puffCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xd8cec0 : 0xb9b0a2,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const pm = new THREE.Mesh(dustGeo, mat);
      const r0 = 0.65 + Math.random() * 0.65;
      pm.scale.setScalar(r0);
      pm.position.set(
        hitPt.x * 0.65 + entry.pivot.x * 0.35 + impactDir.x * (1.8 + Math.random() * 3.5) + (Math.random() - 0.5) * Math.min(10, spreadX * 1.1),
        baseY + 0.9 + Math.random() * 3.2,
        hitPt.z * 0.65 + entry.pivot.z * 0.35 + impactDir.z * (1.8 + Math.random() * 3.5) + (Math.random() - 0.5) * Math.min(10, spreadZ * 1.1)
      );
      pm.renderOrder = 4;
      state.debrisGroup.add(pm);
      state.dustPuffs.push({
        mesh: pm,
        mat,
        age: 0,
        maxAge: 1.5 + Math.random() * 0.9,
        r0,
        r1: r0 * (2.4 + Math.random() * 1.4),
        vx: impactDir.x * (2.0 + Math.random() * 3.6) + (Math.random() - 0.5) * 3.2,
        vy: 1.6 + Math.random() * 2.8,
        vz: impactDir.z * (2.0 + Math.random() * 3.6) + (Math.random() - 0.5) * 3.2,
      });
    }
  }

  function demolishBuilding(entry, hitPt, impactDir, impactSpeed) {
    if (!entry || state.demolishedIds.has(entry.id)) return;
    state.demolishedIds.add(entry.id);

    // Unlock footprint immediately so the Dayun truck plows cleanly through the ruins!
    const baseY = clamp(state.ty, -2.5, 6.0);
    state.demolishedZones.push({
      id: entry.id,
      minX: entry.box.min.x - 1.8,
      maxX: entry.box.max.x + 1.8,
      minZ: entry.box.min.z - 1.8,
      maxZ: entry.box.max.z + 1.8,
      baseY,
    });

    // Save pristine transforms so 「复原 (R)」 restores every single building cleanly!
    if (!entry.savedNodes) {
      entry.savedNodes = snapshotNodes(entry.asset.nodes);
    }
    let collapseList;
    if (entry.fineEntry && entry.fineEntry.active && entry.fineEntry.loaded) {
      // Fine detail is currently visible: animate fine model collapsing, keep coarse shell/nodes hidden
      if (!entry.savedFine) {
        entry.savedFine = snapshotNodes([entry.fineEntry.loaded]);
      }
      collapseList = [...entry.savedFine];
      entry.fineEntry.active = false;
      host.resetFineMask?.(entry.fineEntry.id);
      if (entry.fineEntry.shell) entry.fineEntry.shell.visible = false;
      for (const s of entry.savedNodes) {
        if (s.obj) s.obj.visible = false;
      }
    } else {
      // Coarse building is visible: animate ONLY asset.nodes (never double-transform parent shell + child meshes!)
      collapseList = [...entry.savedNodes];
      if (entry.fineEntry) {
        entry.fineEntry.active = false;
        host.resetFineMask?.(entry.fineEntry.id);
        if (entry.fineEntry.loaded) {
          entry.fineEntry.loaded.visible = false;
        }
      }
    }

    // Compute horizontal tilt axis perpendicular to impact direction so building topples AWAY from truck!
    const tiltAxis = new THREE.Vector3(impactDir.z, 0, -impactDir.x).normalize();
    if (tiltAxis.lengthSq() < 0.01) tiltAxis.set(1, 0, 0);

    state.collapsing.push({
      entry,
      nodes: collapseList,
      pivot: entry.pivot.clone(),
      tiltAxis,
      dirX: impactDir.x,
      dirZ: impactDir.z,
      sinkDist: Math.max(4.5, entry.size.y * 1.08 + 1.5),
      age: 0,
      duration: 1.15,
    });

    spawnDebrisAndDust(entry, hitPt, impactDir, impactSpeed);
    playDemolishSound();

    // Juicy heavy impact punch, cab jolt & camera shake!
    state.tSpeed *= 0.78;
    state.tSuspPitch = -0.095;
    state.camShake = Math.min(0.85, state.camShake + 0.62);
    renderer.shadowMap.needsUpdate = true;

    const now = performance.now();
    if (now <= state.demoComboUntil) {
      state.demoComboCount += 1;
    } else {
      state.demoComboCount = 1;
    }
    state.demoComboUntil = now + 12000;

    const count = state.demolishedZones.length;
    const total = state.destructibles.length;
    const combo = state.demoComboCount;
    if (combo >= 2) {
      playDemoComboChime(combo);
      let banner;
      if (combo === 2) {
        banner = `🔥 二连推平！【${entry.name}】应声倒下 · 已推 ${count}/${total} 栋`;
      } else if (combo === 3) {
        banner = `⚡ 三连拆！百吨王势不可挡！【${entry.name}】· 已推 ${count}/${total} 栋`;
      } else if (combo === 4) {
        banner = `💥 四连拆！横扫曲园无人能挡！【${entry.name}】· 已推 ${count}/${total} 栋`;
      } else {
        const cn = combo === 5 ? "五" : String(combo);
        banner = `👑 ${cn}连拆！曲园拆迁办主任！【${entry.name}】· 已推 ${count}/${total} 栋`;
      }
      showTip(banner, combo >= 5 ? 4200 : 3500);
    } else {
      showTip(`💥 百吨王拆毁【${entry.name}】！已推 ${count}/${total} 栋（点「复原」或按 R 一键复原）`, 3200);
    }
    syncUI();
    invalidate();
  }

  function restoreAllBuildings() {
    const count = state.demolishedZones.length;
    if (count === 0 && state.debris.length === 0 && state.demolishedIds.size === 0) {
      showTip("校园建筑完好无损，开大运去撞撞看！", 1800);
      return;
    }
    const restoredZones = state.demolishedZones.slice();

    // Restore every saved node transform & visibility cleanly (including matrixAutoUpdate === false meshes!)
    for (const entry of state.destructibles) {
      const wasDemolished = state.demolishedIds.has(entry.id) || !!entry.savedNodes || !!entry.savedFine;
      if (entry.savedNodes) {
        for (const s of entry.savedNodes) {
          if (!s.obj) continue;
          s.obj.position.copy(s.pos);
          s.obj.quaternion.copy(s.quat);
          s.obj.scale.copy(s.scale);
          s.obj.visible = true;
          s.obj.updateMatrix();
          s.obj.updateMatrixWorld(true);
        }
        entry.savedNodes = null;
      }
      if (entry.savedFine) {
        for (const s of entry.savedFine) {
          if (!s.obj || !s.obj.parent) continue;
          s.obj.position.copy(s.pos);
          s.obj.quaternion.copy(s.quat);
          s.obj.scale.copy(s.scale);
          s.obj.visible = false;
          s.obj.updateMatrix();
          s.obj.updateMatrixWorld(true);
        }
        entry.savedFine = null;
      }
      if (wasDemolished && entry.fineEntry) {
        // Ensure coarse shell is visible & fine LOD state cleanly reset even if ?fine=1 LRU yu() freed loaded
        entry.fineEntry.active = false;
        host.resetFineMask?.(entry.fineEntry.id);
        if (entry.fineEntry.shell) {
          entry.fineEntry.shell.visible = true;
          entry.fineEntry.shell.updateMatrix();
          entry.fineEntry.shell.updateMatrixWorld(true);
        }
        if (entry.fineEntry.loaded && entry.fineEntry.loaded.parent) {
          entry.fineEntry.loaded.visible = false;
        }
        if (entry.id === "no1") {
          const hotelShell = scene.getObjectByName("hotel");
          if (hotelShell) {
            hotelShell.visible = true;
            hotelShell.updateMatrix();
            hotelShell.updateMatrixWorld(true);
          }
        }
      }
    }
    state.collapsing.length = 0;
    state.demolishedIds.clear();
    state.demolishedZones.length = 0;

    // Clear all rubble chunks & dust puffs
    for (const d of state.debris) state.debrisGroup.remove(d.mesh);
    state.debris.length = 0;
    for (const p of state.dustPuffs) {
      state.debrisGroup.remove(p.mesh);
      p.mat.dispose();
    }
    state.dustPuffs.length = 0;
    state.camShake = 0;
    state.demoComboCount = 0;
    state.demoComboUntil = 0;
    state.tSpeed = 0;
    state.restoreGraceUntil = performance.now() + 1400;

    // Relocate truck (BOTH parked and currently driven!) if it sits inside any restored building footprint
    if (state.truckSpawned) {
      const truckBuried =
        isInsideZones(state.tx, state.tz, restoredZones, 1.5) ||
        !probeTruckGround(state.tx, state.tz, state.tHeading, state.ty, walk.floor);
      if (truckBuried) {
        const safe = findSafeTruckSpotOutsideZones(state.tx, state.tz, state.ty, state.tHeading, restoredZones);
        state.tx = safe.x;
        state.tz = safe.z;
        state.ty = safe.y;
        state.tHeading = safe.heading;
        state.tPitch = safe.pitch;
        state.tRoll = safe.roll;
        syncTruckTransform();
        if (state.driving) {
          walk.setPose(state.tx, state.tz, state.ty, state.tHeading, -0.17);
        }
      }
    }

    // Relocate walking player if standing inside any restored building footprint
    if (!state.driving && walk.active) {
      const [px, pz, py, pyaw, ppitch] = walk.view;
      const playerBuried =
        isInsideZones(px, pz, restoredZones, 0.3) ||
        !Number.isFinite(walk.floor(px, pz, py));
      if (playerBuried) {
        const safeP = findNearestWalkableSpot(px, pz, py, restoredZones);
        walk.setPose(safeP.x, safeP.z, safeP.y, pyaw, ppitch);
      }
    }

    renderer.shadowMap.needsUpdate = true;
    syncUI();
    showTip(`✨ 已一键复原全部 ${count} 栋曲园建筑！`, 2400);
    invalidate();
  }

  const _vfxDemoMat = new Matrix4Ctor();
  const _vfxLocalMat = new Matrix4Ctor();
  const _vfxQuat = new THREE.Quaternion();
  const _vfxPivotRot = new THREE.Vector3();
  const _vfxTrans = new THREE.Vector3();
  const _vfxShove = new THREE.Vector3();

  function updateDemolitionVFX(dt) {
    let active = false;

    // 1. Animate collapsing buildings around their world base pivot (converted into each mesh's parent local space)
    if (state.collapsing.length) {
      active = true;
      for (let i = state.collapsing.length - 1; i >= 0; i--) {
        const c = state.collapsing[i];
        c.age += dt;
        const t = clamp(c.age / c.duration, 0, 1);
        const ease = t * t;
        const tiltAngle = ease * 0.34; // ~19.5 deg topple away from truck!
        const sinkY = -c.sinkDist * (t ** 2.15);
        const tremor = (1 - t) * 0.24 * Math.sin(c.age * 54);
        const shoveX = c.dirX * (2.2 * ease) + c.tiltAxis.x * tremor;
        const shoveZ = c.dirZ * (2.2 * ease) + c.tiltAxis.z * tremor;
        _vfxQuat.setFromAxisAngle(c.tiltAxis, tiltAngle);
        _vfxShove.set(shoveX, sinkY, shoveZ);
        _vfxDemoMat.makeRotationFromQuaternion(_vfxQuat);
        _vfxPivotRot.copy(c.pivot).applyQuaternion(_vfxQuat);
        _vfxTrans.copy(c.pivot).add(_vfxShove).sub(_vfxPivotRot);
        _vfxDemoMat.setPosition(_vfxTrans);

        for (const s of c.nodes) {
          if (!s.obj || !s.obj.parent) continue;
          if (t >= 1) {
            s.obj.visible = false;
          } else {
            _vfxLocalMat.copy(s.parentInv).multiply(_vfxDemoMat).multiply(s.origWorld);
            _vfxLocalMat.decompose(s.obj.position, s.obj.quaternion, s.obj.scale);
            s.obj.updateMatrix();
            s.obj.updateMatrixWorld(true);
          }
        }
        if (t >= 1) {
          if (c.entry.fineEntry && c.entry.fineEntry.shell) {
            c.entry.fineEntry.shell.visible = false;
          }
          state.collapsing.splice(i, 1);
          renderer.shadowMap.needsUpdate = true;
        }
      }
    }

    // 2. Simulate tumbling 3D physics debris
    for (let i = 0; i < state.debris.length; i++) {
      const d = state.debris[i];
      if (d.settled) continue;
      active = true;
      d.vy -= 19.5 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rx * dt;
      d.mesh.rotation.y += d.ry * dt;
      d.mesh.rotation.z += d.rz * dt;
      if (d.mesh.position.y <= d.floorY) {
        d.mesh.position.y = d.floorY;
        if (Math.abs(d.vy) > 1.8) {
          d.vy = -d.vy * 0.30;
          d.vx *= 0.62;
          d.vz *= 0.62;
          d.rx *= 0.55;
          d.ry *= 0.55;
          d.rz *= 0.55;
        } else {
          d.vx = d.vy = d.vz = 0;
          d.settled = true;
        }
      }
    }

    // 3. Animate billowing dust clouds
    for (let i = state.dustPuffs.length - 1; i >= 0; i--) {
      active = true;
      const p = state.dustPuffs[i];
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        state.debrisGroup.remove(p.mesh);
        p.mat.dispose();
        state.dustPuffs.splice(i, 1);
      } else {
        p.mesh.position.x += p.vx * dt * (1 - t * 0.6);
        p.mesh.position.y += p.vy * dt * (1 - t * 0.4);
        p.mesh.position.z += p.vz * dt * (1 - t * 0.6);
        const sc = p.r0 + (p.r1 - p.r0) * Math.sqrt(t);
        p.mesh.scale.setScalar(sc);
        p.mat.opacity = 0.28 * ((1 - t) ** 1.5);
      }
    }

    // 4. Decay camera shake
    if (state.camShake > 0.004) {
      active = true;
      state.camShake *= Math.exp(-dt * 6.5);
    } else {
      state.camShake = 0;
    }

    return active;
  }

  // Check if Dayun Heavy Truck bumper impacts any intact campus building!
  // Raycasts ONLY against lightweight coarse entry.asset.nodes (never 1.24M-tri fineEntry.loaded).
  function checkTruckBuildingImpact(blockedByWall = false, speedOverride = null) {
    const effSpeed = speedOverride !== null ? speedOverride : state.tSpeed;
    const absSpd = Math.abs(effSpeed);
    if (!state.driving || absSpd < 2.2 || performance.now() < state.restoreGraceUntil) return false;

    const sign = effSpeed >= 0 ? 1 : -1;
    const fx = Math.sin(state.tHeading) * sign;
    const fz = -Math.cos(state.tHeading) * sign;
    const rx = Math.cos(state.tHeading);
    const rz = Math.sin(state.tHeading);
    const impactDir = new THREE.Vector3(fx, 0, fz);

    // Bumper center (~3.85m ahead of truck center)
    const bumpX = state.tx + fx * 3.85;
    const bumpZ = state.tz + fz * 3.85;
    const bumpPt = new THREE.Vector3(bumpX, state.ty + 1.5, bumpZ);

    // Gather intact candidates near truck bumper along with coarse proxy nodes
    const near = [];
    for (const entry of state.destructibles) {
      if (state.demolishedIds.has(entry.id)) continue;
      if (entry.box.distanceToPoint(bumpPt) < (blockedByWall ? 6.5 : 4.5)) {
        const targets = [];
        if (entry.asset.visible !== false) {
          const fineActive = !!(entry.fineEntry && entry.fineEntry.active);
          for (const n of entry.asset.nodes) {
            if (n && (n.visible || fineActive)) targets.push(n);
          }
        }
        near.push({ entry, targets });
      }
    }
    if (!near.length) return false;

    // 1. Exact dual-height bumper + cab-roof raycasts against coarse building meshes (left, center, right)
    const rayLen = blockedByWall ? 6.4 : 4.75;
    const rayDir = new THREE.Vector3(fx, 0, fz);
    const rayOrigin = new THREE.Vector3();
    for (const yOff of [1.15, 2.45]) {
      for (const sideOff of [0, -1.08, 1.08]) {
        rayOrigin.set(
          state.tx + rx * sideOff,
          state.ty + yOff,
          state.tz + rz * sideOff
        );
        state.raycaster.set(rayOrigin, rayDir);
        state.raycaster.near = 0.15;
        state.raycaster.far = rayLen;

        for (const { entry, targets } of near) {
          if (!targets.length || state.demolishedIds.has(entry.id)) continue;
          if (!state.raycaster.ray.intersectsBox(entry.box)) continue;
          const hits = state.raycaster.intersectObjects(targets, false);
          if (hits.length > 0) {
            demolishBuilding(entry, hits[0].point, impactDir, absSpd);
            return true;
          }
        }
      }
    }

    // 2. Fallback: if blocked by terrain wall right against a building's collision cushion, smash nearest building ahead!
    if (blockedByWall) {
      let best = null;
      let bestDist = 3.8;
      for (const { entry } of near) {
        if (state.demolishedIds.has(entry.id)) continue;
        const d = entry.box.distanceToPoint(bumpPt);
        if (d < bestDist) {
          bestDist = d;
          best = entry;
        }
      }
      if (best) {
        demolishBuilding(best, bumpPt.clone(), impactDir, absSpd);
        return true;
      }
    }
    return false;
  }

  // ---- GLB Loader for Character Skins ----
  function disposeObject3D(root) {
    if (!root) return;
    const seenMats = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || seenMats.has(m)) continue;
        seenMats.add(m);
        for (const val of Object.values(m)) {
          if (val && val.isTexture) {
            val.dispose?.();
            val.image?.close?.();
          }
        }
        m.dispose?.();
      }
    });
  }

  function extractAvatarParts(root) {
    const parts = {
      body: root.getObjectByName("Body"),
      head: root.getObjectByName("Head"),
      armL: root.getObjectByName("ArmL"),
      armR: root.getObjectByName("ArmR"),
      legL: root.getObjectByName("LegL"),
      legR: root.getObjectByName("LegR"),
    };
    const rest = {};
    for (const [k, obj] of Object.entries(parts)) {
      if (obj) {
        rest[k] = {
          px: obj.position.x, py: obj.position.y, pz: obj.position.z,
          rx: obj.rotation.x, ry: obj.rotation.y, rz: obj.rotation.z,
        };
      }
    }
    return { root, parts, rest };
  }

  function loadSkin(skinId) {
    const spec = SKINS.find(s => s.id === skinId) || SKINS[0];
    if (state.avatarModels.has(spec.id)) {
      // Invalidate any stale in-flight load for another skin
      if (state.avatarInFlight && state.avatarInFlight.id !== spec.id) {
        state.skinLoadToken++;
        state.avatarInFlight = null;
      }
      applyActiveSkin();
      return Promise.resolve(state.avatarModels.get(spec.id));
    }
    if (state.avatarInFlight && state.avatarInFlight.id === spec.id) {
      return state.avatarInFlight.promise;
    }
    const token = ++state.skinLoadToken;
    state.avatarLoading.add(spec.id);
    const promise = new Promise(resolve => {
      loader.load(
        spec.url,
        gltf => {
          state.avatarLoading.delete(spec.id);
          if (state.avatarInFlight && state.avatarInFlight.token === token) {
            state.avatarInFlight = null;
          }
          // Discard stale async GLB load cleanly if user switched skins mid-load!
          if (token !== state.skinLoadToken || spec.id !== state.skinId) {
            disposeObject3D(gltf.scene);
            resolve(null);
            return;
          }
          if (state.avatarModels.has(spec.id)) {
            disposeObject3D(gltf.scene);
            applyActiveSkin();
            resolve(state.avatarModels.get(spec.id));
            return;
          }
          const model = gltf.scene;
          model.traverse(o => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              if (o.material) {
                o.material.envMapIntensity = 0.85;
              }
            }
          });
          const entry = extractAvatarParts(model);
          model.visible = false;
          state.avatarRoot.add(model);
          state.avatarModels.set(spec.id, entry);
          applyActiveSkin();
          invalidate();
          resolve(entry);
        },
        undefined,
        err => {
          state.avatarLoading.delete(spec.id);
          if (state.avatarInFlight && state.avatarInFlight.token === token) {
            state.avatarInFlight = null;
          }
          console.warn("Failed to load skin:", spec.url, err);
          resolve(null);
        }
      );
    });
    state.avatarInFlight = { id: spec.id, token, promise };
    return promise;
  }

  function applyActiveSkin() {
    for (const [id, entry] of state.avatarModels.entries()) {
      entry.root.visible = id === state.skinId;
    }
    mountAvatarInCabOrGround();
    syncUI();
    invalidate();
  }

  function mountAvatarInCabOrGround() {
    if (state.driving && state.truckLoaded && state.truckDriverAnchor) {
      const spec = SKINS.find(s => s.id === state.skinId) || SKINS[0];
      if (state.avatarRoot.parent !== state.truckDriverAnchor) {
        state.truckDriverAnchor.add(state.avatarRoot);
      }
      state.avatarRoot.position.set(spec.seatOffset[0], spec.seatOffset[1], spec.seatOffset[2]);
      state.avatarRoot.rotation.set(0, 0, 0);
      state.avatarRoot.scale.setScalar(spec.seatScale);
      avatarShadow.visible = false;
      state.avatarRoot.visible = !state.truckCockpitView;
    } else {
      if (state.avatarRoot.parent !== scene) {
        scene.add(state.avatarRoot);
      }
      state.avatarRoot.scale.setScalar(1);
      avatarShadow.visible = true;
      state.avatarRoot.visible = walk.active && state.thirdPerson && !walk.studySit;
    }
  }

  // ---- GLB Loader for Dayun Heavy Truck ----
  function loadTruck() {
    if (state.truckLoaded) return Promise.resolve(true);
    if (state.truckLoadPromise) return state.truckLoadPromise;
    state.truckLoading = true;
    const loadToken = ++state.truckLoadToken;
    showTip("正在调度大运重卡...", 2000);
    state.truckLoadPromise = new Promise(resolve => {
      loader.load(
        TRUCK_URL,
        gltf => {
          state.truckLoading = false;
          state.truckLoadPromise = null;
          if (loadToken !== state.truckLoadToken || state.truckLoaded) {
            disposeObject3D(gltf.scene);
            resolve(state.truckLoaded);
            return;
          }
          state.truckLoaded = true;
          const model = gltf.scene;
          model.traverse(o => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
              if (o.material && o.material.transparent) {
                o.material.depthWrite = false;
                o.renderOrder = 3;
              }
            }
          });
          state.truckRoot.add(model);

          state.truckChassis = model.getObjectByName("ChassisGroup") || model;
          state.truckDriverAnchor = model.getObjectByName("DriverSeatAnchor") || state.truckChassis;
          state.truckSteerFL = model.getObjectByName("SteerFL");
          state.truckSteerFR = model.getObjectByName("SteerFR");
          state.truckWheels = [
            "WheelFL", "WheelFR", "WheelRL1", "WheelRR1", "WheelRL2", "WheelRR2",
          ].map(n => model.getObjectByName(n)).filter(Boolean);

          state.truckHeadlights = ["HeadlightL", "HeadlightR"]
            .map(n => model.getObjectByName(n)).filter(Boolean);
          state.truckTaillights = ["TaillightL", "TaillightR"]
            .map(n => model.getObjectByName(n)).filter(Boolean);

          // Soft radial-faded alpha texture for cinematic headlight beams (no hard cone edge!)
          const beamCanvas = document.createElement("canvas");
          beamCanvas.width = 64;
          beamCanvas.height = 128;
          const bctx = beamCanvas.getContext("2d");
          const grad = bctx.createLinearGradient(0, 0, 0, 128);
          grad.addColorStop(0.0, "rgba(255,246,214,0.85)");
          grad.addColorStop(0.35, "rgba(255,244,204,0.32)");
          grad.addColorStop(1.0, "rgba(255,244,204,0.0)");
          bctx.fillStyle = grad;
          bctx.fillRect(0, 0, 64, 128);
          const beamTex = host.THREE.CanvasTexture ? new host.THREE.CanvasTexture(beamCanvas) : null;

          // Add dynamic headlights (real SpotLights + soft volumetric light cones!)
          const makeBeam = (xPos) => {
            const spot = new THREE.SpotLight(0xfff4d6, 0, 58, Math.PI * 0.24, 0.55, 1.3);
            spot.position.set(xPos, 0.85, 3.82);
            const target = new THREE.Group();
            target.position.set(xPos * 0.6, -0.4, 24);
            state.truckChassis.add(target);
            spot.target = target;
            state.truckChassis.add(spot);

            // Soft volumetric light cone (subtle in day, dramatic in dusk/night!)
            const coneGeo = new THREE.ConeGeometry(2.0, 11.5, 18, 1, true);
            coneGeo.translate(0, -5.75, 0);
            coneGeo.rotateX(-Math.PI / 2);
            const coneMat = new THREE.MeshBasicMaterial({
              color: 0xfff3cc,
              map: beamTex || null,
              transparent: true,
              opacity: 0.06,
              depthWrite: false,
              side: THREE.DoubleSide,
            });
            const cone = new THREE.Mesh(coneGeo, coneMat);
            cone.position.set(xPos, 0.84, 3.84);
            cone.visible = false;
            state.truckChassis.add(cone);
            state.truckBeams.push(cone);
            return spot;
          };
          state.truckSpotL = makeBeam(0.96);
          state.truckSpotR = makeBeam(-0.96);

          // 4 corner amber hazard indicator meshes (single shared MeshBasicMaterial, zero extra shadow lights!)
          const hazardGeo = new THREE.BoxGeometry(1, 1, 1);
          state.truckHazardMat = new THREE.MeshBasicMaterial({
            color: 0xffaa14,
            transparent: true,
            opacity: 0.96,
            toneMapped: false,
          });
          const hazardSpecs = [
            // Front-left & front-right (hugging TurnSig_HeadlightL/R)
            { pos: [1.14, 0.82, 3.815], scale: [0.15, 0.18, 0.06] },
            { pos: [-1.14, 0.82, 3.815], scale: [0.15, 0.18, 0.06] },
            // Rear-left & rear-right (outboard of TaillightL/R)
            { pos: [1.15, 0.88, -3.805], scale: [0.17, 0.16, 0.07] },
            { pos: [-1.15, 0.88, -3.805], scale: [0.17, 0.16, 0.07] },
          ];
          state.truckHazards = hazardSpecs.map(({ pos, scale }) => {
            const m = new THREE.Mesh(hazardGeo, state.truckHazardMat);
            m.position.set(pos[0], pos[1], pos[2]);
            m.scale.set(scale[0], scale[1], scale[2]);
            m.castShadow = false;
            m.receiveShadow = false;
            m.visible = false;
            state.truckChassis.add(m);
            return m;
          });

          // Auto-turn on headlights if currently dusk/night!
          const weatherBtn = document.getElementById("walkWeather");
          if (weatherBtn && (weatherBtn.dataset.time === "1" || weatherBtn.dataset.time === "2")) {
            setTruckLights(1, true);
          }

          mountAvatarInCabOrGround();
          invalidate();
          resolve(true);
        },
        undefined,
        err => {
          state.truckLoading = false;
          state.truckLoadPromise = null;
          console.warn("Failed to load Dayun truck:", err);
          showTip("大运重卡加载失败，请重试", 2200);
          resolve(false);
        }
      );
    });
    return state.truckLoadPromise;
  }

  // A parked truck only needs a new frame when the lamps change phase.
  const hazardPeriod = 1000 / 1.8;
  let hazardTimer = 0;
  function cancelHazardWake() {
    if (hazardTimer) clearTimeout(hazardTimer);
    hazardTimer = 0;
  }
  function updateTruckHazards(now) {
    const active = state.truckLoaded && state.truckSpawned && state.truckRoot.visible &&
      state.lightMode === 2 && state.truckHazards.length > 0 && !document.hidden;
    if (!active) cancelHazardWake();
    const phase = now % hazardPeriod;
    const on = !!active && phase < hazardPeriod * .52;
    for (const lamp of state.truckHazards) if (lamp.visible !== on) lamp.visible = on;
    if (active && !hazardTimer) {
      const wait = (on ? hazardPeriod * .52 : hazardPeriod) - phase;
      hazardTimer = setTimeout(() => {
        hazardTimer = 0;
        if (state.lightMode === 2 && walk.active && !document.hidden && !state.inStory && !walk.studySit) invalidate();
      }, Math.max(8, Math.ceil(wait) + 2));
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelHazardWake();
    else if (walk.active && state.lightMode === 2) invalidate();
  });
  window.addEventListener("pagehide", cancelHazardWake);
  window.addEventListener("pageshow", () => {
    if (walk.active && state.lightMode === 2) invalidate();
  });

  function setTruckLights(modeOrBool, silent = false) {
    const mode = typeof modeOrBool === "number"
      ? clamp(Math.round(modeOrBool), 0, 2)
      : (modeOrBool ? 1 : 0);
    state.lightMode = mode;
    state.lightsOn = mode > 0;
    const weatherBtn = document.getElementById("walkWeather");
    const isDark = weatherBtn && (weatherBtn.dataset.time === "1" || weatherBtn.dataset.time === "2");
    const intensity = state.lightsOn ? (isDark ? 72 : 34) : 0;
    if (state.truckSpotL) state.truckSpotL.intensity = intensity;
    if (state.truckSpotR) state.truckSpotR.intensity = intensity;
    for (const c of state.truckBeams) {
      c.visible = state.lightsOn;
      if (c.material) c.material.opacity = isDark ? 0.22 : 0.055;
    }
    for (const hl of state.truckHeadlights) {
      if (hl.material && "emissiveIntensity" in hl.material) {
        hl.material.emissiveIntensity = state.lightsOn ? 4.2 : 1.5;
      }
    }
    updateTruckHazards(performance.now());
    syncUI();
    invalidate();
    if (!silent) {
      const msg = mode === 2
        ? "大运双闪警示灯：已开启（大灯 + 四角琥珀双闪）"
        : (mode === 1 ? "大运远光大灯：已开启（再按 L 开双闪）" : "大运灯光：已全部关闭");
      showTip(msg, mode === 2 ? 1800 : 1500);
    }
  }

  function cycleTruckLights() {
    setTruckLights((state.lightMode + 1) % 3, false);
  }

  // ---- Safe Road Placement Helper for Dayun Heavy Truck ----
  // Traversable floor wrapper: allows driving smoothly right through demolished building ruins!
  function truckFloor(x, z, refY, floorFn) {
    const fy = floorFn(x, z, refY);
    if (Number.isFinite(fy)) return fy;
    for (let i = state.demolishedZones.length - 1; i >= 0; i--) {
      const z0 = state.demolishedZones[i];
      if (x >= z0.minX && x <= z0.maxX && z >= z0.minZ && z <= z0.maxZ) {
        return z0.baseY;
      }
    }
    return NaN;
  }

  function probeTruckGround(x, z, heading, refY, floorFn) {
    const fy = truckFloor(x, z, refY, floorFn);
    if (!Number.isFinite(fy)) return null;
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    const rx = Math.cos(heading), rz = Math.sin(heading);
    // Sample 4 wheel-envelope corners (half-length 2.55m, half-width 1.05m)
    const fl = truckFloor(x + fx * 2.4 - rx * 1.0, z + fz * 2.4 - rz * 1.0, fy, floorFn);
    const fr = truckFloor(x + fx * 2.4 + rx * 1.0, z + fz * 2.4 + rz * 1.0, fy, floorFn);
    const rl = truckFloor(x - fx * 2.6 - rx * 1.0, z - fz * 2.6 - rz * 1.0, fy, floorFn);
    const rr = truckFloor(x - fx * 2.6 + rx * 1.0, z - fz * 2.6 + rz * 1.0, fy, floorFn);
    const okCount = [fl, fr, rl, rr].filter(Number.isFinite).length;
    if (okCount < 3) return null;
    const avgF = (Number.isFinite(fl) && Number.isFinite(fr)) ? 0.5 * (fl + fr) : (Number.isFinite(fl) ? fl : (Number.isFinite(fr) ? fr : fy));
    const avgR = (Number.isFinite(rl) && Number.isFinite(rr)) ? 0.5 * (rl + rr) : (Number.isFinite(rl) ? rl : (Number.isFinite(rr) ? rr : fy));
    const avgL = (Number.isFinite(fl) && Number.isFinite(rl)) ? 0.5 * (fl + rl) : fy;
    const avgRight = (Number.isFinite(fr) && Number.isFinite(rr)) ? 0.5 * (fr + rr) : fy;
    // Reject steep cliffs/stairs (> 1.45m across 5m wheelbase)
    if (Math.abs(avgF - avgR) > 1.45 || Math.abs(avgL - avgRight) > 0.95) return null;
    const pitch = Math.atan2(avgF - avgR, 5.0);
    const roll = Math.atan2(avgL - avgRight, 2.0);
    const y = 0.5 * (fy + 0.5 * (avgF + avgR));
    return { y, pitch: clamp(pitch, -0.28, 0.28), roll: clamp(roll, -0.18, 0.18) };
  }

  function isInsideZones(x, z, zones, pad = 0) {
    for (let i = 0; i < zones.length; i++) {
      const z0 = zones[i];
      if (x >= z0.minX - pad && x <= z0.maxX + pad && z >= z0.minZ - pad && z <= z0.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  function probeWalkablePoint(x, z, refY) {
    let fy = walk.floor(x, z, refY);
    if (Number.isFinite(fy)) return fy;
    for (const altY of [0.15, refY + 0.45, refY - 0.45, 0.8, 1.5, -0.3]) {
      fy = walk.floor(x, z, altY);
      if (Number.isFinite(fy)) return fy;
    }
    return NaN;
  }

  function findNearestWalkableSpot(ox, oz, refY, avoidZones = []) {
    // 1. If inside any zone (e.g. Building S ~140m wide), try edges right outside containing zone(s) first
    const edgeCandidates = [];
    for (const z0 of avoidZones) {
      if (ox >= z0.minX && ox <= z0.maxX && oz >= z0.minZ && oz <= z0.maxZ) {
        const cx = clamp(ox, z0.minX, z0.maxX);
        const cz = clamp(oz, z0.minZ, z0.maxZ);
        for (const margin of [2.5, 5.5, 10.0]) {
          edgeCandidates.push(
            [z0.minX - margin, cz],
            [z0.maxX + margin, cz],
            [cx, z0.minZ - margin],
            [cx, z0.maxZ + margin]
          );
        }
      }
    }
    edgeCandidates.sort((a, b) => Math.hypot(a[0] - ox, a[1] - oz) - Math.hypot(b[0] - ox, b[1] - oz));
    for (const [cx, cz] of edgeCandidates) {
      if (isInsideZones(cx, cz, avoidZones, 0.2)) continue;
      if (pointInTruckOBB(cx, refY + 1.0, cz, 0.6)) continue;
      const fy = probeWalkablePoint(cx, cz, refY);
      if (Number.isFinite(fy)) return { x: cx, z: cz, y: fy };
    }

    // 2. Expanding radial spiral search out to 82m with neighbor walkability check
    const radii = [4, 6, 8, 10, 13, 16, 20, 25, 31, 38, 46, 56, 68, 82];
    for (const r of radii) {
      const steps = r <= 12 ? 16 : 24;
      for (let k = 0; k < steps; k++) {
        const ang = (k / steps) * Math.PI * 2;
        const cx = ox + Math.sin(ang) * r;
        const cz = oz - Math.cos(ang) * r;
        if (avoidZones.length && isInsideZones(cx, cz, avoidZones, 0.2)) continue;
        if (pointInTruckOBB(cx, refY + 1.0, cz, 0.4)) continue;
        const fy = probeWalkablePoint(cx, cz, refY);
        if (Number.isFinite(fy)) {
          if (
            Number.isFinite(walk.floor(cx + 0.6, cz, fy)) ||
            Number.isFinite(walk.floor(cx - 0.6, cz, fy)) ||
            Number.isFinite(walk.floor(cx, cz + 0.6, fy)) ||
            Number.isFinite(walk.floor(cx, cz - 0.6, fy))
          ) {
            return { x: cx, z: cz, y: fy };
          }
        }
      }
    }

    // 3. Ultimate fallback: Riyue Plaza open avenue
    const fbY = probeWalkablePoint(-186, 6, 0.15);
    return { x: -186, z: 6, y: Number.isFinite(fbY) ? fbY : 0.15 };
  }

  function findSafeTruckSpotOutsideZones(px, pz, footY, heading, avoidZones = []) {
    const candidates = [];
    for (const z0 of avoidZones) {
      if (px >= z0.minX - 2 && px <= z0.maxX + 2 && pz >= z0.minZ - 2 && pz <= z0.maxZ + 2) {
        const cx = clamp(px, z0.minX, z0.maxX);
        const cz = clamp(pz, z0.minZ, z0.maxZ);
        for (const margin of [4.8, 8.5, 13.5]) {
          candidates.push(
            [z0.minX - margin, cz],
            [z0.maxX + margin, cz],
            [cx, z0.minZ - margin],
            [cx, z0.maxZ + margin]
          );
        }
      }
    }
    candidates.sort((a, b) => Math.hypot(a[0] - px, a[1] - pz) - Math.hypot(b[0] - px, b[1] - pz));
    for (let ring = 1; ring <= 16; ring++) {
      const r = ring * 4.5;
      const steps = ring <= 4 ? 12 : 20;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        candidates.push([px + Math.sin(a) * r, pz - Math.cos(a) * r]);
      }
    }
    for (const [cx, cz] of candidates) {
      if (avoidZones.length && isInsideZones(cx, cz, avoidZones, 2.0)) continue;
      const refY = probeWalkablePoint(cx, cz, footY);
      if (!Number.isFinite(refY)) continue;
      const g = probeTruckGround(cx, cz, heading, refY, walk.floor);
      if (g) return { x: cx, z: cz, y: g.y, pitch: g.pitch, roll: g.roll, heading };
    }
    // Deep inside a massive building: reset cleanly to Riyue Plaza open avenue
    const fallbackY = probeWalkablePoint(-186, 6, 0.15);
    return {
      x: -186,
      z: 6,
      y: Number.isFinite(fallbackY) ? fallbackY : 0.15,
      pitch: 0,
      roll: 0,
      heading: 0,
    };
  }

  function findNearbyRoadSpot(px, pz, footY, yaw, floorFn) {
    const candidates = [
      [px + Math.sin(yaw) * 4.8, pz - Math.cos(yaw) * 4.8],
      [px + Math.cos(yaw) * 3.8, pz + Math.sin(yaw) * 3.8],
      [px - Math.cos(yaw) * 3.8, pz - Math.sin(yaw) * 3.8],
      [px, pz],
    ];
    for (let ring = 1; ring <= 4; ring++) {
      const r = ring * 3.5;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        candidates.push([px + Math.sin(a) * r, pz - Math.cos(a) * r]);
      }
    }
    for (const [cx, cz] of candidates) {
      const g = probeTruckGround(cx, cz, yaw, footY, floorFn);
      if (g) return { x: cx, z: cz, y: g.y, pitch: g.pitch, roll: g.roll, heading: yaw };
    }
    // Ultimate fallback: right at player's feet
    const fy = floorFn(px, pz, footY);
    return { x: px, z: pz, y: Number.isFinite(fy) ? fy : footY, pitch: 0, roll: 0, heading: yaw };
  }

  function syncTruckTransform() {
    state.truckRoot.position.set(state.tx, state.ty, state.tz);
    state.truckRoot.rotation.order = "YXZ";
    // Facing +Z aligned to heading -> ry = PI - heading; pitch > 0 tilts nose (+Z) UP -> rx = -pitch!
    state.truckRoot.rotation.set(-state.tPitch, Math.PI - state.tHeading, state.tRoll);
    if (state.truckChassis) {
      state.truckChassis.rotation.set(-state.tSuspPitch, 0, state.tSuspRoll);
    }
    if (state.truckSteerFL) state.truckSteerFL.rotation.y = state.tSteer;
    if (state.truckSteerFR) state.truckSteerFR.rotation.y = state.tSteer;
    for (const w of state.truckWheels) {
      w.rotation.x = state.tWheelSpin;
    }
  }

  function boardTruckNow() {
    state.driving = true;
    state.truckCockpitView = false;
    state.camReady = false;
    state.drawerOpen = false;
    state.passportOpen = false;
    state.truckRoot.visible = true;
    walk.setPose(state.tx, state.tz, state.ty, state.tHeading, -0.17);
    mountAvatarInCabOrGround();
    syncUI();
    if (canvas && typeof canvas.focus === "function") canvas.focus({ preventScroll: true });
    showTip("已上车！WASD 开大运 · Shift 加速 · G 汽笛 · L 大灯 · F 下车", 3200);
    invalidate();
  }

  async function summonTruck(andBoard = false) {
    if (state.inStory) return;
    if (!walk.active) {
      walk.start(0);
    }
    if (walk.studySit) {
      showTip("请先离开自习座再召唤大运重卡", 2000);
      return;
    }
    const opToken = ++state.truckOpToken;
    const [ok] = await Promise.all([loadTruck(), loadSkin(state.skinId)]);
    if (!ok || opToken !== state.truckOpToken || !walk.active || walk.studySit || state.inStory) return;
    const [px, pz, footY, yaw] = walk.view;
    const spot = findNearbyRoadSpot(px, pz, footY, yaw, walk.floor);
    state.tx = spot.x;
    state.tz = spot.z;
    state.ty = spot.y;
    state.tHeading = spot.heading;
    state.tPitch = spot.pitch;
    state.tRoll = spot.roll;
    state.tSpeed = 0;
    state.tSteer = 0;
    state.truckSpawned = true;
    state.truckRoot.visible = true;
    syncTruckTransform();
    renderer.shadowMap.needsUpdate = true;

    if (andBoard) {
      boardTruckNow();
    } else {
      showTip("大运重卡已停在身旁！按 F 或点「开大运」上车", 2600);
      syncUI();
      invalidate();
    }
  }

  async function enterTruck() {
    if (walk.studySit || state.inStory) return;
    const opToken = ++state.truckOpToken;
    const [ok] = await Promise.all([loadTruck(), loadSkin(state.skinId)]);
    if (!ok || opToken !== state.truckOpToken || !walk.active || walk.studySit || state.inStory) return;
    if (!state.truckSpawned) {
      await summonTruck(true);
      return;
    }
    // If truck is far away (> 18m), summon it right next to the player first!
    const [px, pz] = walk.view;
    if (Math.hypot(px - state.tx, pz - state.tz) > 18) {
      await summonTruck(true);
      return;
    }
    boardTruckNow();
  }

  function exitTruck() {
    state.truckOpToken++;
    if (state.rallyActive) stopRally(true);
    if (!state.driving) return;
    state.driving = false;
    state.tSpeed = 0;
    state.braking = false;
    state.turbo = false;
    // Place player cleanly beside front-left cab door with hero 3/4 view of both character & Dayun truck!
    const lx = -Math.cos(state.tHeading), lz = -Math.sin(state.tHeading);
    const fx = Math.sin(state.tHeading), fz = -Math.cos(state.tHeading);
    let sideSign = 1;
    let relocatedOutsideRuins = false;
    let dropX = state.tx + lx * 3.1 + fx * 2.5;
    let dropZ = state.tz + lz * 3.1 + fz * 2.5;
    let dropY = walk.floor(dropX, dropZ, state.ty);
    if (!Number.isFinite(dropY)) {
      sideSign = -1;
      dropX = state.tx - lx * 3.1 + fx * 2.5;
      dropZ = state.tz - lz * 3.1 + fz * 2.5;
      dropY = walk.floor(dropX, dropZ, state.ty);
    }
    if (!Number.isFinite(dropY)) {
      dropX = state.tx + fx * 4.5;
      dropZ = state.tz + fz * 4.5;
      dropY = walk.floor(dropX, dropZ, state.ty);
    }
    if (!Number.isFinite(dropY)) {
      // Truck is parked inside a demolished building footprint: search outward to nearest walkable ground!
      const safe = findNearestWalkableSpot(state.tx, state.tz, state.ty, state.demolishedZones);
      dropX = safe.x;
      dropZ = safe.z;
      dropY = safe.y;
      relocatedOutsideRuins = true;
    }
    // Frame camera so both character and Dayun truck show cleanly!
    const camYaw = relocatedOutsideRuins
      ? Math.atan2(state.tx - dropX, dropZ - state.tz)
      : wrapAngle(state.tHeading + sideSign * 2.25);
    state.charHeading = relocatedOutsideRuins
      ? camYaw
      : wrapAngle(state.tHeading + sideSign * 0.45);
    state.charHeadingInit = true;
    state.camReady = false;
    walk.setPose(dropX, dropZ, dropY, camYaw, -0.14);
    mountAvatarInCabOrGround();
    syncUI();
    if (canvas && typeof canvas.focus === "function") canvas.focus({ preventScroll: true });
    showTip(
      relocatedOutsideRuins
        ? "已下车并移至废墟外安全路面（按 F 可再次上车）"
        : "已下车，大运重卡停在身旁（按 F 可再次上车）",
      2400
    );
    invalidate();
  }

  // Test if a 3D point falls inside the parked Dayun truck's oriented bounding box (prevents 3P camera clipping into cargo box!)
  function pointInTruckOBB(px, py, pz, pad = 0.55) {
    if (!state.truckSpawned || state.driving) return false;
    if (py < state.ty - 0.2 || py > state.ty + 3.9 + pad) return false;
    const dx = px - state.tx;
    const dz = pz - state.tz;
    const fx = Math.sin(state.tHeading), fz = -Math.cos(state.tHeading);
    const rx = Math.cos(state.tHeading), rz = Math.sin(state.tHeading);
    const localFwd = dx * fx + dz * fz;   // truck spans [-3.85 .. +3.85]
    const localSide = dx * rx + dz * rz;  // truck spans [-1.35 .. +1.35]
    return Math.abs(localFwd) < 3.95 + pad && Math.abs(localSide) < 1.38 + pad;
  }

  function toggleThirdPerson(force) {
    if (state.driving) {
      state.truckCockpitView = !state.truckCockpitView;
      mountAvatarInCabOrGround();
      syncUI();
      showTip(state.truckCockpitView ? "切换为：大运驾驶舱第一人称视角" : "切换为：大运追尾第三人称视角", 1800);
      invalidate();
      return;
    }
    const next = typeof force === "boolean" ? force : !state.thirdPerson;
    state.thirdPerson = next;
    state.camReady = false;
    if (next) {
      loadSkin(state.skinId);
      const [px, pz, footY, yaw] = walk.view;
      state.charHeading = yaw;
      state.charHeadingInit = true;
      state.lastFootX = px;
      state.lastFootZ = pz;
    }
    mountAvatarInCabOrGround();
    syncUI();
    showTip(next ? `第三人称漫步 · 当前皮肤：${getSkinSpec().name}（滚轮可缩放距离）` : "已切换为第一人称视角", 2200);
    invalidate();
  }

  function selectSkin(skinId) {
    if (!validSkinIds.has(skinId)) return;
    state.skinId = skinId;
    try { localStorage.setItem("quyuan_skin", skinId); } catch {}
    loadSkin(skinId);
    if (!state.driving && !state.thirdPerson) {
      state.thirdPerson = true;
      state.camReady = false;
    }
    mountAvatarInCabOrGround();
    syncUI();
    showTip(`已切换皮肤：${getSkinSpec().name}`, 1800);
    invalidate();
  }

  function getSkinSpec() {
    return SKINS.find(s => s.id === state.skinId) || SKINS[0];
  }

  // ---- Animate Character Limbs (Walk / Idle / Seated Driving) ----
  function animateAvatar(dt, now, speed, isRunning, isDriving) {
    const entry = state.avatarModels.get(state.skinId);
    if (!entry) return;
    const { parts, rest } = entry;
    state.idleTime += dt;

    if (isDriving) {
      // Cute seated driving pose gripping steering wheel!
      if (parts.body) {
        parts.body.position.y = rest.body.py;
        parts.body.rotation.set(0.08, 0, -state.tSteer * 0.14);
      }
      if (parts.head) {
        parts.head.rotation.set(0, state.tSteer * 0.45, 0);
      }
      if (parts.legL) parts.legL.rotation.set(-1.32, 0.10, 0);
      if (parts.legR) parts.legR.rotation.set(-1.32, -0.10, 0);
      if (parts.armL) parts.armL.rotation.set(-1.12 + state.tSteer * 0.25, -0.18, 0.12);
      if (parts.armR) parts.armR.rotation.set(-1.12 - state.tSteer * 0.25, 0.18, -0.12);
      return;
    }

    const movingAmt = clamp(speed / 2.2, 0, 1.45);
    const strideFreq = isRunning ? 11.8 : 7.8;
    if (speed > 0.08) {
      state.walkPhase += dt * strideFreq * clamp(speed / (isRunning ? 7.5 : 2.3), 0.45, 1.35);
    } else {
      // Smoothly return phase toward neutral rest
      state.walkPhase *= Math.exp(-dt * 8);
    }

    const s = Math.sin(state.walkPhase);
    const c2 = Math.abs(Math.cos(state.walkPhase));
    const amp = clamp(movingAmt, 0, 1.15);
    const legSwing = (isRunning ? 0.82 : 0.56) * amp;
    const armSwing = (isRunning ? 0.72 : 0.46) * amp;
    const breath = Math.sin(state.idleTime * 2.6) * 0.014;

    if (parts.legL) parts.legL.rotation.set(-s * legSwing, 0, 0);
    if (parts.legR) parts.legR.rotation.set(s * legSwing, 0, 0);
    if (parts.armL) parts.armL.rotation.set(s * armSwing, 0, 0.04 * amp + breath);
    if (parts.armR) parts.armR.rotation.set(-s * armSwing, 0, -0.04 * amp - breath);

    if (parts.body) {
      const bounce = (isRunning ? 0.075 : 0.042) * c2 * amp;
      parts.body.position.y = rest.body.py + bounce + breath * 0.6;
      const leanFwd = (isRunning ? 0.14 : 0.05) * amp;
      const waddle = (state.skinId === "yellow" ? 0.065 : 0.032) * s * amp;
      parts.body.rotation.set(leanFwd, 0, waddle);
    }
    if (parts.head) {
      parts.head.rotation.set(-0.04 * amp + Math.sin(state.idleTime * 1.4) * 0.025, Math.sin(state.idleTime * 0.9) * 0.04, 0);
    }
  }

  // ---- Dayun Heavy Truck Driving Physics ----
  function tickDrive(ctx) {
    const { dt, now, keys, padX, padY, floor, running, drag } = ctx;
    const k = code => Number(keys.has(code));
    const throttle = clamp(k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") - padY, -1, 1);
    const steerIn = clamp(k("KeyA") + k("ArrowLeft") - k("KeyD") - k("ArrowRight") - padX, -1, 1);
    const handbrake = keys.has("Space");

    state.turbo = !!running && throttle > 0.1;
    const maxFwd = state.turbo ? 26.5 : 17.5;
    const maxRev = 7.2;
    const accel = state.turbo ? 16.5 : 10.5;
    const brakeForce = 24.0;

    state.braking = handbrake || (throttle < -0.1 && state.tSpeed > 0.4) || (throttle > 0.1 && state.tSpeed < -0.4);

    if (handbrake) {
      const dec = brakeForce * 1.35 * dt;
      state.tSpeed = Math.abs(state.tSpeed) <= dec ? 0 : state.tSpeed - Math.sign(state.tSpeed) * dec;
    } else if (throttle > 0.05) {
      if (state.tSpeed < 0) state.tSpeed = Math.min(0, state.tSpeed + brakeForce * dt);
      else state.tSpeed = Math.min(maxFwd, state.tSpeed + throttle * accel * dt);
    } else if (throttle < -0.05) {
      if (state.tSpeed > 0) state.tSpeed = Math.max(0, state.tSpeed - brakeForce * dt);
      else state.tSpeed = Math.max(-maxRev, state.tSpeed + throttle * 7.8 * dt);
    } else {
      // Natural heavy-truck rolling resistance
      state.tSpeed *= Math.exp(-dt * 2.1);
      if (Math.abs(state.tSpeed) < 0.04) state.tSpeed = 0;
    }

    // Smooth steering angle (speed-sensitive limit so high-speed driving feels steady!)
    const maxSteer = 0.54 / (1 + Math.abs(state.tSpeed) * 0.032);
    const targetSteer = steerIn * maxSteer;
    state.tSteer += (targetSteer - state.tSteer) * (1 - Math.exp(-dt * 11));
    if (Math.abs(targetSteer) < 1e-4 && Math.abs(state.tSteer) < 1e-3) state.tSteer = 0;

    // Ackermann heavy truck heading update (wheelbase ~ 4.4m)
    const prevHeading = state.tHeading;
    if (Math.abs(state.tSpeed) > 0.05) {
      const yawRate = (state.tSpeed / 4.45) * Math.tan(state.tSteer);
      // steer > 0 (LEFT) decreases heading!
      state.tHeading = wrapAngle(state.tHeading - yawRate * dt);
    }

    // Sub-stepped terrain collision; demolition impact runs AT MOST ONCE per frame outside the sub-step loop!
    const dist = state.tSpeed * dt;
    let moved = false;
    if (Math.abs(dist) > 1e-4) {
      const preStepSpeed = state.tSpeed;
      let blockedByWall = false;
      let hitDeadStop = false;
      const steps = Math.max(1, Math.ceil(Math.abs(dist) / 0.35));
      const subDt = dt / steps;
      const yAlpha = Math.min(1, subDt * 16);
      const tiltAlpha = 1 - Math.exp(-subDt * 10);
      const wallSlideDecay = Math.exp(-subDt * 12);
      const fx = Math.sin(state.tHeading), fz = -Math.cos(state.tHeading);
      for (let i = 0; i < steps; i++) {
        const nx = state.tx + (fx * dist) / steps;
        const nz = state.tz + (fz * dist) / steps;
        const g = probeTruckGround(nx, nz, state.tHeading, state.ty, floor);
        if (g) {
          state.tx = nx;
          state.tz = nz;
          state.ty += (g.y - state.ty) * yAlpha;
          state.tPitch += (g.pitch - state.tPitch) * tiltAlpha;
          state.tRoll += (g.roll - state.tRoll) * tiltAlpha;
          moved = true;
        } else {
          blockedByWall = true;
          // Try gentle wall-slide along X or Z independently so truck glides cleanly along walls!
          const gx = probeTruckGround(nx, state.tz, state.tHeading, state.ty, floor);
          const gz = !gx ? probeTruckGround(state.tx, nz, state.tHeading, state.ty, floor) : null;
          if (gx) {
            state.tx = nx;
            state.ty += (gx.y - state.ty) * yAlpha;
            state.tSpeed *= wallSlideDecay;
            moved = true;
          } else if (gz) {
            state.tz = nz;
            state.ty += (gz.y - state.ty) * yAlpha;
            state.tSpeed *= wallSlideDecay;
            moved = true;
          } else {
            hitDeadStop = true;
            break;
          }
        }
      }
      const demolished = checkTruckBuildingImpact(blockedByWall, preStepSpeed);
      if (demolished) {
        if (hitDeadStop || Math.abs(state.tSpeed) < Math.abs(preStepSpeed) * 0.7) {
          state.tSpeed = preStepSpeed * 0.78;
        }
      } else if (hitDeadStop) {
        // Soft bump stop against non-destructible obstacle
        state.tSpeed *= -0.18;
      }
    }

    // Wheel spin & expressive heavy cab suspension pitch/roll
    state.tWheelSpin += (state.tSpeed * dt) / 0.54;
    const targetSuspPitch = state.braking ? -0.048 : (throttle > 0.1 ? 0.028 * (state.turbo ? 1.45 : 1) : 0);
    const targetSuspRoll = -state.tSteer * clamp(state.tSpeed / 14, -1, 1) * 0.085;
    state.tSuspPitch += (targetSuspPitch - state.tSuspPitch) * (1 - Math.exp(-dt * 7));
    state.tSuspRoll += (targetSuspRoll - state.tSuspRoll) * (1 - Math.exp(-dt * 7));
    if (Math.abs(targetSuspPitch) < 1e-4 && Math.abs(state.tSuspPitch) < 1e-3) state.tSuspPitch = 0;
    if (Math.abs(targetSuspRoll) < 1e-4 && Math.abs(state.tSuspRoll) < 1e-3) state.tSuspRoll = 0;

    // Brake taillights brighten dramatically when braking!
    for (const tl of state.truckTaillights) {
      if (tl.material && "emissiveIntensity" in tl.material) {
        tl.material.emissiveIntensity = state.braking ? 5.2 : (state.lightsOn ? 1.8 : 0.7);
      }
    }

    syncTruckTransform();

    if (moved && now - state.lastTruckShadow > 90) {
      renderer.shadowMap.needsUpdate = true;
      state.lastTruckShadow = now;
    }

    // Follow camera yaw gently behind truck when not dragging mouse!
    let camYaw = ctx.yaw;
    let camPitch = ctx.pitch;
    if (!drag) {
      if (state.truckCockpitView) {
        camYaw = lerpAngle(camYaw, state.tHeading, 1 - Math.exp(-dt * 9));
        camPitch += (-0.05 - camPitch) * (1 - Math.exp(-dt * 4));
      } else if (Math.abs(state.tSpeed) > 0.35) {
        // Follow behind forward direction (or stay oriented smoothly when reversing)
        const desiredYaw = state.tSpeed >= -0.2 ? state.tHeading : wrapAngle(state.tHeading + Math.PI);
        camYaw = lerpAngle(camYaw, desiredYaw, 1 - Math.exp(-dt * 4.5));
        camPitch += (-0.18 - camPitch) * (1 - Math.exp(-dt * 2.5));
      } else {
        // Rotate camera delta with truck heading gently
        camYaw = wrapAngle(camYaw + wrapAngle(state.tHeading - prevHeading));
      }
    }

    // Update live HUD speedometer
    updateDriveHUD();

    return {
      x: state.tx,
      z: state.tz,
      foot: state.ty,
      eye: state.ty + 2.55,
      yaw: camYaw,
      pitch: clamp(camPitch, -1.25, 0.85),
    };
  }

  // ---- 3P Camera Wall-Clipping Outward Raycast ----
  // Shoots FROM player head/pivot OUTWARD toward desired camera position and uses the CLOSEST
  // solid obstacle hit (campus buildings, terrain, parked truck) with safety pull-in margin.
  const CAM_COLLIDER_GROUPS = new Set([
    "Landmarks", "Teaching", "Residence", "Housing", "Sports", "Terrain", "Paths",
  ]);
  const _camOrigin = new THREE.Vector3();
  const _camDesired = new THREE.Vector3();
  const _camTarget = new THREE.Vector3();
  const _camRayDir = new THREE.Vector3();
  const _camHits = [];

  function resolveCameraCollision(origin, desiredPos, minDist, margin, floorFn, refFootY, checkTruck) {
    _camRayDir.copy(desiredPos).sub(origin);
    const fullDist = _camRayDir.length();
    if (fullDist <= 1e-4) return false;
    _camRayDir.multiplyScalar(1 / fullDist);

    let closestHit = fullDist;
    const fineList = host.fineBuildings || [];

    // 1. Outward 3D raycast against solid campus buildings/terrain (prefiltered by asset AABB)
    if (host.assets) {
      state.raycaster.set(origin, _camRayDir);
      state.raycaster.near = 0.15;
      state.raycaster.far = fullDist;
      for (const asset of host.assets.values()) {
        if (!asset || !asset.nodes || !asset.nodes.length || asset.visible === false) continue;
        if (state.demolishedIds.has(asset.id)) continue;
        if (asset.group && !CAM_COLLIDER_GROUPS.has(asset.group)) continue;
        if (asset.box && !state.raycaster.ray.intersectsBox(asset.box)) continue;

        const fineEntry = fineList.find(fb => fb.id === asset.id);
        const fineActive = !!(fineEntry && fineEntry.active);
        const targets = [];
        for (let i = 0; i < asset.nodes.length; i++) {
          const n = asset.nodes[i];
          if (!n || !n.isMesh) continue;
          if (!n.visible && !fineActive) continue;
          const m = Array.isArray(n.material) ? n.material[0] : n.material;
          if (m && m.transparent && m.opacity < 0.85) continue;
          targets.push(n);
        }
        if (!targets.length) continue;

        _camHits.length = 0;
        state.raycaster.far = closestHit;
        state.raycaster.intersectObjects(targets, false, _camHits);
        for (let i = 0; i < _camHits.length; i++) {
          const hit = _camHits[i];
          if (hit.distance >= closestHit) break;
          // When inside/passing through an active fine-LOD archway, skip coarse-shell hits that sit on walkable floor
          if (fineActive && floorFn) {
            const hp = hit.point;
            const fy = floorFn(hp.x, hp.z, refFootY + 0.5);
            if (Number.isFinite(fy) && Math.abs(fy - refFootY) < 1.25 && hp.y - fy < 2.6) {
              continue;
            }
          }
          closestHit = hit.distance;
          break; // hits are sorted nearest-first by Three.js Raycaster
        }
      }
    }

    // 2. Outward march from origin toward closestHit for parked Dayun truck OBB (always picks CLOSEST hit!)
    if (checkTruck && state.truckSpawned && !state.driving) {
      const step = 0.22;
      for (let t = 0.35; t < closestHit; t += step) {
        const px = origin.x + _camRayDir.x * t;
        const py = origin.y + _camRayDir.y * t;
        const pz = origin.z + _camRayDir.z * t;
        if (pointInTruckOBB(px, py, pz, 0.35)) {
          closestHit = Math.min(closestHit, t);
          break;
        }
      }
    }

    const obstructed = closestHit < fullDist - 1e-4;
    if (obstructed) {
      const safeDist = clamp(closestHit - margin, minDist, fullDist);
      desiredPos.copy(origin).addScaledVector(_camRayDir, safeDist);
    }
    return obstructed;
  }

  // ---- Per-frame Hook Called Right Before Rendering ----
  function afterStep(ctx) {
    const { dt, now, x, z, foot, yaw, pitch, vx, vz, sit, story, running, floor, camera: cam } = ctx;
    const vfxActive = updateDemolitionVFX(dt);
    state.inStory = !!story;

    // Cleanly exit driving mode & hide HUD/avatar whenever story mode ("最后一次下课") or study mode activates
    if (story || sit) {
      if (state.rallyActive) stopRally(true);
      if (state.driving) {
        state.driving = false;
        state.truckCockpitView = false;
        state.tSpeed = 0;
        state.tSteer = 0;
        state.braking = false;
        state.turbo = false;
        state.drawerOpen = false;
        state.passportOpen = false;
        state.camReady = false;
        state.truckOpToken++;
        mountAvatarInCabOrGround();
        syncUI();
      } else if (state.passportOpen || state.drawerOpen) {
        state.passportOpen = false;
        state.drawerOpen = false;
        syncUI();
      }
      if (state.snapOpen) closeSnapModal();
      state.avatarRoot.visible = false;
      return vfxActive;
    }

    // Update all four lamps, with a wakeup on the next flash edge.
    updateTruckHazards(now);

    // Throttled campus landmark check-in (works on foot & while driving Dayun truck!)
    checkPassportProximity(state.driving ? state.tx : x, state.driving ? state.tz : z, now);

    // 1. Driving Dayun Heavy Truck
    if (state.driving && state.truckLoaded) {
      mountAvatarInCabOrGround();
      animateAvatar(dt, now, Math.abs(state.tSpeed), false, true);
      const rallyActive = updateRally(dt, now);

      let camSettling = false;
      if (state.truckCockpitView) {
        // Cab driver's eye camera looking out through the big Dayun windshield!
        const fx = Math.sin(state.tHeading), fz = -Math.cos(state.tHeading);
        const lx = -Math.cos(state.tHeading), lz = -Math.sin(state.tHeading);
        cam.position.set(
          state.tx + fx * 2.25 + lx * 0.56,
          state.ty + 2.52,
          state.tz + fz * 2.25 + lz * 0.56
        );
        cam.rotation.set(pitch, -yaw, 0, "YXZ");
      } else {
        // Smooth epic third-person chase camera behind the Dayun Heavy Truck!
        const focusY = state.ty + 2.45;
        const effPitch = clamp(pitch, -1.15, 0.45);
        const dist = state.camDistTruck;
        _camOrigin.set(state.tx, focusY + 0.2, state.tz);
        _camDesired.set(
          state.tx - Math.sin(yaw) * Math.cos(effPitch) * dist,
          focusY - Math.sin(effPitch) * dist + 1.15,
          state.tz + Math.cos(yaw) * Math.cos(effPitch) * dist
        );
        const truckObstructed = resolveCameraCollision(
          _camOrigin, _camDesired, 4.2, 0.55,
          (gx, gz, gy) => truckFloor(gx, gz, gy, floor), state.ty, false
        );
        // Keep camera cleanly above campus ground
        const groundAtCam = truckFloor(_camDesired.x, _camDesired.z, focusY, floor);
        if (Number.isFinite(groundAtCam)) {
          _camDesired.y = Math.max(_camDesired.y, groundAtCam + 0.85);
        }
        _camTarget.set(
          state.tx + Math.sin(state.tHeading) * 2.2,
          focusY + 0.2,
          state.tz - Math.cos(state.tHeading) * 2.2
        );
        if (!state.camReady) {
          state.camPos.copy(_camDesired);
          state.camTarget.copy(_camTarget);
          state.camReady = true;
        } else {
          const curD2 = state.camPos.distanceToSquared(_camOrigin);
          const desD2 = _camDesired.distanceToSquared(_camOrigin);
          if (truckObstructed && desD2 < curD2) {
            state.camPos.copy(_camDesired);
          } else {
            state.camPos.lerp(_camDesired, 1 - Math.exp(-dt * 12));
          }
          state.camTarget.lerp(_camTarget, 1 - Math.exp(-dt * 12));
        }
        camSettling =
          state.camPos.distanceToSquared(_camDesired) > 1e-4 ||
          state.camTarget.distanceToSquared(_camTarget) > 1e-4;
        cam.position.copy(state.camPos);
        if (state.camShake > 0.005) {
          const sh = state.camShake;
          cam.position.x += (Math.random() - 0.5) * sh;
          cam.position.y += (Math.random() - 0.5) * sh * 0.85;
          cam.position.z += (Math.random() - 0.5) * sh;
        }
        cam.lookAt(state.camTarget);
      }

      // Keep rendering smoothly while moving/steering/settling/debris flying/rally running, and sleep when parked idle!
      return (
        rallyActive ||
        vfxActive ||
        camSettling ||
        Math.abs(state.tSpeed) > 0.03 ||
        Math.abs(state.tSteer) > 0.01 ||
        Math.abs(state.tSuspPitch) > 0.002 ||
        Math.abs(state.tSuspRoll) > 0.002 ||
        now < state.hornUntil
      );
    }

    // 2. Third-Person On-Foot Campus Walk
    if (state.thirdPerson) {
      if (!state.avatarModels.has(state.skinId)) loadSkin(state.skinId);
      mountAvatarInCabOrGround();

      const speed = Math.hypot(vx, vz);
      state.smoothSpeed += (speed - state.smoothSpeed) * (1 - Math.exp(-dt * 12));

      if (!state.charHeadingInit) {
        state.charHeading = yaw;
        state.charHeadingInit = true;
      }
      if (speed > 0.14) {
        // Character turns smoothly to face actual movement direction (Genshin / GTA 3P feel!)
        const moveHeading = Math.atan2(vx, -vz);
        state.charHeading = lerpAngle(state.charHeading, moveHeading, 1 - Math.exp(-dt * 13));
      }

      state.avatarRoot.position.set(x, foot, z);
      state.avatarRoot.rotation.set(0, Math.PI - state.charHeading, 0);
      animateAvatar(dt, now, state.smoothSpeed, running, false);

      // Update shadow gently when moving
      if (speed > 0.12 && now - state.lastTruckShadow > 120) {
        renderer.shadowMap.needsUpdate = true;
        state.lastTruckShadow = now;
      }

      // Compute smooth 3P orbit camera behind character with outward wall-clipping raycast!
      const spec = getSkinSpec();
      const targetY = foot + spec.camTargetY;
      const effPitch = clamp(pitch, -1.18, 0.55);
      const d = state.camDistFoot;
      const dirX = -Math.sin(yaw) * Math.cos(effPitch);
      const dirZ = Math.cos(yaw) * Math.cos(effPitch);
      const dirY = -Math.sin(effPitch);

      _camOrigin.set(x, targetY, z);
      _camDesired.set(
        x + dirX * d,
        targetY + dirY * d + 0.35,
        z + dirZ * d
      );

      // Shoot outward from player head/pivot toward desiredPos, clamping to closest solid obstacle!
      const obstructed = resolveCameraCollision(
        _camOrigin, _camDesired, 0.75, 0.40, floor, foot, true
      );

      const camGround = floor(_camDesired.x, _camDesired.z, foot + 0.5);
      if (Number.isFinite(camGround)) {
        _camDesired.y = Math.max(_camDesired.y, camGround + 0.48);
      } else {
        _camDesired.y = Math.max(_camDesired.y, foot + 0.85);
      }

      _camTarget.set(x, targetY, z);
      if (!state.camReady) {
        state.camPos.copy(_camDesired);
        state.camTarget.copy(_camTarget);
        state.camReady = true;
      } else {
        // Snap inward immediately when blocked by a wall (zero 1-frame wall clip), ease outward smoothly!
        const curD2 = state.camPos.distanceToSquared(_camOrigin);
        const desD2 = _camDesired.distanceToSquared(_camOrigin);
        if (obstructed && desD2 < curD2) {
          state.camPos.copy(_camDesired);
        } else {
          state.camPos.lerp(_camDesired, 1 - Math.exp(-dt * 15));
        }
        state.camTarget.lerp(_camTarget, 1 - Math.exp(-dt * 15));
      }
      cam.position.copy(state.camPos);
      cam.lookAt(state.camTarget);

      // Keep smooth animation loop alive while walking, debris tumbling, hazards blinking, or camera settling
      return vfxActive || state.smoothSpeed > 0.04 || state.camPos.distanceToSquared(_camDesired) > 1e-4;
    }

    // 3. First-Person Walk (hide avatar; parked Dayun truck & demolition debris remain visible!)
    state.avatarRoot.visible = false;
    return vfxActive;
  }

  // ---- Build Native Frosted-Glass UI Inside #walkUI ----
  function injectUI() {
    const style = document.createElement("style");
    style.textContent = `
      #walkTools button.ex-active{background:rgba(249,207,133,.94);color:#173136;border-color:#fff2cc}
      #exPassportBtn{position:relative;overflow:visible}
      #exPassBadge{position:absolute;top:-5px;right:-5px;padding:1px 5px;border-radius:99px;font:700 10px/1.35 "Segoe UI","PingFang SC",sans-serif;font-style:normal;font-variant-numeric:tabular-nums;background:var(--gold);color:#143035;box-shadow:0 1px 5px rgba(0,0,0,.38);pointer-events:none;letter-spacing:0;border:1px solid #fff3cf}
      #exPassBadge.ex-done{background:linear-gradient(135deg,#f9cf85,#6ee7d4);color:#0f2a2e;border-color:#e8fffb}
      #exDrawer{position:absolute;right:calc(var(--gap) + 98px);top:calc(var(--safeTop) + 72px);width:264px;padding:14px 15px 15px;border-radius:18px;z-index:8;pointer-events:auto;color:#fff}
      #exDrawer header,#exPassportPanel header{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;gap:8px}
      #exDrawer h3,#exPassportPanel h3{font-size:15px;font-weight:700;letter-spacing:.04em;color:var(--gold)}
      #exDrawer .ex-close,#exPassportPanel .ex-close{width:30px;height:30px;border-radius:9px;background:#ffffff14;color:#fff;flex-shrink:0}
      #exDrawer .ex-close:hover,#exPassportPanel .ex-close:hover{background:#ffffff2c}

      #exPassportPanel{position:absolute;right:calc(var(--gap) + 98px);top:calc(var(--safeTop) + 72px);width:320px;max-height:calc(100dvh - 118px);display:flex;flex-direction:column;padding:14px 15px 14px;border-radius:18px;z-index:8;pointer-events:auto;color:#fff;-webkit-backdrop-filter:blur(16px) saturate(1.1);backdrop-filter:blur(16px) saturate(1.1)}
      .ex-pass-head{display:flex;align-items:center;gap:8px;min-width:0}
      .ex-pass-pill{font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;background:rgba(249,207,133,.18);color:var(--gold);border:1px solid rgba(249,207,133,.42);font-variant-numeric:tabular-nums;white-space:nowrap}
      .ex-pass-pill.ex-done{background:linear-gradient(135deg,#f9cf85,#6ee7d4);color:#102c30;border-color:#e6fff9}
      .ex-pass-bar{height:5px;border-radius:99px;background:#ffffff1e;overflow:hidden;margin-bottom:10px;flex-shrink:0}
      .ex-pass-bar span{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#f9cf85,#5eead4);transition:width .28s ease}
      .ex-pass-list{display:flex;flex-direction:column;gap:6px;overflow-y:auto;overscroll-behavior:contain;padding-right:2px;margin-bottom:10px;scrollbar-width:thin;flex:1;min-height:0}
      .ex-pass-item{display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:12px;background:#ffffff0f;border:1px solid #ffffff1c;transition:background .15s,border-color .15s}
      .ex-pass-item.visited{background:rgba(94,234,212,.11);border-color:rgba(126,232,216,.36)}
      .ex-pass-dot{width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0;border:1.5px solid #ffffff38;color:#9eb5b0;background:#ffffff0a}
      .ex-pass-item.visited .ex-pass-dot{background:linear-gradient(135deg,#f9cf85,#6ee7d4);border-color:#e9fffb;color:#112e32}
      .ex-pass-meta{flex:1;min-width:0}
      .ex-pass-meta b{display:block;font-size:13px;line-height:1.25;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ex-pass-meta small{display:block;font-size:11px;line-height:1.25;color:#bdd1cd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ex-go-btn{height:28px;padding:0 10px;border-radius:9px;background:#ffffff1a;border:1px solid #ffffff2c;color:#fff;font-size:12px;font-weight:600;flex-shrink:0}
      .ex-go-btn:hover{background:var(--gold);color:#163136;border-color:#fff1ca}
      .ex-pass-foot{display:grid;grid-template-columns:1fr auto;gap:7px;flex-shrink:0}
      .ex-pass-foot .ex-btn{height:36px;font-size:12.5px}
      #exSnapCardBtn{grid-column:1 / -1;color:#fff9ed !important;background:linear-gradient(135deg,rgba(185,65,48,.88),rgba(140,44,34,.92));border:1px solid rgba(255,218,145,.55);font-weight:700;box-shadow:0 3px 12px rgba(140,44,34,.36)}
      #exSnapCardBtn:hover{color:#fff9ed !important;background:linear-gradient(135deg,rgba(208,76,56,.96),rgba(160,52,40,.98));border-color:rgba(255,228,168,.85);box-shadow:0 4px 16px rgba(185,65,48,.48)}
      #exSnapDrawerBtn{color:#fff9ed !important;background:linear-gradient(135deg,rgba(185,65,48,.88),rgba(140,44,34,.92));border:1px solid rgba(255,218,145,.55);font-weight:700;box-shadow:0 3px 12px rgba(140,44,34,.32)}
      #exSnapDrawerBtn:hover{color:#fff9ed !important;background:linear-gradient(135deg,rgba(208,76,56,.96),rgba(160,52,40,.98));border-color:rgba(255,228,168,.85)}
      .ex-pass-foot .ex-reset{padding:0 12px;color:#d6e4e1}
      .ex-pass-foot .ex-reset.confirm{background:#b63428;border-color:#f28479;color:#fff}

      #exSnapModal{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:calc(14px + env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom)) calc(14px + env(safe-area-inset-left));background:rgba(7,19,24,.74);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);pointer-events:auto;color:#fff}
      .ex-snap-card{width:min(440px,100%);max-height:calc(100dvh - 28px);display:flex;flex-direction:column;border-radius:20px;overflow:hidden;background:rgba(16,38,45,.92);-webkit-backdrop-filter:blur(18px) saturate(1.1);backdrop-filter:blur(18px) saturate(1.1);border:1px solid rgba(255,222,158,.32);box-shadow:0 24px 64px rgba(0,0,0,.62)}
      .ex-snap-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.12);flex-shrink:0}
      .ex-snap-head h3{margin:0;font-size:15px;font-weight:700;letter-spacing:.04em;color:var(--gold)}
      .ex-snap-head .ex-close{width:30px;height:30px;border-radius:9px;background:#ffffff14;color:#fff;flex-shrink:0}
      .ex-snap-head .ex-close:hover{background:#ffffff2c}
      .ex-snap-body{padding:14px 16px 16px;overflow:auto;display:flex;flex-direction:column;align-items:center;gap:11px;text-align:center}
      #exSnapPreview{display:block;max-width:100%;max-height:min(58dvh,500px);width:auto;height:auto;border-radius:10px;box-shadow:0 14px 36px rgba(0,0,0,.48);background:#f6efe2;-webkit-touch-callout:default;user-select:auto}
      .ex-snap-info{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}
      .ex-snap-hint{margin:0;font-size:12px;line-height:1.5;color:#cfe0dd;padding:7px 12px;border-radius:10px;background:rgba(249,207,133,.11);border:1px solid rgba(249,207,133,.24);width:100%}
      .ex-snap-actions{display:flex;gap:8px;width:100%;justify-content:center}
      .ex-snap-actions .ex-btn{flex:1;height:40px;font-size:13.5px}
      @keyframes exHazardPulse{0%,100%{background:rgba(255,168,26,.96);border-color:#ffe4a0;box-shadow:0 0 12px rgba(255,166,20,.58)}50%{background:rgba(184,96,12,.76);border-color:rgba(255,196,102,.52);box-shadow:none}}
      @media(prefers-reduced-motion:reduce){#exDriveHUD button.ex-hazard{animation:none!important}}

      .ex-skins{display:grid;grid-template-columns:repeat(2,1fr);gap:9px;margin-bottom:11px}
      .ex-card{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 6px 9px;border-radius:14px;background:#ffffff12;border:1.5px solid #ffffff26;color:#fff;cursor:pointer;transition:transform .14s,border-color .14s,background .14s}
      .ex-card:hover{background:#ffffff22;transform:translateY(-1px)}
      .ex-card[aria-pressed=true]{background:rgba(249,207,133,.20);border-color:var(--gold);box-shadow:0 0 0 1px var(--gold)}
      .ex-card img{width:82px;height:82px;border-radius:12px;object-fit:cover;background:#ffffff18;display:block}
      .ex-card b{font-size:13px;line-height:1.2}
      .ex-card small{font-size:11px;color:#c9dbd7;line-height:1.1}
      .ex-row{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:6px}
      .ex-btn{height:38px;border-radius:11px;background:#ffffff18;border:1px solid #ffffff2a;color:#fff;font-size:13px;font-weight:600;padding:0 10px}
      .ex-btn:hover{background:#ffffff2e;color:#fff}
      .ex-btn.gold{background:var(--gold);color:#173236;border-color:#ffeaad}
      .ex-btn.gold:hover{background:#ffe2a6;color:#173236}
      .ex-note{font-size:11px;color:#b8ccc8;margin-top:9px;line-height:1.45}

      #exDriveHUD{position:absolute;left:50%;bottom:calc(var(--safeBottom) + 12px);transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:8px 12px 8px 15px;border-radius:18px;pointer-events:auto;z-index:7;white-space:nowrap}
      body.ex-driving #walkTip{bottom:calc(var(--safeBottom) + 76px);z-index:9}
      #exDriveHUD .ex-spd{display:flex;align-items:baseline;gap:4px;padding-right:9px;border-right:1px solid #ffffff2b;font-variant-numeric:tabular-nums}
      #exDriveHUD .ex-spd strong{font-size:24px;line-height:1;color:var(--gold);min-width:34px;text-align:right}
      #exDriveHUD .ex-spd span{font-size:11px;color:#c7dad6}
      #exDriveHUD .ex-gear{font-size:12px;font-weight:700;padding:3px 7px;border-radius:7px;background:#ffffff1a;color:#fff;font-variant-numeric:tabular-nums}
      #exDriveHUD .ex-gear.turbo{background:#d93829;color:#fff}
      #exDriveHUD .ex-demo-badge{background:rgba(176,58,42,.88);color:#ffebc4;border:1px solid rgba(255,204,148,.42)}
      #exDriveHUD button{height:36px;padding:0 11px;border-radius:11px;background:#ffffff1a;border:1px solid #ffffff28;color:#fff;font-size:13px;font-weight:600}
      #exDriveHUD button:hover{background:#ffffff30}
      #exDriveHUD button.ex-on{background:var(--gold);color:#173236;border-color:#ffe7a6}
      #exDriveHUD button.ex-hazard{background:rgba(255,168,26,.96);color:#1b1202;border-color:#ffe4a0;font-weight:700;animation:exHazardPulse .556s ease-in-out infinite}
      #exDriveHUD button.ex-restore-hot{background:linear-gradient(135deg,#f9cf85 0%,#6ee7d4 100%);color:#102c30;border-color:#eafffb;font-weight:700;box-shadow:0 2px 10px rgba(94,234,212,.28)}
      #exDriveHUD button.ex-restore-hot:hover{filter:brightness(1.06);color:#102c30}
      #exDriveHUD button.ex-rally-on{background:linear-gradient(135deg,rgba(249,207,133,.96),rgba(94,234,212,.94));color:#102b30;border-color:#ebfffb;font-weight:700;box-shadow:0 2px 12px rgba(94,234,212,.34)}
      #exDriveHUD button.ex-rally-on:hover{filter:brightness(1.06);color:#102b30}
      #exDriveHUD button.ex-exit{background:#b63428;border-color:#e86a5e;color:#fff}
      #exRallyHUD{position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 60px);transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:7px 14px;border-radius:999px;background:rgba(15,35,42,.86);border:1px solid rgba(249,207,133,.52);box-shadow:0 8px 28px rgba(6,18,24,.42);-webkit-backdrop-filter:blur(16px) saturate(1.1);backdrop-filter:blur(16px) saturate(1.1);color:#fff9ed;font-size:13px;font-weight:600;white-space:nowrap;pointer-events:none;z-index:8;max-width:calc(100vw - 24px)}
      .ex-rally-nav{display:inline-flex;align-items:center;gap:5px;min-width:0}
      .ex-rally-step{color:var(--gold);font-weight:700;font-variant-numeric:tabular-nums}
      .ex-rally-target{color:#fff;font-weight:700}
      .ex-rally-dist{color:#86f3e2;font-variant-numeric:tabular-nums;font-weight:700}
      .ex-rally-arrow{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:rgba(249,207,133,.20);border:1px solid rgba(249,207,133,.48);color:#ffe49c;font-size:13px;line-height:1;font-weight:700;flex-shrink:0;will-change:transform}
      .ex-rally-clock{display:inline-flex;align-items:center;gap:8px;padding-left:10px;border-left:1px solid rgba(255,255,255,.22);font-variant-numeric:tabular-nums}
      .ex-rally-time{font-size:15px;font-weight:700;color:#ffe08a;letter-spacing:.03em;min-width:60px;text-align:right}
      .ex-rally-best{font-size:11.5px;color:#b8dad4;font-weight:600}
      body.ex-driving .walk-dock{display:none!important}
      body.ex-driving #journey{display:none!important}
      body.instudy #exDrawer,body.instudy #exPassportPanel,body.instudy #exDriveHUD,body.instudy #exRallyHUD,body.instudy #exSnapModal,body.instudy #exViewBtn,body.instudy #exSkinBtn,body.instudy #exTruckBtn,body.instudy #exPassportBtn{display:none!important}
      @media(max-height:740px) and (min-width:741px){
        #walkTools{gap:5px;top:calc(var(--safeTop) + 60px)}
        #walkTools button.glass{min-height:35px;font-size:13px;padding:0 10px}
      }
      @media(max-height:620px) and (min-width:741px){
        #walkTools{grid-template-columns:repeat(2,84px);max-width:176px;gap:5px}
        #exDrawer,#exPassportPanel{right:calc(var(--gap) + 184px);top:calc(var(--safeTop) + 58px);max-height:calc(100dvh - 76px)}
      }

      @media(max-width:740px),(max-height:570px),(pointer:coarse){
        #walkTools{gap:5px}
        #walkTools button.glass{min-height:44px;font-size:11px;gap:3px;padding:4px 0}
        #exPassBadge{top:-4px;right:-4px;padding:1px 4px;font-size:9px}
        #exDrawer{right:68px;top:calc(var(--safeTop) + 66px);width:min(248px,calc(100vw - 82px));max-height:calc(100dvh - 88px);overflow:auto;padding:11px 12px}
        #exPassportPanel{left:50%;right:auto;top:50%;transform:translate(-50%,-50%);width:min(352px,calc(100vw - 26px));max-height:min(78dvh,calc(100dvh - 34px));padding:13px 13px 12px;z-index:11}
        .ex-card img{width:64px;height:64px}
        #exDriveHUD{bottom:calc(var(--safeBottom) + 148px);padding:6px 8px 6px 10px;gap:4px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px)}
        #exDriveHUD .ex-spd{padding-right:6px}
        #exDriveHUD .ex-spd strong{font-size:18px;min-width:26px}
        #exDriveHUD button{height:33px;padding:0 7px;font-size:11.5px}
        #exRallyHUD{padding:6px 11px;gap:6px;font-size:11.5px}
        .ex-rally-arrow{width:18px;height:18px;font-size:11.5px}
      }
      @media(max-width:740px) and (min-height:501px){
        #exRallyHUD{top:calc(var(--safeTop) + 102px);left:calc(50% + 18px);max-width:calc(100vw - 168px);flex-direction:column;gap:3px;border-radius:16px;padding:6px 9px;font-size:11px}
        .ex-rally-clock{padding-left:0;border-left:none;border-top:1px solid rgba(255,255,255,.16);padding-top:3px;width:100%;justify-content:center}
        .ex-rally-time{font-size:13.5px;min-width:auto}
        .ex-rally-best{font-size:10.5px}
      }
      @media(max-width:740px) and (max-height:800px){
        #walkTools{grid-template-columns:repeat(2,46px);max-width:102px;gap:5px;top:calc(var(--safeTop) + 64px)}
        #walkTools button.glass{min-width:46px;width:46px;min-height:42px;font-size:11px;gap:2px;padding:4px 0;border-radius:13px}
        #exDrawer{right:116px;width:min(244px,calc(100vw - 128px))}
      }
      @media(max-width:540px) and (min-height:501px){
        #exDriveHUD{bottom:calc(var(--safeBottom) + 196px)}
        body.ex-driving #walkTip{bottom:calc(var(--safeBottom) + 296px)}
      }
      @media(max-height:500px){
        #exDrawer{right:max(106px,calc(env(safe-area-inset-right) + 102px));top:calc(var(--safeTop) + 54px);width:min(248px,calc(100vw - 120px));max-height:calc(100dvh - 66px)}
        #exPassportPanel{width:min(430px,calc(100vw - 32px));max-height:calc(100dvh - 24px);padding:10px 12px}
        #exPassportPanel header{margin-bottom:7px}
        .ex-pass-bar{margin-bottom:7px}
        .ex-pass-item{padding:5px 8px}
        .ex-pass-foot{display:flex;gap:6px}
        .ex-pass-foot .ex-btn{flex:1;height:33px;font-size:11.5px;padding:0 8px}
        .ex-pass-foot .ex-reset{flex:0 0 auto;padding:0 10px}
        .ex-snap-card{width:min(620px,calc(100vw - 28px));max-height:calc(100dvh - 20px)}
        .ex-snap-head{padding:8px 14px}
        .ex-snap-body{flex-direction:row;align-items:center;justify-content:center;gap:14px;padding:10px 14px 12px;text-align:left}
        #exSnapPreview{max-height:calc(100dvh - 88px);max-width:44%}
        .ex-snap-info{flex:1;align-items:stretch;min-width:0}
        .ex-snap-actions .ex-btn{height:36px;font-size:12.5px}
        #exDriveHUD{left:auto;right:max(106px,calc(env(safe-area-inset-right) + 102px));transform:none;bottom:max(12px,env(safe-area-inset-bottom));max-width:calc(100vw - 334px);padding:5px 7px 5px 9px;gap:4px;flex-wrap:nowrap}
        #exDriveHUD .ex-spd{padding-right:6px}
        #exDriveHUD .ex-spd strong{font-size:17px;min-width:26px}
        #exDriveHUD .ex-demo-badge{display:none!important}
        #exDriveHUD button{height:31px;padding:0 7px;font-size:11.5px;border-radius:9px}
        #exRallyHUD{top:calc(var(--safeTop) + 44px);left:50%;max-width:calc(100vw - 220px);flex-direction:row;gap:8px;border-radius:999px;padding:5px 11px;font-size:11.5px}
        .ex-rally-clock{padding-left:8px;border-left:1px solid rgba(255,255,255,.22);border-top:none;padding-top:0;width:auto}
        .ex-rally-time{font-size:13px;min-width:50px}
        .ex-rally-best{font-size:10.5px}
        body.ex-driving #walkTip{bottom:calc(max(12px,env(safe-area-inset-bottom)) + 50px)}
      }
      @media(max-height:500px) and (max-width:599px){
        #exDriveHUD{left:50%;right:auto;transform:translateX(-50%);max-width:calc(100vw - 196px);flex-wrap:wrap}
      }
    @media(max-width:400px),(max-height:500px){.ex-rally-word{display:none}}
/* Reserve separate touch lanes for navigation, driving and the stick. */
@media(max-width:540px) and (min-height:501px) and (max-height:800px){
 body.ex-driving #exDriveHUD{left:auto;right:max(12px,env(safe-area-inset-right));bottom:calc(var(--safeBottom) + 8px);transform:none;width:min(246px,calc(100vw - 154px));max-width:none;gap:5px;padding:7px;border-radius:16px}
 body.ex-driving #exDriveHUD button{min-width:42px;height:36px;padding:0 7px}
 body.ex-driving #exDemoBadge{display:none!important}
 body.ex-driving #walkTip{bottom:calc(var(--safeBottom) + 165px);max-width:calc(100vw - 132px)}
 body.ex-driving #exRallyHUD{top:calc(var(--safeTop) + 172px);left:max(12px,env(safe-area-inset-left));width:min(235px,calc(100vw - 132px));max-width:none;transform:none}
 body.ex-driving .back-index{top:calc(env(safe-area-inset-top,0px) + 72px);left:max(12px,env(safe-area-inset-left));transform:none}
 body.ex-driving .back-index a{padding:8px 10px}
 body.ex-driving #walkUI .walk-map{top:calc(var(--safeTop) + 100px);width:62px;height:62px}
 body.ex-driving #exRallyHUD .ex-rally-nav>span:first-child{white-space:normal;line-height:1.35}
}
@media(max-height:500px){
 body.ex-driving .back-index{top:calc(env(safe-area-inset-top) + 12px);left:55%;transform:translateX(-50%)}
 body.ex-driving .back-index a{padding:9px 10px}
 body.ex-driving #exRallyHUD{top:calc(env(safe-area-inset-top) + 60px);max-width:calc(100vw - 232px);width:max-content;justify-content:center}
 body.ex-driving #walkTools{top:calc(var(--safeTop) + 53px);gap:4px}
 body.ex-driving #exDriveHUD{bottom:max(25px,env(safe-area-inset-bottom));left:calc(118px + env(safe-area-inset-left));right:calc(120px + env(safe-area-inset-right));max-width:none;width:fit-content;transform:none;margin-inline:auto;flex-wrap:wrap;gap:4px;justify-content:center}
 body.ex-driving #walkUI #sprint{left:max(14px,env(safe-area-inset-left));bottom:calc(var(--safeBottom) + 112px);min-width:0;height:36px;padding:0 12px}
 body.ex-driving #exDriveHUD button{min-width:40px;height:35px}
}
@media(max-height:500px) and (max-width:640px){
 body.ex-driving #exRallyHUD{flex-wrap:wrap;max-width:calc(100vw - 235px);gap:4px 7px}
 body.ex-driving #exRallyBest{display:none}
 body.ex-driving #exRallyHUD .ex-rally-nav>span:first-child{white-space:normal}
 body.ex-driving #exDriveHUD{border-radius:15px}
}
@media(max-height:500px) and (max-width:500px){
 body.ex-driving .back-index{display:none}
 body.ex-driving #exDriveHUD{left:100px;right:114px}
 body.ex-driving #exRallyHUD{left:103px;transform:none;max-width:calc(100vw - 222px);border-radius:12px}
}
`;
document.head.appendChild(style);

    const tools = document.getElementById("walkTools");
    const walkUI = document.getElementById("walkUI");
    if (!tools || !walkUI) return;

    function bindBtn(btn, handler) {
      if (!btn) return;
      btn.onclick = e => {
        btn.blur();
        if (canvas && typeof canvas.focus === "function") {
          canvas.focus({ preventScroll: true });
        }
        handler(e);
      };
    }

    // 1. Third-person toggle button (#exViewBtn)
    const viewBtn = document.createElement("button");
    viewBtn.id = "exViewBtn";
    viewBtn.className = "glass";
    viewBtn.title = "切换第一 / 第三人称视角 (C)";
    viewBtn.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M18.5 5.5 22 4v6l-3.5-1.5"/></svg><span>三视角</span>`;
    bindBtn(viewBtn, () => toggleThirdPerson());

    // 2. Skin drawer button (#exSkinBtn)
    const skinBtn = document.createElement("button");
    skinBtn.id = "exSkinBtn";
    skinBtn.className = "glass";
    skinBtn.title = "切换角色皮肤";
    skinBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4-3a4 4 0 0 1-8 0Z"/></svg><span>皮肤</span>`;
    bindBtn(skinBtn, () => {
      state.drawerOpen = !state.drawerOpen;
      if (state.drawerOpen) state.passportOpen = false;
      syncUI();
    });

    // 3. Dayun Heavy Truck button (#exTruckBtn)
    const truckBtn = document.createElement("button");
    truckBtn.id = "exTruckBtn";
    truckBtn.className = "glass";
    truckBtn.title = "召唤 / 驾驶大运重卡 (F)";
    truckBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M2 15V6h11v9M13 9h5l3 3v3h-8M2 15h19"/><circle cx="6.5" cy="17" r="2.2"/><circle cx="16.5" cy="17" r="2.2"/></svg><span>开大运</span>`;
    bindBtn(truckBtn, () => {
      if (state.driving) exitTruck();
      else enterTruck();
    });

    // 4. QFNU Rizhao Landmark Passport button (#exPassportBtn)
    const passportBtn = document.createElement("button");
    passportBtn.id = "exPassportBtn";
    passportBtn.className = "glass";
    passportBtn.title = "曲园打卡护照 · 10 处校园地标";
    passportBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z"/><path d="m9.2 10.2 1.9 1.9 3.7-3.8"/></svg><span>打卡</span><i id="exPassBadge">0/${LANDMARKS.length}</i>`;
    bindBtn(passportBtn, () => {
      state.passportOpen = !state.passportOpen;
      if (state.passportOpen) {
        state.drawerOpen = false;
        state.passportResetConfirmUntil = 0;
      }
      syncUI();
    });

    // Prepend cleanly to the top of #walkTools so players see them immediately!
    tools.prepend(passportBtn);
    tools.prepend(truckBtn);
    tools.prepend(skinBtn);
    tools.prepend(viewBtn);

    // 4. Frosted-glass Skin & Vehicle Drawer
    const drawer = document.createElement("section");
    drawer.id = "exDrawer";
    drawer.className = "glass";
    drawer.hidden = true;
    drawer.setAttribute("aria-label", "角色皮肤与大运重卡");
    drawer.innerHTML = `
      <header>
        <h3>角色皮肤 · 曲园漫步</h3>
        <button type="button" class="ex-close" id="exCloseDrawer" aria-label="关闭">✕</button>
      </header>
      <div class="ex-skins" id="exSkinList"></div>
      <div class="ex-row">
        <button type="button" class="ex-btn" id="exModeBtn">第三人称</button>
        <button type="button" class="ex-btn gold" id="exSummonBtn">召唤大运</button>
      </div>
      <div class="ex-row" style="grid-template-columns:1fr">
        <button type="button" class="ex-btn" id="exSnapDrawerBtn">拍 3D 纪念照</button>
      </div>
      <div class="ex-row" style="grid-template-columns:1fr">
        <button type="button" class="ex-btn" id="exRestoreDrawerBtn">复原被撞毁的建筑 (R)</button>
      </div>
      <p class="ex-note">开大运撞击教学楼/宿舍/校门可直接拆毁！按 <kbd>R</kbd> 一键复原 · <kbd>C</kbd> 换视角 · <kbd>F</kbd> 上下车 · <kbd>G</kbd> 汽笛 · <kbd>L</kbd> 大灯/双闪</p>
    `;
    walkUI.appendChild(drawer);

    const listEl = drawer.querySelector("#exSkinList");
    for (const s of SKINS) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "ex-card";
      card.dataset.skin = s.id;
      card.innerHTML = `<img src="${s.thumb}" alt="${s.name}"><b>${s.name}</b><small>${s.tag}</small>`;
      bindBtn(card, () => selectSkin(s.id));
      listEl.appendChild(card);
    }

    bindBtn(drawer.querySelector("#exCloseDrawer"), () => { state.drawerOpen = false; syncUI(); });
    bindBtn(drawer.querySelector("#exModeBtn"), () => toggleThirdPerson());
    bindBtn(drawer.querySelector("#exSummonBtn"), () => {
      state.drawerOpen = false;
      syncUI();
      summonTruck(false);
    });
    bindBtn(drawer.querySelector("#exSnapDrawerBtn"), () => capturePolaroidSnapshot());
    bindBtn(drawer.querySelector("#exRestoreDrawerBtn"), () => restoreAllBuildings());

    // 4b. QFNU Rizhao Landmark Passport Panel (#exPassportPanel)
    const passportPanel = document.createElement("section");
    passportPanel.id = "exPassportPanel";
    passportPanel.className = "glass";
    passportPanel.hidden = true;
    passportPanel.setAttribute("role", "dialog");
    passportPanel.setAttribute("aria-label", "曲园打卡护照");
    passportPanel.innerHTML = `
      <header>
        <div class="ex-pass-head">
          <h3>曲园打卡护照</h3>
          <span class="ex-pass-pill" id="exPassPill">0 / ${LANDMARKS.length}</span>
        </div>
        <button type="button" class="ex-close" id="exClosePassport" aria-label="关闭打卡护照">✕</button>
      </header>
      <div class="ex-pass-bar"><span id="exPassBarFill"></span></div>
      <div class="ex-pass-list" id="exPassList"></div>
      <div class="ex-pass-foot">
        <button type="button" class="ex-btn ex-snap-btn" id="exSnapCardBtn">拍 3D 纪念照</button>
        <button type="button" class="ex-btn gold" id="exCopyPassportBtn">复制打卡成绩</button>
        <button type="button" class="ex-btn ex-reset" id="exResetPassportBtn">重置</button>
      </div>
    `;
    walkUI.appendChild(passportPanel);

    const passListEl = passportPanel.querySelector("#exPassList");
    for (const lm of LANDMARKS) {
      const row = document.createElement("div");
      row.className = "ex-pass-item";
      row.dataset.landmark = lm.id;
      row.innerHTML = `
        <span class="ex-pass-dot" aria-hidden="true">○</span>
        <div class="ex-pass-meta">
          <b>${lm.name}</b>
          <small data-sub="${lm.id}">${lm.tag}</small>
        </div>
        <button type="button" class="ex-go-btn" title="一键前往${lm.name}">前往</button>
      `;
      bindBtn(row.querySelector(".ex-go-btn"), () => teleportToLandmark(lm));
      passListEl.appendChild(row);
    }

    bindBtn(passportPanel.querySelector("#exClosePassport"), () => {
      state.passportOpen = false;
      state.passportResetConfirmUntil = 0;
      syncUI();
    });
    bindBtn(passportPanel.querySelector("#exSnapCardBtn"), () => capturePolaroidSnapshot());
    bindBtn(passportPanel.querySelector("#exCopyPassportBtn"), () => copyPassportSummary());
    bindBtn(passportPanel.querySelector("#exResetPassportBtn"), () => resetPassport());

    // 4c. 3D Live Polaroid Snapshot Preview Modal (#exSnapModal)
    const snapModal = document.createElement("div");
    snapModal.id = "exSnapModal";
    snapModal.hidden = true;
    snapModal.setAttribute("role", "dialog");
    snapModal.setAttribute("aria-modal", "true");
    snapModal.setAttribute("aria-labelledby", "exSnapTitle");
    snapModal.innerHTML = `
      <div class="ex-snap-card">
        <div class="ex-snap-head">
          <h3 id="exSnapTitle">3D 曲园拍立得纪念照</h3>
          <button type="button" class="ex-close" id="exSnapCloseX" aria-label="关闭纪念照预览">✕</button>
        </div>
        <div class="ex-snap-body">
          <img id="exSnapPreview" alt="3D 曲园拍立得纪念照预览">
          <div class="ex-snap-info">
            <p class="ex-snap-hint">iOS / 微信内可长按上方拍立得直接保存至相册，或点击下方下载 1200×1500 高清 PNG。</p>
            <div class="ex-snap-actions">
              <button type="button" class="ex-btn gold" id="exSnapDownloadBtn">保存高清 PNG</button>
              <button type="button" class="ex-btn" id="exSnapCloseBtn">关闭</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(snapModal);

    snapModal.addEventListener("click", e => {
      if (e.target === snapModal) closeSnapModal();
    });
    bindBtn(snapModal.querySelector("#exSnapCloseX"), () => closeSnapModal());
    bindBtn(snapModal.querySelector("#exSnapCloseBtn"), () => closeSnapModal());
    bindBtn(snapModal.querySelector("#exSnapDownloadBtn"), () => downloadSnapPng());

    // 5. Dayun Heavy Truck Driving HUD
    const hud = document.createElement("div");
    hud.id = "exDriveHUD";
    hud.className = "glass";
    hud.hidden = true;
    hud.innerHTML = `
      <div class="ex-spd"><strong id="exSpdNum">0</strong><span>km/h</span></div>
      <span class="ex-gear" id="exGear">P</span>
      <span class="ex-gear ex-demo-badge" id="exDemoBadge" hidden>已推 0 栋</span>
      <button type="button" id="exHornBtn" title="大运汽笛 (G)">喇叭</button>
      <button type="button" id="exLightBtn" title="灯光：关 → 大灯 → 双闪 (L)">大灯</button>
      <button type="button" id="exCamBtn" title="切换车内/车外视角 (C)">车外</button>
      <button type="button" id="exRallyBtn" title="大运百吨王 · 曲园 6 门环校计时赛">计时赛</button>
      <button type="button" id="exRestoreBtn" hidden title="一键复原被推建筑 (R)">复原</button>
      <button type="button" class="ex-exit" id="exExitBtn" title="下车 (F)">下车</button>
    `;
    walkUI.appendChild(hud);

    bindBtn(hud.querySelector("#exHornBtn"), () => playDayunHorn());
    bindBtn(hud.querySelector("#exLightBtn"), () => cycleTruckLights());
    bindBtn(hud.querySelector("#exCamBtn"), () => toggleThirdPerson());
    bindBtn(hud.querySelector("#exRallyBtn"), () => toggleRally());
    bindBtn(hud.querySelector("#exRestoreBtn"), () => restoreAllBuildings());
    bindBtn(hud.querySelector("#exExitBtn"), () => exitTruck());

    // 5b. Floating Top-Center Campus Rally Time Trial HUD Pill (#exRallyHUD)
    const rallyHud = document.createElement("div");
    rallyHud.id = "exRallyHUD";
    rallyHud.hidden = true;
    rallyHud.setAttribute("role", "status");
    rallyHud.setAttribute("aria-label", "曲园环校计时赛实时进度");
    rallyHud.innerHTML = `
      <span class="ex-rally-nav">
        <span>第 <b class="ex-rally-step" id="exRallyStep">1/${RALLY_CHECKPOINTS.length}</b> 门 · <span class="ex-rally-word">目标：</span><b class="ex-rally-target" id="exRallyTarget">${RALLY_CHECKPOINTS[0].name}</b> · <span class="ex-rally-dist" id="exRallyDist">0m</span></span>
        <span class="ex-rally-arrow" id="exRallyArrow" aria-hidden="true">↑</span>
      </span>
      <span class="ex-rally-clock">
        <strong class="ex-rally-time" id="exRallyTime">00:00.0</strong>
        <span class="ex-rally-best" id="exRallyBest">首次挑战</span>
      </span>
    `;
    walkUI.appendChild(rallyHud);

    // Mouse wheel zoom in 3P walk / truck mode!
    canvas.addEventListener("wheel", e => {
      if (!walk.active) return;
      if (!state.thirdPerson && !state.driving) return;
      if (state.driving && state.truckCockpitView) return;
      e.preventDefault();
      const delta = Math.sign(e.deltaY);
      if (state.driving) {
        state.camDistTruck = clamp(state.camDistTruck + delta * 0.9, 7.2, 18.5);
      } else {
        state.camDistFoot = clamp(state.camDistFoot + delta * 0.45, 2.2, 9.0);
      }
      invalidate();
    }, { passive: false });

    // Close skin drawer / passport panel when clicking outside
    document.addEventListener("pointerdown", e => {
      if (state.drawerOpen && !e.target.closest("#exDrawer,#exSkinBtn")) {
        state.drawerOpen = false;
        syncUI();
      }
      if (state.passportOpen && !e.target.closest("#exPassportPanel,#exPassportBtn")) {
        state.passportOpen = false;
        state.passportResetConfirmUntil = 0;
        syncUI();
      }
    });

    window.addEventListener("resize", () => {
      if (walk.active && state.driving) syncUI();
    });
  }

  let driveSpeedLabel, driveGearLabel;
  function updateDriveHUD() {
    driveSpeedLabel ??= document.getElementById("exSpdNum");
    driveGearLabel ??= document.getElementById("exGear");
    if (!driveSpeedLabel || !driveGearLabel) return;
    const kmh = String(Math.round(Math.abs(state.tSpeed) * 3.6));
    const turbo = state.turbo && state.tSpeed > 2;
    const gear = turbo ? "百吨王" : state.tSpeed > .3 ? "D" : state.tSpeed < -.3 ? "R" : "P";
    if (driveSpeedLabel.textContent !== kmh) driveSpeedLabel.textContent = kmh;
    if (driveGearLabel.textContent !== gear) driveGearLabel.textContent = gear;
    if (driveGearLabel.classList.contains("turbo") !== turbo) driveGearLabel.classList.toggle("turbo", turbo);
  }

  function syncUI() {
    const viewBtn = document.getElementById("exViewBtn");
    const skinBtn = document.getElementById("exSkinBtn");
    const truckBtn = document.getElementById("exTruckBtn");
    const passportBtn = document.getElementById("exPassportBtn");
    const passBadge = document.getElementById("exPassBadge");
    const passportPanel = document.getElementById("exPassportPanel");
    const drawer = document.getElementById("exDrawer");
    const modeBtn = document.getElementById("exModeBtn");
    const hud = document.getElementById("exDriveHUD");
    const lightBtn = document.getElementById("exLightBtn");
    const camBtn = document.getElementById("exCamBtn");

    document.body.classList.toggle("ex-driving", state.driving);

    if (viewBtn) {
      const on = state.driving ? !state.truckCockpitView : state.thirdPerson;
      viewBtn.classList.toggle("ex-active", on);
      viewBtn.querySelector("span").textContent = state.driving
        ? (state.truckCockpitView ? "驾驶舱" : "追尾")
        : (state.thirdPerson ? "三视角" : "一视角");
    }
    if (skinBtn) skinBtn.classList.toggle("ex-active", state.drawerOpen);
    if (truckBtn) {
      truckBtn.classList.toggle("ex-active", state.driving);
      truckBtn.querySelector("span").textContent = state.driving ? "下车" : "开大运";
    }
    const passCount = state.passportVisited.size;
    const passTotal = LANDMARKS.length;
    const passDone = passCount >= passTotal;
    if (passportBtn) {
      passportBtn.classList.toggle("ex-active", state.passportOpen);
    }
    if (passBadge) {
      passBadge.textContent = `${passCount}/${passTotal}`;
      passBadge.classList.toggle("ex-done", passDone);
    }
    if (passportPanel) {
      const showPass = state.passportOpen && walk.active;
      passportPanel.hidden = !showPass;
      if (showPass) {
        const pill = document.getElementById("exPassPill");
        const fill = document.getElementById("exPassBarFill");
        const resetBtn = document.getElementById("exResetPassportBtn");
        if (pill) {
          pill.textContent = passDone ? `🏆 ${passCount}/${passTotal} 全通关` : `已打卡 ${passCount} / ${passTotal}`;
          pill.classList.toggle("ex-done", passDone);
        }
        if (fill) {
          fill.style.width = `${Math.round((passCount / passTotal) * 100)}%`;
        }
        if (resetBtn) {
          const confirming = performance.now() <= state.passportResetConfirmUntil;
          resetBtn.textContent = confirming ? "确认重置" : "重置";
          resetBtn.classList.toggle("confirm", confirming);
        }
        const [px, pz] = state.driving ? [state.tx, state.tz] : walk.view;
        for (const lm of LANDMARKS) {
          const row = passportPanel.querySelector(`.ex-pass-item[data-landmark="${lm.id}"]`);
          if (!row) continue;
          const visited = state.passportVisited.has(lm.id);
          row.classList.toggle("visited", visited);
          const dot = row.querySelector(".ex-pass-dot");
          if (dot) dot.textContent = visited ? "✓" : "○";
          const sub = row.querySelector(`[data-sub="${lm.id}"]`);
          if (sub) {
            const dist = Math.round(landmarkDistance(lm, px, pz));
            const distLabel = dist <= lm.r ? "就在附近" : `${dist}m`;
            sub.textContent = `${lm.tag} · ${distLabel}`;
          }
        }
      }
    }
    if (drawer) {
      drawer.hidden = !state.drawerOpen || !walk.active;
      drawer.querySelectorAll(".ex-card").forEach(btn => {
        btn.setAttribute("aria-pressed", btn.dataset.skin === state.skinId ? "true" : "false");
      });
    }
    if (modeBtn) {
      modeBtn.textContent = state.thirdPerson ? "切第一人称" : "切第三人称";
    }
    if (hud) {
      hud.hidden = !state.driving || !walk.active;
    }
    if (lightBtn) {
      lightBtn.classList.toggle("ex-on", state.lightMode === 1);
      lightBtn.classList.toggle("ex-hazard", state.lightMode === 2);
      lightBtn.textContent = state.lightMode === 2 ? "双闪" : "大灯";
      lightBtn.title = state.lightMode === 2
        ? "关闭灯光 (L)"
        : (state.lightMode === 1 ? "开启双闪警示灯 (L)" : "开启远光大灯 (L)");
    }
    if (camBtn) {
      const compactHud = window.innerHeight <= 500 || window.innerWidth <= 540;
      camBtn.textContent = state.truckCockpitView
        ? (compactHud ? "车内" : "驾驶舱")
        : (compactHud ? "车外" : "追尾视角");
    }
    const rallyBtn = document.getElementById("exRallyBtn");
    if (rallyBtn) {
      rallyBtn.classList.toggle("ex-rally-on", state.rallyActive);
      rallyBtn.textContent = state.rallyActive ? "停赛" : "计时赛";
      rallyBtn.title = state.rallyActive
        ? "结束当前环校计时赛"
        : "大运百吨王 · 曲园 6 门环校计时赛";
    }
    const rallyHud = document.getElementById("exRallyHUD");
    if (rallyHud && (!state.rallyActive || !state.driving || !walk.active)) {
      rallyHud.hidden = true;
    }
    const demoCount = state.demolishedZones.length;
    const demoBadge = document.getElementById("exDemoBadge");
    const restoreBtn = document.getElementById("exRestoreBtn");
    const restoreDrawerBtn = document.getElementById("exRestoreDrawerBtn");
    if (demoBadge) {
      demoBadge.hidden = demoCount === 0;
      demoBadge.textContent = `已推 ${demoCount} 栋`;
    }
    if (restoreBtn) {
      restoreBtn.hidden = demoCount === 0;
      restoreBtn.classList.toggle("ex-restore-hot", demoCount > 0);
      restoreBtn.textContent = demoCount > 0 ? `复原 (${demoCount})` : "复原";
    }
    if (restoreDrawerBtn) {
      restoreDrawerBtn.textContent = demoCount > 0 ? `一键复原建筑（已推 ${demoCount} 栋）` : "复原被撞毁的建筑 (R)";
    }
  }

  // ---- Register Global Bridge Callbacks for walk-7727ab04059a.js ----
  window.__quyuanExtras = {
    isDriving: () => state.driving,
    isDemolished: id => state.demolishedIds.has(id),
    getEyeHeight: () => (state.driving ? 2.55 : 1.64),
    tickDrive,
    afterStep,
    onWalkEnter() {
      state.camReady = false;
      state.lastPassportCheck = 0;
      state.passportArmedAt = 0;
      // Keep demolished buildings hidden across bird's-eye -> walk transitions
      for (const id of state.demolishedIds) {
        const entry = state.destructiblesById.get(id);
        if (!entry) continue;
        for (const n of entry.asset.nodes) {
          if (n) n.visible = false;
        }
        if (entry.fineEntry) {
          entry.fineEntry.active = false;
          host.resetFineMask?.(entry.fineEntry.id);
          if (entry.fineEntry.shell) entry.fineEntry.shell.visible = false;
          if (entry.fineEntry.loaded) entry.fineEntry.loaded.visible = false;
        }
      }
      if (state.thirdPerson) loadSkin(state.skinId);
      if (state.wantAutoTruck) {
        state.wantAutoTruck = false;
        setTimeout(() => summonTruck(true), 220);
      } else {
        mountAvatarInCabOrGround();
      }
      if (state.truckSpawned) state.truckRoot.visible = true;
      syncUI();
    },
    onWalkExit() {
      if (state.rallyActive) stopRally(true);
      // Snap any in-progress collapse animation to hidden so nothing stays frozen half-tilted in bird's-eye
      if (state.collapsing.length) {
        for (const c of state.collapsing) {
          for (const s of c.nodes) {
            if (s.obj) s.obj.visible = false;
          }
          if (c.entry.fineEntry && c.entry.fineEntry.shell) {
            c.entry.fineEntry.shell.visible = false;
          }
        }
        state.collapsing.length = 0;
        renderer.shadowMap.needsUpdate = true;
      }
      if (state.driving) {
        state.driving = false;
        state.tSpeed = 0;
      }
      state.truckOpToken++;
      state.inStory = false;
      state.drawerOpen = false;
      state.passportOpen = false;
      state.passportResetConfirmUntil = 0;
      state.demoComboCount = 0;
      state.demoComboUntil = 0;
      if (state.snapOpen) closeSnapModal();
      state.avatarRoot.visible = false;
      state.truckRoot.visible = false;
      updateTruckHazards(0);
      mountAvatarInCabOrGround();
      syncUI();
    },
    onSpotJump(pos) {
      // Jumping to a campus landmark exits driving cleanly & re-anchors 3P camera
      state.truckOpToken++;
      if (state.rallyActive) stopRally(true);
      if (state.driving) {
        state.driving = false;
        state.tSpeed = 0;
      }
      state.charHeading = pos.yaw;
      state.charHeadingInit = true;
      state.camReady = false;
      mountAvatarInCabOrGround();
      syncUI();
    },
    onKeyDown(e, activeKeys) {
      if (state.snapOpen) {
        if (e.code === "Escape") {
          e.preventDefault();
          closeSnapModal();
        }
        return true;
      }
      if (e.code === "Escape") {
        if (state.passportOpen) {
          e.preventDefault();
          state.passportOpen = false;
          state.passportResetConfirmUntil = 0;
          syncUI();
          return true;
        }
        if (state.drawerOpen) {
          e.preventDefault();
          state.drawerOpen = false;
          syncUI();
          return true;
        }
        if (state.driving) {
          e.preventDefault();
          exitTruck();
          return true;
        }
        return false;
      }
      if (!e.repeat && e.code === "KeyC") {
        e.preventDefault();
        toggleThirdPerson();
        return true;
      }
      if (!e.repeat && e.code === "KeyF") {
        e.preventDefault();
        if (state.driving) exitTruck();
        else enterTruck();
        return true;
      }
      if (!e.repeat && e.code === "KeyG" && (state.driving || state.truckSpawned)) {
        e.preventDefault();
        playDayunHorn();
        return true;
      }
      if (!e.repeat && e.code === "KeyL" && (state.driving || state.truckSpawned)) {
        e.preventDefault();
        cycleTruckLights();
        return true;
      }
      if (!e.repeat && e.code === "KeyR" && (state.demolishedZones.length > 0 || state.driving)) {
        e.preventDefault();
        restoreAllBuildings();
        return true;
      }
      // In driving mode, Space is handbrake (add to activeKeys, do NOT trigger auto-walk!)
      if (state.driving && e.code === "Space") {
        e.preventDefault();
        activeKeys.add("Space");
        invalidate();
        return true;
      }
      return false;
    },
    // Public API for debugging / console / future skins
    selectSkin,
    toggleThirdPerson,
    summonTruck,
    enterTruck,
    exitTruck,
    playDayunHorn,
    setTruckLights,
    cycleTruckLights,
    startRally,
    stopRally,
    toggleRally,
    capturePolaroidSnapshot,
    closeSnapModal,
    restoreAllBuildings,
    teleportToLandmark: id => teleportToLandmark(LANDMARKS.find(l => l.id === id)),
    copyPassportSummary,
    resetPassport,
    getPassport: () => ({
      visited: [...state.passportVisited],
      count: state.passportVisited.size,
      total: LANDMARKS.length,
      landmarks: LANDMARKS.map(l => ({ id: l.id, name: l.name, spot: l.spot, x: l.x, z: l.z, r: l.r })),
    }),
    getState: () => ({
      skinId: state.skinId,
      thirdPerson: state.thirdPerson,
      driving: state.driving,
      truckSpawned: state.truckSpawned,
      truckLoaded: state.truckLoaded,
      speedKmh: Math.round(Math.abs(state.tSpeed) * 3.6),
      lightsOn: state.lightsOn,
      lightMode: state.lightMode,
      hazardsOn: state.lightMode === 2,
      hazardLit: state.truckHazards.some(lamp => lamp.visible),
      demoComboCount: state.demoComboCount,
      snapOpen: state.snapOpen,
      demolishedCount: state.demolishedZones.length,
      demolishedIds: [...state.demolishedIds],
      destructibleCount: state.destructibles.length,
      passportCount: state.passportVisited.size,
      passportTotal: LANDMARKS.length,
      rallyActive: state.rallyActive,
      rallyIndex: state.rallyIndex,
      rallyTotal: RALLY_CHECKPOINTS.length,
      rallyBestMs: state.rallyBestMs,
      rallyElapsedMs: state.rallyActive ? Math.max(0, performance.now() - state.rallyStartAt) : 0,
      skins: SKINS.map(s => s.id),
    }),
  };

  injectUI();
  syncUI();

  // If walk mode already started before this async module loaded, fire onWalkEnter immediately!
  if (walk.active) {
    window.__quyuanExtras.onWalkEnter();
  }
}

initExtras();
