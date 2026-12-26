import * as THREE from 'three';
import { settleRainExposure } from './rules.js';
import { currentSolarStage, sampleWeatherAt } from './progression.js';

export const DIURNAL_STOPS = [
  { p: 0, sky: '#2c6eb8', horizon: '#ecd8b8', sunCol: '#ffd280', sunInt: 2.90, hemiInt: .52, ground: '#8c6a3e', fogDen: .0016, fogBase: .42, fogFall: .105, warmth: .64, night: 0, dir: [.76, .28, -.42] },
  { p: 42, sky: '#2a72be', horizon: '#e4dac4', sunCol: '#ffdfa0', sunInt: 3.00, hemiInt: .56, ground: '#937044', fogDen: .0014, fogBase: .36, fogFall: .102, warmth: .48, night: 0, dir: [.52, .44, -.48] },
  { p: 80, sky: '#266db8', horizon: '#d8e2e6', sunCol: '#ffe8b8', sunInt: 3.08, hemiInt: .60, ground: '#967347', fogDen: .0013, fogBase: .32, fogFall: .100, warmth: .36, night: 0, dir: [-.06, .66, -.54] },
  { p: 104, sky: '#3072ba', horizon: '#e8d8be', sunCol: '#ffd58c', sunInt: 3.02, hemiInt: .58, ground: '#946e42', fogDen: .0017, fogBase: .38, fogFall: .095, warmth: .54, night: 0, dir: [-.36, .52, -.48] },
  { p: 132, sky: '#4379ba', horizon: '#f3d7ac', sunCol: '#ffc86e', sunInt: 3.24, hemiInt: .72, ground: '#9c734c', fogDen: .0032, fogBase: .45, fogFall: .087, warmth: .78, night: 0, dir: [-.60, .44, -.40] },
  { p: 162, sky: '#324886', horizon: '#f89c52', sunCol: '#ff8a34', sunInt: 3.12, hemiInt: .56, ground: '#6d5548', fogDen: .0040, fogBase: .52, fogFall: .082, warmth: 1.0, night: .04, dir: [-.84, .18, -.32] },
  { p: 184, sky: '#273868', horizon: '#b4786e', sunCol: '#e88862', sunInt: 1.48, hemiInt: .55, ground: '#645c5a', fogDen: .0045, fogBase: .50, fogFall: .078, warmth: .72, night: .30, dir: [-.86, .13, -.26] },
  { p: 202, sky: '#1d304f', horizon: '#44506c', sunCol: '#9aa8d0', sunInt: .08, hemiInt: .58, ground: '#586668', fogDen: .0048, fogBase: .48, fogFall: .076, warmth: .18, night: .66, dir: [-.58, .15, -.14] },
  { p: 212, sky: '#14243e', horizon: '#2b3952', sunCol: '#86a9de', sunInt: 0, hemiInt: .55, ground: '#556467', fogDen: .0049, fogBase: .47, fogFall: .075, warmth: .06, night: .84, dir: [-.56, .14, -.12] },
  { p: 220, sky: '#0e1d34', horizon: '#1f3149', sunCol: '#8fb0f2', sunInt: 0, hemiInt: .50, ground: '#536366', fogDen: .0050, fogBase: .46, fogFall: .074, warmth: .01, night: .94, dir: [.56, .48, .66] },
  { p: 236, sky: '#0b182a', horizon: '#182c42', sunCol: '#8fb0f2', sunInt: .95, hemiInt: .46, ground: '#526266', fogDen: .0050, fogBase: .46, fogFall: .074, warmth: 0, night: 1, dir: [.56, .48, .66] },
  { p: 326, sky: '#0d1d32', horizon: '#1c3248', sunCol: '#8fb0f2', sunInt: .9, hemiInt: .45, ground: '#526266', fogDen: .0050, fogBase: .50, fogFall: .075, warmth: 0, night: .98, dir: [.56, .48, .66] },
  { p: 342, sky: '#192e4c', horizon: '#3b4a62', sunCol: '#9ab0d4', sunInt: 0, hemiInt: .57, ground: '#5c6a6a', fogDen: .0049, fogBase: .58, fogFall: .081, warmth: .06, night: .74, dir: [.56, .48, .66] },
  { p: 350, sky: '#233c60', horizon: '#5a667c', sunCol: '#b6c5e0', sunInt: 0, hemiInt: .61, ground: '#616e6c', fogDen: .0048, fogBase: .61, fogFall: .083, warmth: .15, night: .56, dir: [.68, .15, -.34] },
  { p: 358, sky: '#2d4e78', horizon: '#8b8a92', sunCol: '#d6c8c0', sunInt: .22, hemiInt: .65, ground: '#6c7266', fogDen: .0046, fogBase: .62, fogFall: .086, warmth: .28, night: .40, dir: [.71, .18, -.37] },
  { p: 374, sky: '#34639e', horizon: '#f0bc88', sunCol: '#ffb468', sunInt: 1.88, hemiInt: .62, ground: '#746858', fogDen: .0044, fogBase: .62, fogFall: .088, warmth: .68, night: .16, dir: [.80, .18, -.38] },
  { p: 396, sky: '#4384c6', horizon: '#f0d6b2', sunCol: '#ffd484', sunInt: 2.86, hemiInt: .73, ground: '#927a56', fogDen: .0036, fogBase: .56, fogFall: .093, warmth: .60, night: .02, dir: [.74, .32, -.44] },
].map(s => ({
  ...s,
  skyCol: new THREE.Color(s.sky),
  horCol: new THREE.Color(s.horizon),
  sCol: new THREE.Color(s.sunCol),
  gCol: new THREE.Color(s.ground),
  dirVec: new THREE.Vector3(...s.dir).normalize(),
}));

