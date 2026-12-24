/**
 * Quyuan Rizhao 3D Campus — Character Skins, Third-Person Walk & Drivable Dayun Heavy Truck.
 * Clean modular add-on loaded via window.quyuanHost bridge from campus/walk-7727ab04059a.js.
 */

const SKINS = [
  {
    id: "yellow",
    name: "小黄胖",
    tag: "圆滚滚萌宠",
    url: "./extras/skin-yellow.glb?v=2",
    thumb: "./extras/thumb-yellow.webp?v=2",
    seatOffset: [0, 0.08, -0.02],
    seatScale: 0.72,
    camTargetY: 1.24,
  },
  {
    id: "girl",
    name: "红围巾",
    tag: "冬日短发",
    url: "./extras/skin-girl.glb?v=2",
    thumb: "./extras/thumb-girl.webp?v=2",
    seatOffset: [0, 0.02, -0.04],
    seatScale: 0.80,
    camTargetY: 1.32,
  },
];

const TRUCK_URL = "./extras/dayun-truck.glb?v=2";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;

function initExtras() {
  const host = window.quyuanHost;
  if (!host || !host.scene || !host.THREE) return;

  const { scene, camera, renderer, canvas, walk, invalidate, THREE } = host;
  const loader = host.THREE.gltfLoader || new THREE.GLTFLoader();

  // ---- URL params & saved preferences ----
  const qs = new URLSearchParams(location.search);
  let savedSkin = null;
  try { savedSkin = localStorage.getItem("quyuan_skin"); } catch {}
  const urlSkin = qs.get("skin");
  const validSkinIds = new Set(SKINS.map(s => s.id));

  const state = {
    skinId: validSkinIds.has(urlSkin) ? urlSkin : (validSkinIds.has(savedSkin) ? savedSkin : SKINS[0].id),
    thirdPerson: qs.get("tp") === "1" || qs.get("view") === "3p" || qs.has("skin") || qs.get("truck") === "1",
    wantAutoTruck: qs.get("truck") === "1",
    drawerOpen: false,

    // Character avatar runtime
    avatarRoot: new THREE.Group(),
    avatarModels: new Map(), // id -> { root, parts }
    avatarLoading: new Set(),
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

    // Dayun heavy truck runtime
    truckLoaded: false,
    truckLoading: false,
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
    truckSpotL: null,
    truckSpotR: null,
    truckBeams: [],
    lightsOn: false,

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
  };

  state.avatarRoot.name = "QuyuanPlayerAvatar";
  state.avatarRoot.visible = false;
  scene.add(state.avatarRoot);

  state.truckRoot.name = "QuyuanDayunTruck";
  state.truckRoot.visible = false;
  scene.add(state.truckRoot);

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

  // ---- Web Audio Dayun Heavy Air Horn ("叭——！！") ----
  let audioCtx = null;
  function playDayunHorn() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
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

  // ---- GLB Loader for Character Skins ----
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
      applyActiveSkin();
      return Promise.resolve(state.avatarModels.get(spec.id));
    }
    if (state.avatarLoading.has(spec.id)) return Promise.resolve(null);
    state.avatarLoading.add(spec.id);
    return new Promise(resolve => {
      loader.load(
        spec.url,
        gltf => {
          state.avatarLoading.delete(spec.id);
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
          console.warn("Failed to load skin:", spec.url, err);
          resolve(null);
        }
      );
    });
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
    if (state.truckLoading) {
      return new Promise(res => {
        const iv = setInterval(() => {
          if (!state.truckLoading) { clearInterval(iv); res(state.truckLoaded); }
        }, 60);
      });
    }
    state.truckLoading = true;
    showTip("正在调度大运重卡...", 2000);
    return new Promise(resolve => {
      loader.load(
        TRUCK_URL,
        gltf => {
          state.truckLoading = false;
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

          // Auto-turn on headlights if currently dusk/night!
          const weatherBtn = document.getElementById("walkWeather");
          if (weatherBtn && (weatherBtn.dataset.time === "1" || weatherBtn.dataset.time === "2")) {
            setTruckLights(true, true);
          }

          mountAvatarInCabOrGround();
          invalidate();
          resolve(true);
        },
        undefined,
        err => {
          state.truckLoading = false;
          console.warn("Failed to load Dayun truck:", err);
          showTip("大运重卡加载失败，请重试", 2200);
          resolve(false);
        }
      );
    });
  }

  function setTruckLights(on, silent = false) {
    state.lightsOn = !!on;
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
    syncUI();
    invalidate();
    if (!silent) showTip(state.lightsOn ? "大运远光大灯：已开启" : "大运远光大灯：已关闭", 1400);
  }

  // ---- Safe Road Placement Helper for Dayun Heavy Truck ----
  function probeTruckGround(x, z, heading, refY, floorFn) {
    const fy = floorFn(x, z, refY);
    if (!Number.isFinite(fy)) return null;
    const fx = Math.sin(heading), fz = -Math.cos(heading);
    const rx = Math.cos(heading), rz = Math.sin(heading);
    // Sample 4 wheel-envelope corners (half-length 2.55m, half-width 1.05m)
    const fl = floorFn(x + fx * 2.4 - rx * 1.0, z + fz * 2.4 - rz * 1.0, fy);
    const fr = floorFn(x + fx * 2.4 + rx * 1.0, z + fz * 2.4 + rz * 1.0, fy);
    const rl = floorFn(x - fx * 2.6 - rx * 1.0, z - fz * 2.6 - rz * 1.0, fy);
    const rr = floorFn(x - fx * 2.6 + rx * 1.0, z - fz * 2.6 + rz * 1.0, fy);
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

  async function summonTruck(andBoard = false) {
    if (!walk.active) {
      walk.start(0);
    }
    if (walk.studySit) {
      showTip("请先离开自习座再召唤大运重卡", 2000);
      return;
    }
    const [ok] = await Promise.all([loadTruck(), loadSkin(state.skinId)]);
    if (!ok) return;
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
      enterTruck();
    } else {
      showTip("大运重卡已停在身旁！按 F 或点「开大运」上车", 2600);
      syncUI();
      invalidate();
    }
  }

  async function enterTruck() {
    if (walk.studySit) return;
    const [ok] = await Promise.all([loadTruck(), loadSkin(state.skinId)]);
    if (!ok) return;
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
    state.driving = true;
    state.truckCockpitView = false;
    state.camReady = false;
    state.drawerOpen = false;
    state.truckRoot.visible = true;
    walk.setPose(state.tx, state.tz, state.ty, state.tHeading, -0.17);
    mountAvatarInCabOrGround();
    syncUI();
    showTip("已上车！WASD 开大运 · Shift 加速 · G 汽笛 · L 大灯 · F 下车", 3200);
    invalidate();
  }

  function exitTruck() {
    if (!state.driving) return;
    state.driving = false;
    state.tSpeed = 0;
    state.braking = false;
    state.turbo = false;
    // Place player cleanly beside front-left cab door with hero 3/4 view of both character & Dayun truck!
    const lx = -Math.cos(state.tHeading), lz = -Math.sin(state.tHeading);
    const fx = Math.sin(state.tHeading), fz = -Math.cos(state.tHeading);
    let sideSign = 1;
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
      dropX = state.tx;
      dropZ = state.tz;
      dropY = state.ty;
    }
    // Frame camera from outside-front looking back diagonally so both character AND Dayun front grille show cleanly!
    const camYaw = wrapAngle(state.tHeading + sideSign * 2.25);
    state.charHeading = wrapAngle(state.tHeading + sideSign * 0.45);
    state.charHeadingInit = true;
    state.camReady = false;
    walk.setPose(dropX, dropZ, dropY, camYaw, -0.14);
    mountAvatarInCabOrGround();
    syncUI();
    showTip("已下车，大运重卡停在身旁（按 F 可再次上车）", 2200);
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
      if (parts.armL) parts.armL.rotation.set(-1.12 - state.tSteer * 0.25, -0.18, 0.12);
      if (parts.armR) parts.armR.rotation.set(-1.12 + state.tSteer * 0.25, 0.18, -0.12);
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

    // Ackermann heavy truck heading update (wheelbase ~ 4.4m)
    const prevHeading = state.tHeading;
    if (Math.abs(state.tSpeed) > 0.05) {
      const yawRate = (state.tSpeed / 4.45) * Math.tan(state.tSteer);
      // steer > 0 (LEFT) decreases heading!
      state.tHeading = wrapAngle(state.tHeading - yawRate * dt);
    }

    // Sub-stepped terrain & building collision check
    const dist = state.tSpeed * dt;
    let moved = false;
    if (Math.abs(dist) > 1e-4) {
      const steps = Math.max(1, Math.ceil(Math.abs(dist) / 0.35));
      const fx = Math.sin(state.tHeading), fz = -Math.cos(state.tHeading);
      for (let i = 0; i < steps; i++) {
        const nx = state.tx + (fx * dist) / steps;
        const nz = state.tz + (fz * dist) / steps;
        const g = probeTruckGround(nx, nz, state.tHeading, state.ty, floor);
        if (g) {
          state.tx = nx;
          state.tz = nz;
          state.ty += (g.y - state.ty) * Math.min(1, dt * 16);
          state.tPitch += (g.pitch - state.tPitch) * (1 - Math.exp(-dt * 10));
          state.tRoll += (g.roll - state.tRoll) * (1 - Math.exp(-dt * 10));
          moved = true;
        } else {
          // Try gentle wall-slide along X or Z independently so truck glides cleanly along walls!
          const gx = probeTruckGround(nx, state.tz, state.tHeading, state.ty, floor);
          const gz = !gx ? probeTruckGround(state.tx, nz, state.tHeading, state.ty, floor) : null;
          if (gx) {
            state.tx = nx;
            state.ty += (gx.y - state.ty) * 0.4;
            state.tSpeed *= 0.82;
            moved = true;
          } else if (gz) {
            state.tz = nz;
            state.ty += (gz.y - state.ty) * 0.4;
            state.tSpeed *= 0.82;
            moved = true;
          } else {
            // Soft bump stop
            state.tSpeed *= -0.18;
            break;
          }
        }
      }
    }

    // Wheel spin & expressive heavy cab suspension pitch/roll
    state.tWheelSpin += (state.tSpeed * dt) / 0.54;
    const targetSuspPitch = state.braking ? -0.048 : (throttle > 0.1 ? 0.028 * (state.turbo ? 1.45 : 1) : 0);
    const targetSuspRoll = -state.tSteer * clamp(state.tSpeed / 14, -1, 1) * 0.085;
    state.tSuspPitch += (targetSuspPitch - state.tSuspPitch) * (1 - Math.exp(-dt * 7));
    state.tSuspRoll += (targetSuspRoll - state.tSuspRoll) * (1 - Math.exp(-dt * 7));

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

  // ---- Per-frame Hook Called Right Before Rendering ----
  function afterStep(ctx) {
    const { dt, now, x, z, foot, yaw, pitch, vx, vz, sit, story, running, floor, camera: cam } = ctx;

    // Hide character / override cleanly in story or library study mode
    if (story || sit) {
      state.avatarRoot.visible = false;
      return false;
    }

    // 1. Driving Dayun Heavy Truck
    if (state.driving && state.truckLoaded) {
      mountAvatarInCabOrGround();
      animateAvatar(dt, now, Math.abs(state.tSpeed), false, true);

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
        const desiredPos = new THREE.Vector3(
          state.tx - Math.sin(yaw) * Math.cos(effPitch) * dist,
          focusY - Math.sin(effPitch) * dist + 1.15,
          state.tz + Math.cos(yaw) * Math.cos(effPitch) * dist
        );
        // Keep camera cleanly above campus ground
        const groundAtCam = floor(desiredPos.x, desiredPos.z, focusY);
        if (Number.isFinite(groundAtCam)) {
          desiredPos.y = Math.max(desiredPos.y, groundAtCam + 0.85);
        }
        const desiredTarget = new THREE.Vector3(
          state.tx + Math.sin(state.tHeading) * 2.2,
          focusY + 0.2,
          state.tz - Math.cos(state.tHeading) * 2.2
        );
        if (!state.camReady) {
          state.camPos.copy(desiredPos);
          state.camTarget.copy(desiredTarget);
          state.camReady = true;
        } else {
          const s = 1 - Math.exp(-dt * 12);
          state.camPos.lerp(desiredPos, s);
          state.camTarget.lerp(desiredTarget, s);
        }
        cam.position.copy(state.camPos);
        cam.lookAt(state.camTarget);
      }

      // Keep rendering smoothly while truck is moving, coasting, or steering
      return Math.abs(state.tSpeed) > 0.03 || Math.abs(state.tSteer) > 0.01 || now < state.hornUntil;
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

      // Compute smooth 3P orbit camera behind character with wall/ground safety!
      const spec = getSkinSpec();
      const targetY = foot + spec.camTargetY;
      const effPitch = clamp(pitch, -1.18, 0.55);
      let d = state.camDistFoot;

      // Gentle pull-in if camera arm hits non-walkable solid wall OR parked Dayun truck OBB!
      const dirX = -Math.sin(yaw) * Math.cos(effPitch);
      const dirZ = Math.cos(yaw) * Math.cos(effPitch);
      const dirY = -Math.sin(effPitch);
      for (let frac = 1.0; frac >= 0.36; frac -= 0.10) {
        const cx = x + dirX * d * frac;
        const cy = targetY + dirY * d * frac + 0.35;
        const cz = z + dirZ * d * frac;
        const cg = floor(cx, cz, foot + 0.5);
        if (Number.isFinite(cg) && !pointInTruckOBB(cx, cy, cz)) {
          d = d * frac;
          break;
        }
      }

      const desiredPos = new THREE.Vector3(
        x + dirX * d,
        targetY + dirY * d + 0.35,
        z + dirZ * d
      );
      const camGround = floor(desiredPos.x, desiredPos.z, foot + 0.5);
      if (Number.isFinite(camGround)) {
        desiredPos.y = Math.max(desiredPos.y, camGround + 0.48);
      } else {
        desiredPos.y = Math.max(desiredPos.y, foot + 0.85);
      }

      const desiredTarget = new THREE.Vector3(x, targetY, z);
      if (!state.camReady) {
        state.camPos.copy(desiredPos);
        state.camTarget.copy(desiredTarget);
        state.camReady = true;
      } else {
        const s = 1 - Math.exp(-dt * 15);
        state.camPos.lerp(desiredPos, s);
        state.camTarget.lerp(desiredTarget, s);
      }
      cam.position.copy(state.camPos);
      cam.lookAt(state.camTarget);

      // Keep smooth animation loop alive while walking or camera settling
      return state.smoothSpeed > 0.04 || state.camPos.distanceToSquared(desiredPos) > 1e-4;
    }

    // 3. First-Person Walk (hide avatar; parked Dayun truck remains visible on campus!)
    state.avatarRoot.visible = false;
    return false;
  }

  // ---- Build Native Frosted-Glass UI Inside #walkUI ----
  function injectUI() {
    const style = document.createElement("style");
    style.textContent = `
      #walkTools button.ex-active{background:rgba(249,207,133,.94);color:#173136;border-color:#fff2cc}
      #exDrawer{position:absolute;right:calc(var(--gap) + 98px);top:calc(var(--safeTop) + 72px);width:264px;padding:14px 15px 15px;border-radius:18px;z-index:8;pointer-events:auto;color:#fff}
      #exDrawer header{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
      #exDrawer h3{font-size:15px;font-weight:700;letter-spacing:.04em;color:var(--gold)}
      #exDrawer .ex-close{width:30px;height:30px;border-radius:9px;background:#ffffff14;color:#fff}
      #exDrawer .ex-close:hover{background:#ffffff2c}
      .ex-skins{display:grid;grid-template-columns:repeat(2,1fr);gap:9px;margin-bottom:11px}
      .ex-card{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 6px 9px;border-radius:14px;background:#ffffff12;border:1.5px solid #ffffff26;color:#fff;cursor:pointer;transition:transform .14s,border-color .14s,background .14s}
      .ex-card:hover{background:#ffffff22;transform:translateY(-1px)}
      .ex-card[aria-pressed=true]{background:rgba(249,207,133,.20);border-color:var(--gold);box-shadow:0 0 0 1px var(--gold)}
      .ex-card img{width:82px;height:82px;border-radius:12px;object-fit:cover;background:#ffffff18;display:block}
      .ex-card b{font-size:13px;line-height:1.2}
      .ex-card small{font-size:11px;color:#c9dbd7;line-height:1.1}
      .ex-row{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:6px}
      .ex-btn{height:38px;border-radius:11px;background:#ffffff18;border:1px solid #ffffff2a;color:#fff;font-size:13px;font-weight:600;padding:0 10px}
      .ex-btn:hover{background:#ffffff2e}
      .ex-btn.gold{background:var(--gold);color:#173236;border-color:#ffeaad}
      .ex-btn.gold:hover{background:#ffe2a6}
      .ex-note{font-size:11px;color:#b8ccc8;margin-top:9px;line-height:1.45}

      #exDriveHUD{position:absolute;left:50%;bottom:calc(var(--safeBottom) + 64px);transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:8px 12px 8px 16px;border-radius:18px;pointer-events:auto;z-index:7;white-space:nowrap}
      #exDriveHUD .ex-spd{display:flex;align-items:baseline;gap:4px;padding-right:10px;border-right:1px solid #ffffff2b;font-variant-numeric:tabular-nums}
      #exDriveHUD .ex-spd strong{font-size:24px;line-height:1;color:var(--gold);min-width:34px;text-align:right}
      #exDriveHUD .ex-spd span{font-size:11px;color:#c7dad6}
      #exDriveHUD .ex-gear{font-size:12px;font-weight:700;padding:3px 7px;border-radius:7px;background:#ffffff1a;color:#fff}
      #exDriveHUD .ex-gear.turbo{background:#d93829;color:#fff}
      #exDriveHUD button{height:36px;padding:0 12px;border-radius:11px;background:#ffffff1a;border:1px solid #ffffff28;color:#fff;font-size:13px;font-weight:600}
      #exDriveHUD button:hover{background:#ffffff30}
      #exDriveHUD button.ex-on{background:var(--gold);color:#173236;border-color:#ffe7a6}
      #exDriveHUD button.ex-exit{background:#b63428;border-color:#e86a5e;color:#fff}
      body.ex-driving .walk-dock{display:none!important}
      body.ex-driving #journey{display:none!important}
      body.instudy #exDrawer,body.instudy #exDriveHUD,body.instudy #exViewBtn,body.instudy #exSkinBtn,body.instudy #exTruckBtn{display:none!important}
      @media(max-height:740px) and (min-width:741px){
        #walkTools{gap:6px;top:calc(var(--safeTop) + 62px)}
        #walkTools button.glass{min-height:37px;font-size:13px;padding:0 10px}
      }

      @media(max-width:740px),(max-height:570px),(pointer:coarse){
        #exDrawer{right:68px;top:calc(var(--safeTop) + 66px);width:min(248px,calc(100vw - 82px));padding:11px 12px}
        .ex-card img{width:64px;height:64px}
        #exDriveHUD{bottom:calc(var(--safeBottom) + 148px);padding:6px 8px 6px 12px;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 24px)}
        #exDriveHUD .ex-spd strong{font-size:20px}
        #exDriveHUD button{height:34px;padding:0 9px;font-size:12px}
      }
    `;
    document.head.appendChild(style);

    const tools = document.getElementById("walkTools");
    const walkUI = document.getElementById("walkUI");
    if (!tools || !walkUI) return;

    // 1. Third-person toggle button (#exViewBtn)
    const viewBtn = document.createElement("button");
    viewBtn.id = "exViewBtn";
    viewBtn.className = "glass";
    viewBtn.title = "切换第一 / 第三人称视角 (C)";
    viewBtn.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/><path d="M18.5 5.5 22 4v6l-3.5-1.5"/></svg><span>三视角</span>`;
    viewBtn.onclick = () => toggleThirdPerson();

    // 2. Skin drawer button (#exSkinBtn)
    const skinBtn = document.createElement("button");
    skinBtn.id = "exSkinBtn";
    skinBtn.className = "glass";
    skinBtn.title = "切换角色皮肤";
    skinBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 4 4 7l2 4 2-1v10h8V10l2 1 2-4-4-3a4 4 0 0 1-8 0Z"/></svg><span>皮肤</span>`;
    skinBtn.onclick = () => {
      state.drawerOpen = !state.drawerOpen;
      syncUI();
    };

    // 3. Dayun Heavy Truck button (#exTruckBtn)
    const truckBtn = document.createElement("button");
    truckBtn.id = "exTruckBtn";
    truckBtn.className = "glass";
    truckBtn.title = "召唤 / 驾驶大运重卡 (F)";
    truckBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M2 15V6h11v9M13 9h5l3 3v3h-8M2 15h19"/><circle cx="6.5" cy="17" r="2.2"/><circle cx="16.5" cy="17" r="2.2"/></svg><span>开大运</span>`;
    truckBtn.onclick = () => {
      if (state.driving) exitTruck();
      else enterTruck();
    };

    // Prepend cleanly to the top of #walkTools so players see them immediately!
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
      <p class="ex-note">按 <kbd>C</kbd> 切换一/三人称 · 滚轮缩放视角 · 按 <kbd>F</kbd> 上下大运重卡 · <kbd>G</kbd> 汽笛喇叭 · <kbd>L</kbd> 大灯</p>
    `;
    walkUI.appendChild(drawer);

    const listEl = drawer.querySelector("#exSkinList");
    for (const s of SKINS) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "ex-card";
      card.dataset.skin = s.id;
      card.innerHTML = `<img src="${s.thumb}" alt="${s.name}"><b>${s.name}</b><small>${s.tag}</small>`;
      card.onclick = () => selectSkin(s.id);
      listEl.appendChild(card);
    }

    drawer.querySelector("#exCloseDrawer").onclick = () => { state.drawerOpen = false; syncUI(); };
    drawer.querySelector("#exModeBtn").onclick = () => toggleThirdPerson();
    drawer.querySelector("#exSummonBtn").onclick = () => {
      state.drawerOpen = false;
      syncUI();
      summonTruck(false);
    };

    // 5. Dayun Heavy Truck Driving HUD
    const hud = document.createElement("div");
    hud.id = "exDriveHUD";
    hud.className = "glass";
    hud.hidden = true;
    hud.innerHTML = `
      <div class="ex-spd"><strong id="exSpdNum">0</strong><span>km/h</span></div>
      <span class="ex-gear" id="exGear">P</span>
      <button type="button" id="exHornBtn" title="大运汽笛 (G)">喇叭</button>
      <button type="button" id="exLightBtn" title="远光大灯 (L)">大灯</button>
      <button type="button" id="exCamBtn" title="切换车内/车外视角 (C)">车外</button>
      <button type="button" class="ex-exit" id="exExitBtn" title="下车 (F)">下车</button>
    `;
    walkUI.appendChild(hud);

    hud.querySelector("#exHornBtn").onclick = () => playDayunHorn();
    hud.querySelector("#exLightBtn").onclick = () => setTruckLights(!state.lightsOn);
    hud.querySelector("#exCamBtn").onclick = () => toggleThirdPerson();
    hud.querySelector("#exExitBtn").onclick = () => exitTruck();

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

    // Close skin drawer when clicking outside
    document.addEventListener("pointerdown", e => {
      if (!state.drawerOpen) return;
      if (!e.target.closest("#exDrawer,#exSkinBtn")) {
        state.drawerOpen = false;
        syncUI();
      }
    });
  }

  function updateDriveHUD() {
    const num = document.getElementById("exSpdNum");
    const gear = document.getElementById("exGear");
    if (!num || !gear) return;
    const kmh = Math.round(Math.abs(state.tSpeed) * 3.6);
    num.textContent = String(kmh);
    if (state.turbo && state.tSpeed > 2) {
      gear.textContent = "百吨王";
      gear.className = "ex-gear turbo";
    } else if (state.tSpeed > 0.3) {
      gear.textContent = "D";
      gear.className = "ex-gear";
    } else if (state.tSpeed < -0.3) {
      gear.textContent = "R";
      gear.className = "ex-gear";
    } else {
      gear.textContent = "P";
      gear.className = "ex-gear";
    }
  }

  function syncUI() {
    const viewBtn = document.getElementById("exViewBtn");
    const skinBtn = document.getElementById("exSkinBtn");
    const truckBtn = document.getElementById("exTruckBtn");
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
    if (lightBtn) lightBtn.classList.toggle("ex-on", state.lightsOn);
    if (camBtn) camBtn.textContent = state.truckCockpitView ? "驾驶舱" : "追尾视角";
  }

  // ---- Register Global Bridge Callbacks for walk-7727ab04059a.js ----
  window.__quyuanExtras = {
    isDriving: () => state.driving,
    tickDrive,
    afterStep,
    onWalkEnter() {
      state.camReady = false;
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
      if (state.driving) {
        state.driving = false;
        state.tSpeed = 0;
      }
      state.drawerOpen = false;
      state.avatarRoot.visible = false;
      state.truckRoot.visible = false;
      mountAvatarInCabOrGround();
      syncUI();
    },
    onSpotJump(pos) {
      // Jumping to a campus landmark exits driving cleanly & re-anchors 3P camera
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
      if (e.code === "Escape") {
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
        setTruckLights(!state.lightsOn);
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
    getState: () => ({
      skinId: state.skinId,
      thirdPerson: state.thirdPerson,
      driving: state.driving,
      truckSpawned: state.truckSpawned,
      truckLoaded: state.truckLoaded,
      speedKmh: Math.round(Math.abs(state.tSpeed) * 3.6),
      lightsOn: state.lightsOn,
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
