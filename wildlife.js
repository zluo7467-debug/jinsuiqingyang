import * as THREE from 'three';

/**
 * 芒种活态生态圈：
 * 1. 田犬「阿禾」自由漫步、响应口哨伴行助拾、支持靠近按 R 抚摸欢跳
 * 2. 芒种候鸟与林禽：涉水白鹭（惊飞起落）、剪尾掠麦家燕、树梢鸣鵙（随三候“反舌无声”静栖）与布谷鸠
 * 3. 芒种一候麦梢青螳螂（双镰捕捉足+触须）、花间彩蝶（昼飞夜歇）
 */
export function createWildlife(scene, { groundHeight, audio, colliders = [] }) {
  const root = new THREE.Group();
  root.name = 'Mangzhong Living Ecosystem';
  scene.add(root);

  const rand = (a, b) => a + Math.random() * (b - a);

  // --- 1. 白鹭群（增配冠羽与细长胫足） ---
  const egretMat = new THREE.MeshStandardMaterial({ color: '#f7f9f8', roughness: .65 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#e69f28', roughness: .5 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#39403c', roughness: .7 });
  const egrets = [];

  function makeEgret() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(.20, 10, 8), egretMat);
    body.scale.set(.75, .7, 1.5); body.position.y = .46; body.castShadow = true;
    g.add(body);
    const neck = new THREE.Group(); neck.position.set(0, .52, .22);
    const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(.032, .042, .38, 6), egretMat);
    neckCyl.position.set(0, .16, .04); neckCyl.rotation.x = .25;
    const head = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), egretMat);
    head.position.set(0, .35, .10);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(.016, .16, 4), egretMat);
    crest.rotation.x = -1.1; crest.position.set(0, .41, .02);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(.025, .20, 5), beakMat);
    beak.rotation.x = Math.PI / 2; beak.position.set(0, .34, .23);
    neck.add(neckCyl, head, crest, beak); g.add(neck);
    for (const sx of [-.06, .06]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.012, .010, .42, 5), legMat);
      leg.position.set(sx, .22, 0); g.add(leg);
    }
    const wingGeo = new THREE.BoxGeometry(.48, .022, .24);
    const wings = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(side * .09, .54, .02);
      const wing = new THREE.Mesh(wingGeo, egretMat); wing.position.x = side * .24; wing.castShadow = true;
      pivot.add(wing); g.add(pivot); wings.push({ pivot, side });
    }
    root.add(g);
    return { g, neck, wings };
  }

  const waterSpots = [
    { x: 15.5, z: -4.2 }, { x: 20.5, z: 31.8 }, { x: 42.0, z: 30.0 },
    { x: 44.0, z: -37.0 }, { x: 18.2, z: 28.5 },
  ];
  for (let i = 0; i < 5; i++) {
    const s = waterSpots[i];
    const parts = makeEgret();
    parts.g.position.set(s.x, .08, s.z);
    egrets.push({
      ...parts, spotIdx: i, state: 'wading',
      origin: new THREE.Vector3(s.x, .08, s.z),
      target: new THREE.Vector3(s.x, .08, s.z),
      flightT: 0, phase: rand(0, 6.28),
    });
  }

  // --- 2. 掠麦家燕群（增加剪刀分叉尾羽） ---
  const swallowMat = new THREE.MeshStandardMaterial({ color: '#273a4c', roughness: .55 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: '#f3eadb', roughness: .7 });
  const swallows = [];
  for (let i = 0; i < 10; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(.07, .34, 6), swallowMat);
    body.rotation.x = Math.PI / 2; g.add(body);
    const breast = new THREE.Mesh(new THREE.SphereGeometry(.055, 6, 5), bellyMat);
    breast.position.set(0, -.02, .05); g.add(breast);
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(.022, .18, 4), swallowMat);
      tail.rotation.x = -Math.PI / 2;
      tail.rotation.z = side * .28;
      tail.position.set(side * .045, 0, -.21);
      g.add(tail);
    }
    const lWing = new THREE.Mesh(new THREE.BoxGeometry(.36, .014, .10), swallowMat);
    lWing.position.x = -.19; lWing.rotation.y = -.28;
    const rWing = new THREE.Mesh(new THREE.BoxGeometry(.36, .014, .10), swallowMat);
    rWing.position.x = .19; rWing.rotation.y = .28;
    const lp = new THREE.Group(); lp.add(lWing);
    const rp = new THREE.Group(); rp.add(rWing);
    g.add(lp, rp); root.add(g);
    swallows.push({
      g, lp, rp,
      cx: rand(-40, 12), cz: rand(-26, 22),
      rx: rand(10, 22), rz: rand(8, 18),
      speed: rand(.35, .62), phase: rand(0, 6.28), baseY: rand(2.1, 4.2),
    });
  }

  // --- 3. 树梢伯劳 / 鸣禽（芒种二候「鵙始鸣」、三候「反舌无声」） ---
  const shrikeMat = new THREE.MeshStandardMaterial({ color: '#8f593b', roughness: .75 });
  const shrikeWingMat = new THREE.MeshStandardMaterial({ color: '#3b322d', roughness: .7 });
  const songbirds = [];
  const perches = [
    [-10.4, 2.8, 16.4], [-14.6, 3.0, 16.8], [-4.5, 2.9, -14.8],
    [13.1, 2.7, 25.2], [-3.4, 3.2, -3.6], [11.4, 3.6, -12.6],
  ];
  for (let i = 0; i < perches.length; i++) {
    const [x, y, z] = perches[i];
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(.09, 7, 6), shrikeMat);
    body.scale.set(.85, .9, 1.35); g.add(body);
    const l = new THREE.Mesh(new THREE.BoxGeometry(.22, .015, .09), shrikeWingMat);
    l.position.x = -.12;
    const r = new THREE.Mesh(new THREE.BoxGeometry(.22, .015, .09), shrikeWingMat);
    r.position.x = .12;
    g.add(l, r); g.position.set(x, y, z); root.add(g);
    songbirds.push({ g, l, r, home: new THREE.Vector3(x, y, z), flyTimer: 0, phase: rand(0, 6.28) });
  }

  // --- 4. 麦田彩蝶与一候青螳螂（补全螳螂镰刀前足与触须） ---
  const butterflyColors = ['#ffd97d', '#9ce8f5', '#f7b3cc', '#ffffff'];
  const butterflies = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const col = butterflyColors[i % butterflyColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const lw = new THREE.Mesh(new THREE.CircleGeometry(.065, 5), mat); lw.position.x = -.05;
    const rw = new THREE.Mesh(new THREE.CircleGeometry(.065, 5), mat); rw.position.x = .05;
    const lp = new THREE.Group(); lp.add(lw); const rp = new THREE.Group(); rp.add(rw);
    g.add(lp, rp); root.add(g);
    butterflies.push({
      g, lp, rp,
      cx: i < 7 ? rand(-16, -8) : rand(-14, 16),
      cz: i < 7 ? rand(14, 23) : rand(-10, 12),
      ph: rand(0, 6.28),
    });
  }

  const mantisMat = new THREE.MeshStandardMaterial({ color: '#6ba844', roughness: .6 });
  const mantises = [];
  for (const [mx, mz, myaw] of [[-9.2, 15.2, .4], [-5.3, 7.4, -.5], [10.0, 1.1, 1.2], [-12.5, 19.3, 2.1]]) {
    const mg = new THREE.Group();
    const thorax = new THREE.Mesh(new THREE.CylinderGeometry(.016, .022, .16, 5), mantisMat);
    thorax.rotation.x = .45; thorax.position.set(0, .09, 0);
    const abd = new THREE.Mesh(new THREE.SphereGeometry(.034, 6, 5), mantisMat);
    abd.scale.set(.8, .7, 1.8); abd.position.set(0, .05, -.08);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.024, 6, 5), mantisMat);
    head.position.set(0, .17, .05);
    // 标志性双镰捕捉足
    for (const sx of [-.028, .028]) {
      const upper = new THREE.Mesh(new THREE.BoxGeometry(.012, .065, .012), mantisMat);
      upper.position.set(sx, .13, .065); upper.rotation.x = .65;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(.010, .065, .012), mantisMat);
      blade.position.set(sx, .10, .09); blade.rotation.x = -.95;
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .07, 4), mantisMat);
      ant.position.set(sx * .5, .20, .07); ant.rotation.x = .5; ant.rotation.z = sx * -4;
      mg.add(upper, blade, ant);
    }
    mg.add(thorax, abd, head);
    mg.position.set(mx, groundHeight(mx, mz) + .04, mz);
    mg.rotation.y = myaw;
    root.add(mg);
    mantises.push({ mg, head, ph: rand(0, 6.28) });
  }

  // --- 5. 小狗「阿禾」自由奔跑 + 随行拾麦 + 抚摸互动 ---
  const dogWaypoints = [
    new THREE.Vector3(-4.5, 0, 5.2),
    new THREE.Vector3(2.8, 0, -2.5),
    new THREE.Vector3(8.5, 0, -14.2),
    new THREE.Vector3(12.2, 0, -9.8),
    new THREE.Vector3(-11.2, 0, 16.8),
    new THREE.Vector3(-8.0, 0, -1.5),
  ];
  const dogAI = {
    pos: new THREE.Vector3(1.4, 0, -8.5),
    yaw: .3,
    target: dogWaypoints[0].clone(),
    mode: 'roam',
    waitTimer: 1.5,
    followUntil: 0,
    petPoseTimer: 0,
    happyTimer: 0,
    shakeWetTimer: 0,
    prevWeather: 'sun',
    sprint: false,
  };
  let dogActor = null;
  let cuckooClock = 5, frogClock = 3.5;
  const pendingEvents = [];

  function popEvents() {
    if (!pendingEvents.length) return [];
    return pendingEvents.splice(0, pendingEvents.length);
  }

  function bindActors(assets) {
    if (assets?.dogActor) {
      dogActor = assets.dogActor;
      dogAI.pos.copy(dogActor.root.position);
    }
  }

  function callDog(playerPos) {
    dogAI.followUntil = 90;
    dogAI.mode = 'follow';
    if (playerPos) dogAI.target.set(playerPos.x + 1.5, 0, playerPos.z + 1.5);
    audio?.play?.('whistle');
    setTimeout(() => audio?.play?.('bark'), 220);
  }

  function dogBlocked(x, z) {
    return colliders.some(c => Math.hypot(x - c.x, z - c.z) < c.r + .38);
  }
  function stepDog(tx, tz, speed, dt) {
    const dx = tx - dogAI.pos.x, dz = tz - dogAI.pos.z;
    const len = Math.hypot(dx, dz);
    if (len < .001) return 0;
    const step = Math.min(len, speed * dt);
    const nx = dogAI.pos.x + (dx / len) * step;
    const nz = dogAI.pos.z + (dz / len) * step;
    if (!dogBlocked(nx, nz)) {
      dogAI.pos.x = nx; dogAI.pos.z = nz;
      dogAI.yaw = Math.atan2(dx, dz);
      return len;
    }
    // 遇柱/墙阻隔时沿左右切向绕障
    for (const sign of [1, -1]) {
      const sx = dogAI.pos.x + (-dz / len * sign) * step * .9 + (dx / len) * step * .2;
      const sz = dogAI.pos.z + (dx / len * sign) * step * .9 + (dz / len) * step * .2;
      if (!dogBlocked(sx, sz)) {
        dogAI.pos.x = sx; dogAI.pos.z = sz;
        dogAI.yaw = Math.atan2(sx - dogAI.pos.x + dx * .1, sz - dogAI.pos.z + dz * .1);
        return len;
      }
    }
    return len;
  }

  function petDog(playerPos = null) {
    dogAI.petPoseTimer = 1.65;
    dogAI.happyTimer = 3.2;
    dogAI.followUntil = Math.max(dogAI.followUntil, 45);
    if (playerPos) {
      const dx = dogAI.pos.x - playerPos.x, dz = dogAI.pos.z - playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.08 || dist < .64 || dogBlocked(dogAI.pos.x, dogAI.pos.z)) {
        const dirX = dist > .01 ? dx / dist : 0, dirZ = dist > .01 ? dz / dist : 1;
        const aimX = playerPos.x + dirX * .92, aimZ = playerPos.z + dirZ * .92;
        if (!dogBlocked(aimX, aimZ)) {
          dogAI.target.set(aimX, 0, aimZ);
        }
      }
      dogAI.yaw = Math.atan2(playerPos.x - dogAI.pos.x, playerPos.z - dogAI.pos.z);
    }
    if (dogActor) dogActor.setAction('Idle');
    audio?.play?.('pet');
  }

  function dogFollowing() {
    return dogAI.followUntil > 0;
  }

  function dogFollowSeconds() {
    return Math.max(0, Math.ceil(dogAI.followUntil));
  }

  function update(dt, time, ctx = {}) {
    const { playerPos, weather = 'sun', playing = false, night = 0, pentadStage = 0 } = ctx;
    const isNight = night > .5;

    // 芒种物候声景：二候鸣禽/布谷；三候“反舌无声”转清幽；夏夜塘畔蛙声一片
    if (playing && weather !== 'rain') {
      if (!isNight && pentadStage < 2) {
        cuckooClock -= dt;
        if (cuckooClock <= 0) {
          audio?.play?.('cuckoo');
          cuckooClock = 14 + Math.random() * 14;
        }
      } else if (isNight) {
        frogClock -= dt;
        if (frogClock <= 0) {
          audio?.play?.('frog');
          frogClock = 3.2 + Math.random() * 4.5;
        }
      }
    }

    // 1. 小狗阿禾 AI（避障、大院外候待、雨后甩水与乖巧仰首）
    if (dogAI.prevWeather === 'rain' && weather === 'sun') {
      dogAI.shakeWetTimer = 1.6;
      pendingEvents.push('dogShake');
    }
    dogAI.prevWeather = weather;

    if (dogActor) {
      if (dogAI.followUntil > 0) dogAI.followUntil = Math.max(0, dogAI.followUntil - dt);
      if (dogAI.petPoseTimer > 0) dogAI.petPoseTimer = Math.max(0, dogAI.petPoseTimer - dt);
      if (dogAI.happyTimer > 0) dogAI.happyTimer = Math.max(0, dogAI.happyTimer - dt);
      if (dogAI.shakeWetTimer > 0) dogAI.shakeWetTimer = Math.max(0, dogAI.shakeWetTimer - dt);

      if (dogAI.petPoseTimer > 0) {
        dogActor.setAction('Idle');
        if (playerPos) {
          const distToPlayer = Math.hypot(playerPos.x - dogAI.pos.x, playerPos.z - dogAI.pos.z);
          if (distToPlayer > 1.06 && dogAI.petPoseTimer > 1.15) {
            const dx = dogAI.pos.x - playerPos.x, dz = dogAI.pos.z - playerPos.z;
            const len = Math.max(.01, Math.hypot(dx, dz));
            stepDog(playerPos.x + (dx / len) * .90, playerPos.z + (dz / len) * .90, 4.2, dt);
          }
          const targetYaw = Math.atan2(playerPos.x - dogAI.pos.x, playerPos.z - dogAI.pos.z);
          const diff = Math.atan2(Math.sin(targetYaw - dogAI.yaw), Math.cos(targetYaw - dogAI.yaw));
          dogAI.yaw += diff * (1 - Math.exp(-dt * 14));
        }
      } else if (dogAI.happyTimer > 0) {
        dogActor.setAction('Run');
        if (playerPos) {
          dogAI.yaw = Math.atan2(playerPos.x - dogAI.pos.x, playerPos.z - dogAI.pos.z);
        }
      } else if (dogAI.followUntil > 0 && playerPos) {
        const inHubOrDepot = (playerPos.x >= -1.8 && playerPos.x <= 19.8 && playerPos.z >= -27.8 && playerPos.z <= -11.5);
        const desiredStandOff = inHubOrDepot ? 3.2 : 1.75;
        const distToPlayer = Math.hypot(playerPos.x - dogAI.pos.x, playerPos.z - dogAI.pos.z);
        if (distToPlayer > desiredStandOff + 1.25) {
          const angle = Math.atan2(dogAI.pos.x - playerPos.x, dogAI.pos.z - playerPos.z);
          dogAI.target.set(
            playerPos.x + Math.sin(angle + Math.sin(time * .5) * .25) * desiredStandOff,
            0,
            playerPos.z + Math.cos(angle + Math.sin(time * .5) * .25) * desiredStandOff,
          );
          const run = distToPlayer > 6.5;
          dogActor.setAction(run ? 'Run' : 'Walk');
          stepDog(dogAI.target.x, dogAI.target.z, run ? 5.8 : 3.2, dt);
        } else {
          dogActor.setAction('Idle');
        }
      } else {
        if (dogAI.mode === 'wait') {
          dogActor.setAction('Idle');
          dogAI.waitTimer -= dt;
          if (dogAI.waitTimer <= 0) {
            dogAI.mode = 'roam';
            dogAI.target.copy(dogWaypoints[Math.floor(Math.random() * dogWaypoints.length)]);
            dogAI.sprint = Math.random() < .42;
          }
        } else {
          const dx = dogAI.target.x - dogAI.pos.x, dz = dogAI.target.z - dogAI.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist < .6) {
            dogAI.mode = 'wait';
            dogAI.waitTimer = rand(1.6, 4.2);
          } else {
            dogActor.setAction(dogAI.sprint ? 'Run' : 'Walk');
            stepDog(dogAI.target.x, dogAI.target.z, dogAI.sprint ? 4.9 : 2.3, dt);
          }
        }
      }
      const hop = (dogAI.petPoseTimer <= 0 && dogAI.happyTimer > 0) ? Math.abs(Math.sin(time * 12)) * .22 : 0;
      dogAI.pos.y = groundHeight(dogAI.pos.x, dogAI.pos.z) + hop;
      dogActor.root.position.copy(dogAI.pos);
      dogActor.root.rotation.y = dogAI.yaw;
      dogActor.root.rotation.z = dogAI.shakeWetTimer > 0 ? Math.sin(time * 32) * .26
        : dogAI.petPoseTimer > 0 ? Math.sin(time * 7.5) * .045 : 0;
      dogActor.model.position.set(0, 0, 0);
      dogActor.model.rotation.set(0, 0, 0);
      if (dogActor.head) dogActor.head.rotation.x = dogAI.petPoseTimer > 0 ? -.22 : 0;
      if (dogActor.tail) dogActor.tail.rotation.y = (dogAI.petPoseTimer > 0 || dogAI.happyTimer > 0) ? Math.sin(time * 18) * .45 : 0;
    }

    // 2. 白鹭群
    for (const e of egrets) {
      if (e.state === 'wading') {
        const dPlayer = playerPos ? Math.hypot(playerPos.x - e.g.position.x, playerPos.z - e.g.position.z) : 99;
        const dDog = Math.hypot(dogAI.pos.x - e.g.position.x, dogAI.pos.z - e.g.position.z);
        if (!isNight && (dPlayer < 6.2 || dDog < 4.5)) {
          e.state = 'flying';
          e.origin.copy(e.g.position);
          e.spotIdx = (e.spotIdx + 1 + Math.floor(Math.random() * 2)) % waterSpots.length;
          const next = waterSpots[e.spotIdx];
          e.target.set(next.x + rand(-1.5, 1.5), .08, next.z + rand(-1.5, 1.5));
          e.flightT = 0;
          if (playing && dPlayer < 7.5) {
            audio?.play?.('whoosh', 1.25);
            pendingEvents.push('egretStartle');
          }
        } else {
          const peck = isNight ? 0 : Math.max(0, Math.sin(time * 1.4 + e.phase) - .6) * 2.2;
          e.neck.rotation.x = peck * .65;
          for (const w of e.wings) w.pivot.rotation.z = w.side * -1.25;
          e.g.rotation.y = e.phase + Math.sin(time * .3 + e.phase) * (isNight ? .08 : .4);
        }
      } else {
        e.flightT += dt / 5.2;
        if (e.flightT >= 1) {
          e.state = 'wading';
          e.g.position.copy(e.target);
        } else {
          const t = e.flightT, ease = t * t * (3 - 2 * t);
          e.g.position.lerpVectors(e.origin, e.target, ease);
          e.g.position.y += Math.sin(t * Math.PI) * 8.5;
          e.g.rotation.y = Math.atan2(e.target.x - e.origin.x, e.target.z - e.origin.z);
          e.neck.rotation.x = -.18;
          const flap = Math.sin(time * 11 + e.phase) * .68;
          for (const w of e.wings) w.pivot.rotation.z = w.side * flap;
        }
      }
    }

    // 4. 家燕（入夜归巢隐去）
    for (const s of swallows) {
      s.g.visible = !isNight;
      if (isNight) continue;
      const a = time * s.speed + s.phase;
      const nx = s.cx + Math.cos(a) * s.rx;
      const nz = s.cz + Math.sin(a * 1.0) * s.rz;
      const ny = (weather === 'rain' ? s.baseY * .65 : s.baseY) + Math.sin(a * 2.3) * .55;
      const dx = -Math.sin(a) * s.rx, dz = Math.cos(a) * s.rz;
      s.g.position.set(nx, ny, nz);
      s.g.rotation.y = Math.atan2(dx, dz);
      const flap = Math.sin(time * 16 + s.phase) * .65;
      s.lp.rotation.z = flap;
      s.rp.rotation.z = -flap;
    }

    // 5. 枝头鸣禽（三候“反舌无声”与入夜后静栖不噪）
    const quietBirds = isNight || pentadStage >= 2;
    for (const b of songbirds) {
      const d = playerPos ? Math.hypot(playerPos.x - b.g.position.x, playerPos.z - b.g.position.z) : 99;
      if (!quietBirds && d < 4.5 && b.flyTimer <= 0) b.flyTimer = 3.2;
      if (b.flyTimer > 0) {
        b.flyTimer -= dt;
        const p = 1 - b.flyTimer / 3.2;
        b.g.position.set(b.home.x + Math.sin(p * Math.PI * 2) * 3.5, b.home.y + Math.sin(p * Math.PI) * 3.8, b.home.z + Math.cos(p * Math.PI * 2) * 3.5);
        const flap = Math.sin(time * 20) * .7;
        b.l.rotation.z = flap; b.r.rotation.z = -flap;
      } else {
        b.g.position.copy(b.home);
        b.l.rotation.z = -.8; b.r.rotation.z = .8;
        b.g.rotation.y = quietBirds ? b.phase : Math.sin(time * 1.7 + b.phase) * .7;
      }
    }

    // 6. 彩蝶（雨天与夜晚隐去）与青螳螂
    const hideInsects = weather === 'rain' || isNight;
    for (const bf of butterflies) {
      bf.g.visible = !hideInsects;
      if (hideInsects) continue;
      const a = time * .9 + bf.ph;
      bf.g.position.set(bf.cx + Math.cos(a) * 1.4, .65 + Math.sin(a * 2.5) * .35, bf.cz + Math.sin(a * 1.3) * 1.2);
      bf.g.rotation.y = -a;
      const flap = Math.sin(time * 22 + bf.ph) * .95;
      bf.lp.rotation.z = flap; bf.rp.rotation.z = -flap;
    }
    for (const m of mantises) {
      m.head.rotation.y = Math.sin(time * 1.3 + m.ph) * .45;
    }
  }

  function getDogPosition() {
    return dogAI.pos;
  }

  return { bindActors, callDog, petDog, dogFollowing, dogFollowSeconds, getDogPosition, popEvents, update };
}