function pchipSample(y0, y1, y2, y3, u, h0, h1, h2) {
  const d0 = (y1 - y0) / h0, d1 = (y2 - y1) / h1, d2 = (y3 - y2) / h2;
  const m1 = (d0 * d1 > 0) ? (2 * h1 + h0 + h1 + 2 * h0) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1) : 0;
  const m2 = (d1 * d2 > 0) ? (2 * h2 + h1 + h2 + 2 * h1) / ((2 * h2 + h1) / d1 + (h2 + 2 * h1) / d2) : 0;
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y1 + (u3 - 2 * u2 + u) * h1 * m1 + (-2 * u3 + 3 * u2) * y2 + (u3 - u2) * h1 * m2;
}

function pchipColor(out, c0, c1, c2, c3, u, h0, h1, h2) {
  out.setRGB(
    Math.max(0, pchipSample(c0.r, c1.r, c2.r, c3.r, u, h0, h1, h2)),
    Math.max(0, pchipSample(c0.g, c1.g, c2.g, c3.g, u, h0, h1, h2)),
    Math.max(0, pchipSample(c0.b, c1.b, c2.b, c3.b, u, h0, h1, h2)),
  );
}

export function sampleDiurnal(p, out = {}) {
  const n = DIURNAL_STOPS.length;
  let i = n - 1;
  for (let k = 0; k < n - 1; k++) {
    if (p >= DIURNAL_STOPS[k].p && p < DIURNAL_STOPS[k + 1].p) { i = k; break; }
  }
  const s0 = DIURNAL_STOPS[(i - 1 + n) % n];
  const s1 = DIURNAL_STOPS[i];
  const s2 = DIURNAL_STOPS[(i + 1) % n];
  const s3 = DIURNAL_STOPS[(i + 2) % n];
  const span = (a, b) => (b.p > a.p ? b.p - a.p : 420 - a.p + b.p) || 1;
  const h0 = span(s0, s1), h1 = span(s1, s2), h2 = span(s2, s3);
  const dist = p >= s1.p ? p - s1.p : 420 - s1.p + p;
  const u = THREE.MathUtils.clamp(dist / h1, 0, 1);
  if (out.sky) pchipColor(out.sky, s0.skyCol, s1.skyCol, s2.skyCol, s3.skyCol, u, h0, h1, h2);
  if (out.horizon) pchipColor(out.horizon, s0.horCol, s1.horCol, s2.horCol, s3.horCol, u, h0, h1, h2);
  if (out.sun) pchipColor(out.sun, s0.sCol, s1.sCol, s2.sCol, s3.sCol, u, h0, h1, h2);
  if (out.ground) pchipColor(out.ground, s0.gCol, s1.gCol, s2.gCol, s3.gCol, u, h0, h1, h2);
  if (out.dir) {
    out.dir.set(
      pchipSample(s0.dirVec.x, s1.dirVec.x, s2.dirVec.x, s3.dirVec.x, u, h0, h1, h2),
      pchipSample(s0.dirVec.y, s1.dirVec.y, s2.dirVec.y, s3.dirVec.y, u, h0, h1, h2),
      pchipSample(s0.dirVec.z, s1.dirVec.z, s2.dirVec.z, s3.dirVec.z, u, h0, h1, h2),
    ).normalize();
  }
  return {
    sunInt: Math.max(0, pchipSample(s0.sunInt, s1.sunInt, s2.sunInt, s3.sunInt, u, h0, h1, h2)),
    hemiInt: Math.max(0, pchipSample(s0.hemiInt, s1.hemiInt, s2.hemiInt, s3.hemiInt, u, h0, h1, h2)),
    fogDen: Math.max(0, pchipSample(s0.fogDen, s1.fogDen, s2.fogDen, s3.fogDen, u, h0, h1, h2)),
    fogBase: pchipSample(s0.fogBase, s1.fogBase, s2.fogBase, s3.fogBase, u, h0, h1, h2),
    fogFall: Math.max(.01, pchipSample(s0.fogFall, s1.fogFall, s2.fogFall, s3.fogFall, u, h0, h1, h2)),
    warmth: THREE.MathUtils.clamp(pchipSample(s0.warmth, s1.warmth, s2.warmth, s3.warmth, u, h0, h1, h2), 0, 1),
    night: THREE.MathUtils.clamp(pchipSample(s0.night, s1.night, s2.night, s3.night, u, h0, h1, h2), 0, 1),
  };
}

export function createAtmosphere({
  renderer,
  scene,
  sun,
  hemi,
  light,
  grade,
  cells,
  fieldProps,
  audio,
  orbit,
  compactRender,
  getState,
  getWeather,
  setWeather,
  markDirty,
  actorPosition,
  burst,
  toast,
  updateFarmAlert,
  updateHUD,
  $,
}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader?.();
  const envUniforms = {
    uSky: { value: new THREE.Color('#5393c7') },
    uHorizon: { value: new THREE.Color('#e1e7da') },
    uGround: { value: new THREE.Color('#526542') },
    uSun: { value: new THREE.Vector3(-0.5, 0.6, 0.5).normalize() },
    uSunCol: { value: new THREE.Color('#ffe9c4') },
    uNight: { value: 0 },
    uRain: { value: 0 },
    uInt: { value: 1 },
  };
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 24, 14),
    new THREE.ShaderMaterial({
      uniforms: envUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: 'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 uSky,uHorizon,uGround,uSun,uSunCol;uniform float uNight,uRain,uInt;varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        vec3 zenith=uSky*vec3(.78,.94,1.14);
        vec3 sky=mix(uHorizon,zenith,pow(smoothstep(0.,.52,max(d.y,0.)),.72));
        vec3 gnd=mix(uHorizon*.72,uGround,smoothstep(0.,.55,-min(d.y,0.)));
        vec3 col=d.y>=0.?sky:gnd;
        float sunCos=max(dot(d,uSun),0.);
        float lowSun=(1.-smoothstep(.10,.46,uSun.y))*(1.-uNight*.85);
        float lobe=pow(sunCos,7.)*(.28+.22*lowSun)+pow(sunCos,32.)*(.55+.35*lowSun);
        col+=uSunCol*lobe*(1.-uRain*.85)*(1.-uNight*.92);
        float moonCos=max(dot(d,normalize(vec3(.56,.48,.66))),0.);
        col+=vec3(.38,.50,.72)*pow(moonCos,32.)*uNight*(1.-uRain*.8);
        gl_FragColor=vec4(col*uInt,1.);
      }`,
    }),
  );
  envScene.add(envDome);
  const hasSceneEnvInt = 'environmentIntensity' in scene;
  let envTarget = null, lastEnvNight = -9, lastEnvSunY = -9, lastEnvRain = -9, lastEnvAt = -99;
  const lastEnvSky = new THREE.Color(-1, -1, -1), lastEnvHor = new THREE.Color(-1, -1, -1);

  const colors = Object.fromEntries(Object.entries({
    day: '#5393c7', dusk: '#6a729f', rain: '#788896', horizon: '#e1e7da', afterglow: '#f2b382',
    overcast: '#b7c4c2', sun: '#ffe9c4', amber: '#ffa65c', cloudLight: '#dce5ee', bounce: '#b08b64', coolGround: '#64726d',
  }).map(([k, v]) => [k, new THREE.Color(v)]));

  const tmpMoonFill = new THREE.Color('#7f9ed2');
  const atmTargetSky = new THREE.Color();
  const atmTargetHor = new THREE.Color();
  const atmTargetSun = new THREE.Color();
  const atmTargetGnd = new THREE.Color();
  const atmTargetHemi = new THREE.Color();
  const atmStageSun = new THREE.Color();
  const atmStageHor = new THREE.Color();
  const atmCloudSky = new THREE.Color('#8697a4');
  const atmCloudHor = new THREE.Color('#c6d0ce');
  const atmTargetDir = new THREE.Vector3();
  const rainDropPos = new THREE.Vector3();
  const sampleOut = { sky: atmTargetSky, horizon: atmTargetHor, sun: atmTargetSun, ground: atmTargetGnd, dir: atmTargetDir };

  const rainCount = 680, rainPositions = new Float32Array(rainCount * 6), rainInfo = [];
  for (let i = 0; i < rainCount; i++) rainInfo.push({
    x: (Math.random() - .5) * 70,
    z: (Math.random() - .5) * 60,
    y: Math.random() * 24,
    len: .72 + Math.random() * .65,
    spd: .86 + Math.random() * .32,
  });
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#d9e7dc', transparent: true, opacity: .34, depthWrite: false }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  // 雨滴落地水花微涟漪池（柔边圆环着色器，避开大院屋檐）
  const splashGeo = new THREE.PlaneGeometry(1, 1); splashGeo.rotateX(-Math.PI / 2);
  const rainSplashes = Array.from({ length: 24 }, (_, i) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uOp: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uP, uOp; varying vec2 vUv;
      void main(){
        float r = length(vUv);
        if (r > 1.0) discard;
        float rad = 0.14 + 0.78 * (1.0 - (1.0 - uP) * (1.0 - uP));
        float ring = exp(-pow((r - rad) / 0.11, 2.0));
        float a = ring * (1.0 - uP) * (1.0 - uP) * uOp;
        if (a < 0.004) discard;
        gl_FragColor = vec4(0.84, 0.93, 0.92, a);
      }`,
    });
    const m = new THREE.Mesh(splashGeo, mat);
    m.visible = false;
    m.userData = { t: i / 24, d: .42 + (i % 5) * .06 };
    scene.add(m);
    return m;
  });

  let atmospherePrimed = false;
  let rainVisualAmt = 0;
  let dropRainWarnDay = -1;
  let preRainThunderDay = -1;
  let rainOnsetThunderDay = -1;
  let afterRainDropTimer = 0;

  function updateIBL(force = false) {
    const { data, autoQualityStage, elapsed, timelapse } = getState();
    const iblOn = data.quality === 'high' || (data.quality === 'auto' && autoQualityStage <= 2);
    light.fhIbl.value = iblOn ? 1 : 0;
    if (!iblOn) {
      if (scene.environment) scene.environment = null;
      if (envTarget) { envTarget.dispose(); envTarget = null; }
      return;
    }
    const nVal = light.fhNight.value, wet = light.fhRain.value, sunY = light.fhSun.value.y;
    const envInt = THREE.MathUtils.lerp(.54, .28, nVal) * (1 - wet * .20);
    if (hasSceneEnvInt) scene.environmentIntensity = envInt;
    envUniforms.uInt.value = hasSceneEnvInt ? 1 : envInt;
    const colorDelta = Math.abs(light.fhSky.value.r - lastEnvSky.r) + Math.abs(light.fhSky.value.g - lastEnvSky.g) + Math.abs(light.fhSky.value.b - lastEnvSky.b)
      + Math.abs(light.fhHorizon.value.r - lastEnvHor.r) + Math.abs(light.fhHorizon.value.g - lastEnvHor.g) + Math.abs(light.fhHorizon.value.b - lastEnvHor.b);
    const bigJump = Math.abs(nVal - lastEnvNight) > .08 || Math.abs(sunY - lastEnvSunY) > .08 || colorDelta > .12;
    const changed = Math.abs(nVal - lastEnvNight) > .008 || Math.abs(sunY - lastEnvSunY) > .008 || Math.abs(wet - lastEnvRain) > .018 || colorDelta > .014;
    const interval = timelapse ? .25 : data.quality === 'high' ? .45 : compactRender() ? 1.2 : .65;
    if (force || !envTarget || (bigJump && elapsed - lastEnvAt >= .22) || (changed && elapsed - lastEnvAt >= interval)) {
      const blend = (force || !envTarget) ? 1 : .42;
      envUniforms.uSky.value.lerp(light.fhSky.value, blend);
      envUniforms.uHorizon.value.lerp(light.fhHorizon.value, blend);
      envUniforms.uGround.value.lerp(hemi.groundColor, blend);
      envUniforms.uSun.value.lerp(light.fhSun.value, blend).normalize();
      envUniforms.uSunCol.value.lerp(light.fhSunColor.value, blend);
      envUniforms.uNight.value = THREE.MathUtils.lerp(envUniforms.uNight.value, nVal, blend);
      envUniforms.uRain.value = THREE.MathUtils.lerp(envUniforms.uRain.value, wet, blend);
      const nextEnv = pmrem.fromScene(envScene, .04);
      scene.environment = nextEnv.texture;
      if (envTarget) envTarget.dispose();
      envTarget = nextEnv;
      lastEnvNight = envUniforms.uNight.value;
      lastEnvSunY = envUniforms.uSun.value.y;
      lastEnvRain = envUniforms.uRain.value;
      lastEnvAt = elapsed;
      lastEnvSky.copy(envUniforms.uSky.value);
      lastEnvHor.copy(envUniforms.uHorizon.value);
    }
  }

  function update(dt) {
    const { data, playing, mode, photoMode, photoLight, elapsed, timelapse } = getState();
    const { stage: solarStage } = currentSolarStage(data);
    const wState = sampleWeatherAt(data.time, data.rainUntil);
    const photoOverride = !timelapse && photoMode && photoLight !== 'current';
    const isTimelapse = Boolean(timelapse);
    if (!isTimelapse) {
      const rainLead = wState.forecast.start - wState.phase;
      if (playing && wState.forecast.hasRain && rainLead > 18 && rainLead <= 60 && dropRainWarnDay !== wState.day) {
        const exposed = cells.reduce((sum, c) => sum + (c.dropGrain || 0), 0);
        if (exposed > 0) {
          dropRainWarnDay = wState.day;
          toast(`约 ${Math.ceil(rainLead)} 秒后落雨，田间尚有 ${exposed} 份麦穗，先拾穗入仓更安稳。`, 'rain', 5200);
        }
      }
      if (playing && wState.preRain && wState.weather !== 'rain' && preRainThunderDay !== wState.day) {
        preRainThunderDay = wState.day;
        audio.play?.('distantThunder', .85, -.35);
      }
      updateFarmAlert(wState);
      if ($('solar-dial-stage')) {
        $('solar-dial-stage').textContent = wState.stageTag || solarStage.title;
      }

      const curWeather = getWeather();
      const nextWeather = wState.weather;
      if (nextWeather !== curWeather || data.rainMoldActive !== (nextWeather === 'rain')) {
        const wasRain = curWeather === 'rain';
        setWeather(nextWeather);
        if (wasRain && nextWeather === 'sun') afterRainDropTimer = 16;
        if (playing && nextWeather === 'rain' && !wasRain && rainOnsetThunderDay !== wState.day) {
          rainOnsetThunderDay = wState.day;
          audio.play?.('distantThunder', 1.0, .25);
        }
        let moldNote = '';
        {
          const molded = settleRainExposure(data, cells, nextWeather);
          markDirty();
          if (molded.changed.length) {
            for (const idx of molded.changed) fieldProps.refreshCell(idx);
            markDirty();
            if (molded.lostGrain > 0) {
              moldNote = `（田间落穗受潮，损失 ${molded.lostGrain} 份；已入背篓与粮仓的收获安全。）`;
            }
          }
        }
        if (playing) {
          if (moldNote) toast(moldNote.slice(1, -1), 'rain', 4800);
          else if (nextWeather === 'sun' && wasRain) toast('雨霁天晴 · 可开镰、晒谷', 'sun', 2800);
        }
        updateHUD();
      }
    }
    if (afterRainDropTimer > 0) afterRainDropTimer = Math.max(0, afterRainDropTimer - dt);

    const actor = actorPosition();
    const inHubRoof = mode !== 'orbit' && actor.x >= .4 && actor.x <= 17.6 && actor.z >= -23.0 && actor.z <= -12.0;
    audio.setRoofShelter?.(inHubRoof);

    const targetRainVis = isTimelapse ? timelapse.rain : photoOverride ? 0 : wState.rainIntensity;
    const targetCloud = isTimelapse ? timelapse.cloud : photoOverride ? .16 : wState.cloudiness;
    rainVisualAmt = !atmospherePrimed ? targetRainVis : THREE.MathUtils.damp(rainVisualAmt, targetRainVis, isTimelapse ? 3.2 : photoOverride ? 2.8 : 1.35, dt);
    audio.setRainLevel?.(playing ? rainVisualAmt : rainVisualAmt * .5);

    const activeDrops = rainVisualAmt > .015 ? Math.min(rainInfo.length, Math.max(24, Math.round(rainInfo.length * Math.pow(rainVisualAmt, 1.15)))) : 0;
    rain.visible = activeDrops > 0;
    // Keep the line buffer allocated for smooth intensity changes, but only submit
    // the live prefix to WebGL. This avoids shading hundreds of hidden fallback
    // segments on low-end/mobile GPUs when drizzle is light.
    rainGeo.setDrawRange(0, activeDrops * 2);
    if (rain.visible) {
      rain.material.opacity = .06 + .28 * rainVisualAmt;
      const fallSpeed = 10.5 + 5.2 * rainVisualAmt;
      const windDrift = .9 + .85 * rainVisualAmt;
      const streakLen = .42 + .30 * rainVisualAmt;
      const center = actor;
      for (let i = 0; i < activeDrops; i++) {
        const off = i * 6;
        const rp = rainInfo[i];
        rp.y -= dt * fallSpeed * rp.spd; rp.x -= dt * windDrift;
        const rx = rp.x + center.x, rz = rp.z + center.z;
        const underEave = rx >= .2 && rx <= 17.8 && rz >= -23.2 && rz <= -11.8;
        if (rp.y < (underEave ? 3.85 : 0)) { rp.y = 24; rp.x = (Math.random() - .5) * 70; }
        const ry = rp.y;
        const sLen = streakLen * rp.len;
        rainPositions[off] = rx; rainPositions[off + 1] = ry; rainPositions[off + 2] = rz;
        rainPositions[off + 3] = rx + (.07 + .045 * rainVisualAmt) * rp.len; rainPositions[off + 4] = ry + sLen; rainPositions[off + 5] = rz;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
    const splashOn = rainVisualAmt > .08 && light.fhDetail.value > .5;
    for (const sp of rainSplashes) {
      if (!splashOn) { sp.visible = false; continue; }
      const s = sp.userData;
      s.t += dt / s.d;
      if (s.t >= 1) {
        s.t -= 1;
        const sx = actor.x + (Math.random() - .5) * 24;
        const sz = actor.z + (Math.random() - .5) * 24;
        const underEave = sx >= .2 && sx <= 17.8 && sz >= -23.2 && sz <= -11.8;
        sp.visible = !underEave;
        sp.position.set(sx, .055, sz);
        sp.scale.setScalar(.36 + Math.random() * .34);
      }
      if (sp.visible) {
        sp.material.uniforms.uP.value = s.t;
        sp.material.uniforms.uOp.value = .42 * rainVisualAmt;
      }
    }
    // 雨滴落地已由柔波水花涟漪承担，不再额外喷出亮点颗粒

    const photoPresetMap = { morning: 22, noon: 80, afternoon: 124, sunset: 165, night: 265 };
    const visualTime = isTimelapse ? timelapse.visualTime : photoOverride ? (photoPresetMap[photoLight] ?? 22) : data.time;
    const p = ((visualTime % 420) + 420) % 420;
    const diu = sampleDiurnal(p, sampleOut);

    if (solarStage.sunHex) {
      atmStageSun.set(solarStage.sunHex);
      atmTargetSun.lerp(atmStageSun, .16 * (1 - diu.night));
    }
    if (solarStage.horizonHex) {
      atmStageHor.set(solarStage.horizonHex);
      atmTargetHor.lerp(atmStageHor, .15 * (1 - diu.night));
    }

    const wetTarget = isTimelapse ? Math.min(1, timelapse.rain * 1.08) : photoOverride ? 0 : Math.min(1, wState.rainIntensity * 1.08);
    const wetRate = isTimelapse ? 3.2 : photoOverride ? 2.6 : (wetTarget > light.fhRain.value ? .48 : .22);
    const wet = light.fhRain.value = !atmospherePrimed ? wetTarget : THREE.MathUtils.damp(light.fhRain.value, wetTarget, wetRate, dt);
    const cloudRate = isTimelapse ? 3.2 : photoOverride ? 2.6 : .72;
    const cloudVal = light.fhCloud.value = !atmospherePrimed ? targetCloud : THREE.MathUtils.damp(light.fhCloud.value, targetCloud, cloudRate, dt);
    const atmRate = isTimelapse ? 4.2 : photoOverride ? 2.4 : 1.35;
    const atmAlpha = !atmospherePrimed ? 1 : (1 - Math.exp(-dt * atmRate));

    light.fhNight.value = !atmospherePrimed ? diu.night : THREE.MathUtils.damp(light.fhNight.value, diu.night, atmRate, dt);
    const nVal = light.fhNight.value;
    light.fhTime.value = elapsed;

    const preRainTint = !isTimelapse && !photoOverride && wState.preRain ? .15 : 0;
    const preCloudShade = Math.min(.78, (Math.max(0, cloudVal - .36) * .48 + preRainTint) * (1 - nVal * .65));
    atmTargetSky.lerp(atmCloudSky, preCloudShade).lerp(colors.rain, wet * .84);
    atmTargetHor.lerp(atmCloudHor, preCloudShade * .80).lerp(colors.overcast, wet * .84);
    light.fhSky.value.lerp(atmTargetSky, atmAlpha);
    light.fhHorizon.value.lerp(atmTargetHor, atmAlpha);
    scene.background.copy(light.fhHorizon.value);
    scene.fog.color.copy(scene.background);

    const targetFogDen = diu.fogDen + .0010 * preCloudShade + .0036 * wet;
    scene.fog.density = !atmospherePrimed ? targetFogDen : THREE.MathUtils.damp(scene.fog.density, targetFogDen, atmRate, dt);
    light.uFogBaseY.value = !atmospherePrimed ? diu.fogBase + .24 * wet : THREE.MathUtils.damp(light.uFogBaseY.value, diu.fogBase + .24 * wet, atmRate, dt);
    light.uFogFalloff.value = !atmospherePrimed ? diu.fogFall - .024 * wet : THREE.MathUtils.damp(light.uFogFalloff.value, diu.fogFall - .024 * wet, atmRate, dt);

    const extent = mode === 'orbit' ? THREE.MathUtils.clamp(orbit.distance * .66, 22, 56) : mode === 'drive' ? 22 : 16.5;
    if (sun.shadow.camera.right !== extent) {
      Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, far: 160 });
      sun.shadow.camera.updateProjectionMatrix();
    }
    const shadowCenter = actorPosition();
    const texel = (extent * 2) / sun.shadow.mapSize.x;
    const snapX = Math.round(shadowCenter.x / texel) * texel;
    const snapZ = Math.round(shadowCenter.z / texel) * texel;

    if (sun.intensity < .005 && diu.sunInt < .005) {
      light.fhSun.value.copy(atmTargetDir);
    } else {
      light.fhSun.value.lerp(atmTargetDir, atmAlpha);
      if (light.fhSun.value.lengthSq() < 1e-4) light.fhSun.value.copy(atmTargetDir);
      else light.fhSun.value.normalize();
    }
    sun.target.position.set(snapX, 0, snapZ);
    sun.position.copy(sun.target.position).addScaledVector(light.fhSun.value, 74);

    atmTargetSun.lerp(colors.cloudLight, Math.max(wet * .82, preCloudShade * .45));
    sun.color.lerp(atmTargetSun, atmAlpha);
    const cloudAtten = 1 - Math.max(0, cloudVal - .36) * .35;
    const targetSunInt = diu.sunInt * cloudAtten * (1 - wet * .64);
    sun.intensity = !atmospherePrimed ? targetSunInt : THREE.MathUtils.damp(sun.intensity, targetSunInt, atmRate, dt);
    light.fhSunColor.value.copy(sun.color).multiplyScalar(sun.intensity * .46);

    atmTargetHemi.copy(light.fhSky.value).lerp(light.fhHorizon.value, .52 * (1 - nVal * .7)).lerp(colors.cloudLight, (.06 + preCloudShade * .26 + wet * .34) * (1 - nVal * .6));
    atmTargetHemi.lerp(tmpMoonFill, nVal * .8);
    hemi.color.lerp(atmTargetHemi, atmAlpha);
    atmTargetGnd.lerp(colors.coolGround, Math.max(wet * .84, preCloudShade * .30));
    hemi.groundColor.lerp(atmTargetGnd, atmAlpha);
    const targetHemiInt = diu.hemiInt + nVal * .22 + (.16 * preCloudShade + .48 * wet) * (1 - nVal * .52);
    hemi.intensity = !atmospherePrimed ? targetHemiInt : THREE.MathUtils.damp(hemi.intensity, targetHemiInt, atmRate, dt);

    const targetWarmth = diu.warmth * (1 - wet * .65 - preCloudShade * .35);
    grade.uniforms.uWarmth.value = !atmospherePrimed ? targetWarmth : THREE.MathUtils.damp(grade.uniforms.uWarmth.value, targetWarmth, atmRate, dt);
    grade.uniforms.uNight.value = nVal;
    grade.uniforms.uRain.value = wet;
    grade.setView(photoMode);
    const lowSunAmt = THREE.MathUtils.clamp((.46 - light.fhSun.value.y) / .34, 0, 1);
    light.uFogSunTint.value.copy(light.fhHorizon.value).lerp(sun.color, (.42 + .42 * lowSunAmt) * (1 - wet * .7) * (1 - nVal * .85));
    atmospherePrimed = true;
    updateIBL(false);
  }

  return {
    update,
    updateIBL,
    resetWarnings() {
      dropRainWarnDay = -1;
      preRainThunderDay = -1;
      rainOnsetThunderDay = -1;
      afterRainDropTimer = 0;
    },
    getRainVisualAmt() {
      return rainVisualAmt;
    },
  };
}
