import * as THREE from 'three';

let neutralTrailTex = null;
function getNeutralTrailTexture() {
  if (neutralTrailTex) return neutralTrailTex;
  neutralTrailTex = new THREE.DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1, THREE.RGBAFormat);
  neutralTrailTex.minFilter = THREE.LinearFilter;
  neutralTrailTex.magFilter = THREE.LinearFilter;
  neutralTrailTex.generateMipmaps = false;
  neutralTrailTex.needsUpdate = true;
  return neutralTrailTex;
}

// Shared sun, wind, weather & atmospheric uniforms across all custom shaders.
export function createFieldLight() {
  return {
    fhTime: { value: 0 },
    fhRain: { value: 0 },
    fhCloud: { value: .18 },
    fhNight: { value: 0 },
    fhSun: { value: new THREE.Vector3() },
    fhSky: { value: new THREE.Color() },
    fhHorizon: { value: new THREE.Color() },
    fhSunColor: { value: new THREE.Color() },
    fhDetail: { value: 1 },
    fhIbl: { value: 1 },
    uFogBaseY: { value: .45 },
    uFogFalloff: { value: .085 },
    uFogSunTint: { value: new THREE.Color('#ffe5b4') },
    uTrailMap: { value: getNeutralTrailTexture() },
    uTrailBounds: { value: new THREE.Vector4(-68, -68, 1 / 136, 1 / 136) },
  };
}

// GPU ping-pong crop trampling & elastic spring-back trail map (512x512 world-space RGBA).
// R/G = bend direction XZ encoded [0..1] (0.5 = neutral), B = flatten strength [0..1].
export function createCropTrail(renderer, uniforms) {
  const RES = 512;
  const MAX_STAMPS = 8;
  const makeRT = () => new THREE.WebGLRenderTarget(RES, RES, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
  let rtRead = makeRT();
  let rtWrite = makeRT();

  const stampVecs = Array.from({ length: MAX_STAMPS }, () => new THREE.Vector4(0, 0, 0, 0));
  const dirVecs = Array.from({ length: MAX_STAMPS }, () => new THREE.Vector2(0, 0));
  const trailUniforms = {
    tPrev: { value: rtRead.texture },
    uTrailBounds: uniforms.uTrailBounds,
    uStamps: { value: stampVecs },
    uStampDirs: { value: dirVecs },
    uStampCount: { value: 0 },
    uDecayExp: { value: 1 },
    uDecayLin: { value: 0 },
  };
  const updateMat = new THREE.ShaderMaterial({
    uniforms: trailUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `
      uniform sampler2D tPrev;
      uniform vec4 uTrailBounds;
      uniform vec4 uStamps[8];
      uniform vec2 uStampDirs[8];
      uniform int uStampCount;
      uniform float uDecayExp, uDecayLin;
      varying vec2 vUv;
      void main() {
        vec4 prev = texture2D(tPrev, vUv);
        vec2 bendDir = prev.rg * 2.0 - 1.0;
        float flatten = max(0.0, prev.b * uDecayExp - uDecayLin);
        if (flatten < 0.004) {
          flatten = 0.0;
          bendDir = vec2(0.0);
        }
        vec2 wPos = uTrailBounds.xy + vUv / uTrailBounds.zw;
        for (int i = 0; i < 8; i++) {
          if (i >= uStampCount) break;
          vec4 st = uStamps[i];
          if (st.z <= 0.001 || st.w <= 0.001) continue;
          vec2 diff = wPos - st.xy;
          float d = length(diff);
          if (d < st.z) {
            float radialMask = smoothstep(st.z, st.z * 0.16, d);
            float nextFlat = radialMask * st.w;
            vec2 outDir = d > 0.005 ? (diff / d) : vec2(0.0, 1.0);
            vec2 moveDir = uStampDirs[i];
            float moveLen = length(moveDir);
            vec2 pushDir = moveLen > 0.01 ? normalize(mix(outDir, moveDir / moveLen, 0.56)) : outDir;
            float blend = clamp(nextFlat * 1.15, 0.0, 1.0);
            bendDir = flatten > 0.01 ? normalize(mix(bendDir, pushDir, blend) + vec2(1e-4)) : pushDir;
            flatten = max(flatten, nextFlat);
          }
        }
        vec2 encDir = flatten > 0.004 ? (clamp(bendDir, -1.0, 1.0) * 0.5 + 0.5) : vec2(0.5);
        gl_FragColor = vec4(encDir, clamp(flatten, 0.0, 1.0), 1.0);
      }
    `,
  });
  const clearMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: `void main(){ gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `void main(){ gl_FragColor = vec4(0.5, 0.5, 0.0, 1.0); }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), clearMat);
  quad.frustumCulled = false;
  const trailScene = new THREE.Scene();
  trailScene.add(quad);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let enabled = true;
  let initialized = false;

  function clearTargets() {
    const prevRT = renderer.getRenderTarget();
    quad.material = clearMat;
    renderer.setRenderTarget(rtRead); renderer.render(trailScene, ortho);
    renderer.setRenderTarget(rtWrite); renderer.render(trailScene, ortho);
    renderer.setRenderTarget(prevRT);
    uniforms.uTrailMap.value = enabled ? rtRead.texture : getNeutralTrailTexture();
    initialized = true;
  }

  return {
    setEnabled(next) {
      const flag = !!next;
      if (flag === enabled) return;
      enabled = flag;
      if (!enabled) uniforms.uTrailMap.value = getNeutralTrailTexture();
      else if (initialized) uniforms.uTrailMap.value = rtRead.texture;
    },
    reset() {
      if (renderer) clearTargets();
    },
    update(dt, stamps, count = 0) {
      if (!enabled || !renderer) return;
      if (!initialized) clearTargets();
      const stepDt = Math.min(Math.max(dt, 0), 0.1);
      const n = Math.min(MAX_STAMPS, count || 0);
      for (let i = 0; i < n; i++) {
        const s = stamps[i];
        stampVecs[i].set(s.x, s.z, s.r, s.strength);
        dirVecs[i].set(s.dx || 0, s.dz || 0);
      }
      trailUniforms.uStampCount.value = n;
      // Slow elastic spring-back (~16-20s full recovery for deep tractor ruts)
      trailUniforms.uDecayExp.value = Math.exp(-stepDt * 0.052);
      trailUniforms.uDecayLin.value = stepDt * 0.0085;
      trailUniforms.tPrev.value = rtRead.texture;

      const prevRT = renderer.getRenderTarget();
      quad.material = updateMat;
      renderer.setRenderTarget(rtWrite);
      renderer.render(trailScene, ortho);
      renderer.setRenderTarget(prevRT);

      const swap = rtRead; rtRead = rtWrite; rtWrite = swap;
      uniforms.uTrailMap.value = rtRead.texture;
    },
  };
}

const declarations = `uniform float fhTime, fhRain, fhCloud, fhDetail, fhNight, fhIbl, uFogBaseY, uFogFalloff;
uniform vec3 fhSun, fhSky, fhHorizon, fhSunColor, uFogSunTint;`;

let contactShadowTex = null;
export function createContactShadowTexture() {
  if (contactShadowTex) return contactShadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(.42, 'rgba(255,255,255,.65)');
  grad.addColorStop(.78, 'rgba(255,255,255,.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  contactShadowTex = new THREE.CanvasTexture(c);
  contactShadowTex.colorSpace = THREE.NoColorSpace;
  return contactShadowTex;
}

let softGlowTex = null;
export function createSoftGlowTexture() {
  if (softGlowTex) return softGlowTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(.28, 'rgba(255,252,238,.82)');
  grad.addColorStop(.62, 'rgba(255,244,210,.26)');
  grad.addColorStop(1, 'rgba(255,240,196,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  softGlowTex = new THREE.CanvasTexture(c);
  softGlowTex.colorSpace = THREE.SRGBColorSpace;
  return softGlowTex;
}

let softSmokeTex = null;
export function createSoftSmokeTexture() {
  if (softSmokeTex) return softSmokeTex;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const puffs = [[32, 32, 28, .52], [24, 28, 19, .36], [40, 35, 18, .34], [31, 40, 17, .28]];
  for (const [x, y, r, a] of puffs) {
    const grad = g.createRadialGradient(x, y, 1, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(.52, `rgba(248,250,246,${(a * .45).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(245,248,244,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  softSmokeTex = new THREE.CanvasTexture(c);
  softSmokeTex.colorSpace = THREE.SRGBColorSpace;
  return softSmokeTex;
}

/** 柔和体积光柱/光锥着色器：边缘菲涅尔消融 + 顶底羽化 + 流动丝缕光纹 */
export function createVolumetricBeamMaterial(color = '#8ff2db', opts = {}) {
  const {
    opacity = .36,
    speed = 1.4,
    fresnelPow = 1.45,
    bottomFade = .14,
    topFade = .38,
    streakScale = 8.0,
    streakStrength = .38,
    blending = THREE.AdditiveBlending,
  } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uFresnelPow: { value: fresnelPow },
      uBottomFade: { value: bottomFade },
      uTopFade: { value: topFade },
      uStreakScale: { value: streakScale },
      uStreakStrength: { value: streakStrength },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending,
    vertexShader: `varying vec2 vUv; varying vec3 vNormalV; varying vec3 vViewPos;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mvPos.xyz;
      vNormalV = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * mvPos;
    }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime, uOpacity, uSpeed, uFresnelPow, uBottomFade, uTopFade, uStreakScale, uStreakStrength;
    varying vec2 vUv; varying vec3 vNormalV; varying vec3 vViewPos;
    void main() {
      vec3 N = normalize(vNormalV);
      vec3 V = normalize(vViewPos);
      float fresnel = pow(clamp(abs(dot(N, V)), 0.0, 1.0), uFresnelPow);
      float vFade = smoothstep(0.0, max(0.01, uBottomFade), vUv.y) * smoothstep(1.0, min(0.99, 1.0 - uTopFade), vUv.y);
      float s1 = 0.5 + 0.5 * sin(vUv.x * 6.28318 * uStreakScale + vUv.y * 5.5 - uTime * uSpeed * 2.2);
      float s2 = 0.5 + 0.5 * sin(vUv.x * 6.28318 * (uStreakScale * 0.5) - vUv.y * 9.0 - uTime * uSpeed * 3.1 + 1.4);
      float streaks = mix(1.0 - uStreakStrength, 1.0 + uStreakStrength * 0.65, s1 * 0.62 + s2 * 0.38);
      float core = mix(0.75, 1.32, fresnel * vFade);
      float alpha = fresnel * vFade * streaks * uOpacity;
      if (alpha < 0.003) discard;
      gl_FragColor = vec4(uColor * core, clamp(alpha, 0.0, 1.0));
    }`,
  });
}

/** 柔和羽化贴地光环着色器：消除硬边 RingGeometry，带双环微韵与流光 */
export function createSoftRingMaterial(color = '#ffe58f', opts = {}) {
  const {
    opacity = .62,
    radius = .86,
    width = .075,
    innerRadius = 0,
    innerOpacity = 0,
    fillOpacity = .05,
    shimmer = .16,
    blending = THREE.NormalBlending,
  } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uRadius: { value: radius },
      uWidth: { value: width },
      uInnerRadius: { value: innerRadius },
      uInnerOpacity: { value: innerOpacity },
      uFillOpacity: { value: fillOpacity },
      uShimmer: { value: shimmer },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime, uOpacity, uRadius, uWidth, uInnerRadius, uInnerOpacity, uFillOpacity, uShimmer;
    varying vec2 vUv;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float angle = atan(vUv.y, vUv.x);
      float dOuter = (r - uRadius) / max(0.015, uWidth);
      float outerRing = exp(-dOuter * dOuter * 2.2);
      float halo = exp(-dOuter * dOuter * 0.45) * 0.28;
      float innerRing = 0.0;
      if (uInnerOpacity > 0.001) {
        float dIn = (r - uInnerRadius) / max(0.015, uWidth * 0.72);
        float dash = 0.72 + 0.28 * sin(angle * 6.0 - uTime * 1.4);
        innerRing = exp(-dIn * dIn * 2.6) * uInnerOpacity * dash;
      }
      float fill = smoothstep(uRadius + uWidth, 0.0, r) * uFillOpacity;
      float wave = 1.0 + uShimmer * sin(angle * 3.0 + uTime * 2.1);
      float edgeMask = 1.0 - smoothstep(0.92, 1.0, r);
      float intensity = (outerRing * wave + halo + innerRing + fill) * edgeMask;
      float alpha = intensity * uOpacity;
      if (alpha < 0.003) discard;
      vec3 col = mix(uColor, vec3(1.0, 0.99, 0.94), clamp(outerRing * 0.32, 0.0, 0.35));
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    }`,
  });
}

/** 庭院丁达尔柔边斜射光片着色器：消除矩形硬边，带尘埃微光与视角柔化 */
export function createSunShaftMaterial(color = '#ffefc2') {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying vec3 vNormalV; varying vec3 vViewPos;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mvPos.xyz;
      vNormalV = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * mvPos;
    }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime, uOpacity;
    varying vec2 vUv; varying vec3 vNormalV; varying vec3 vViewPos;
    void main() {
      float dx = (vUv.x - 0.5) * 2.0;
      float horiz = exp(-dx * dx * 3.4) * (1.0 - smoothstep(0.75, 1.0, abs(dx)));
      float vert = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
      float beam1 = 0.65 + 0.35 * sin(vUv.x * 16.0 + uTime * 0.35);
      float mote = 0.85 + 0.15 * sin(vUv.y * 22.0 - uTime * 0.8 + vUv.x * 9.0);
      float viewFade = smoothstep(0.04, 0.42, abs(dot(normalize(vNormalV), normalize(vViewPos))));
      float alpha = horiz * vert * beam1 * mote * viewFade * uOpacity;
      if (alpha < 0.002) discard;
      gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 1.0));
    }`,
  });
}

export function patchHeightFog(mat, uniforms, opts = {}) {
  if (!mat || mat.isMeshDepthMaterial || mat.isShaderMaterial || mat.fog === false || mat.userData?.fhFogPatched) return mat;
  mat.userData = { ...mat.userData, fhFogPatched: true };
  const rootAo = opts.rootAo ? 1 : 0;
  const localAo = opts.localAo ? 1 : 0;
  const aoHub = opts.aoHub ? 1 : 0;
  const aoMin = THREE.MathUtils.clamp(opts.aoMin ?? .62, .2, 1);
  const aoRange = Math.max(.05, opts.aoRange ?? .32);
  const aoBase = Number(opts.aoBase) || 0;
  const prevCompile = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${prevKey ? prevKey.call(mat) : 'std'}-fhfog-${rootAo}-${localAo}-${aoHub}-${aoMin.toFixed(2)}-${aoBase.toFixed(2)}-${aoRange.toFixed(2)}`;
  mat.onBeforeCompile = (s, renderer) => {
    if (prevCompile) prevCompile.call(mat, s, renderer);
    Object.assign(s.uniforms, uniforms);
    if (!s.vertexShader.includes('fhFogP')) {
      s.vertexShader = 'varying vec3 fhFogP;\nvarying float fhLocalY;\n' + s.vertexShader;
    }
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec4 fhWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  fhWp = instanceMatrix * fhWp;
#endif
fhWp = modelMatrix * fhWp;
fhFogP = fhWp.xyz;
fhLocalY = position.y;
#include <project_vertex>`);
    let header = '';
    if (!s.fragmentShader.includes('fhFogP')) header += 'varying vec3 fhFogP;\nvarying float fhLocalY;\n';
    if (!s.fragmentShader.includes('uFogBaseY')) header += 'uniform float fhRain, fhDetail, fhNight, uFogBaseY, uFogFalloff;\nuniform vec3 fhSun, uFogSunTint;\n';
    if (header) s.fragmentShader = header + s.fragmentShader;
    if (rootAo) {
      const baseExpr = aoHub ? '((fhFogP.x > -1.5 && fhFogP.x < 19.5 && fhFogP.z > -27.5 && fhFogP.z < -12.0) ? 0.24 : 0.0)' : aoBase.toFixed(3);
      const hExpr = localAo ? 'fhLocalY' : `(fhFogP.y - ${baseExpr})`;
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= mix(${aoMin.toFixed(2)}, 1.0, smoothstep(0.0, ${aoRange.toFixed(2)}, max(${hExpr}, 0.0)));`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
      float fhDist = length(fhFogP - cameraPosition);
      #ifdef FOG_EXP2
        float fhDen = fogDensity;
      #else
        float fhDen = 0.0054;
      #endif
      float fhHF = exp(-max(fhFogP.y - uFogBaseY, 0.0) * uFogFalloff);
      float fhFogAmt = (1.0 - exp(-max(fhDist - 16.0, 0.0) * fhDen * 0.68)) * fhHF;
      vec3 fhVDir = normalize(fhFogP - cameraPosition);
      float fhLowSun = (1.0 - smoothstep(0.12, 0.48, fhSun.y)) * (1.0 - fhNight * 0.85);
      float fhSunDot = max(dot(fhVDir, fhSun), 0.0);
      float fhScat = fhDetail > 0.5 ? (pow(fhSunDot, 3.0) * (0.24 + 0.34 * fhLowSun) + pow(fhSunDot, 12.0) * (0.18 + 0.46 * fhLowSun)) * (1.0 - fhRain * 0.78) * (1.0 - fhNight * 0.88) : 0.0;
      vec3 fhFCol = mix(fogColor, uFogSunTint, clamp(fhScat, 0.0, 0.82));
      float fhFinalFog = clamp(fhFogAmt * (1.0 + fhScat * 0.28 * fhLowSun), 0.0, 0.88);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fhFCol, fhFinalFog);
    #endif`);
  };
  return mat;
}

const noise = `float fhHash(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787)); q+=dot(q,q.yzx+19.19); return fract((q.x+q.y)*q.z); }
float fhNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(fhHash(i),fhHash(i+vec2(1,0)),f.x),mix(fhHash(i+vec2(0,1)),fhHash(i+1.),f.x),f.y); }
float fhFbm(vec2 p){ float v=0.; float a=.5; for(int i=0;i<4;i++){ v+=a*fhNoise(p); p=p*2.03+vec2(13.7,9.2); a*=.5; } return v; }`;

const worldPos = `varying vec3 fhP;`;
const readWorld = `#include <begin_vertex>\nfhP=(modelMatrix*vec4(position,1.)).xyz;`;

export function createSky(scene, uniforms) {
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec3 dir; void main(){dir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww;}`,
    fragmentShader: `${declarations} varying vec3 dir; ${noise}
    void main(){
      vec3 d = normalize(dir);
      float h = max(d.y, 0.);
      float sunCos = max(dot(d, fhSun), 0.);
      float overcast = clamp(max(fhCloud * .78, fhRain), 0., 1.);
      float lowSun = (1. - smoothstep(.10, .46, fhSun.y)) * (1. - fhNight * .85);
      vec3 zenith = fhSky * mix(vec3(.78, .94, 1.14), vec3(.66, .80, 1.22), lowSun * (1. - overcast * .7));
      vec3 c = mix(fhHorizon, zenith, pow(smoothstep(0., .40, h), .60));
      // Mie forward scattering aureole around the sun
      float mie = pow(sunCos, 4.) * (.22 + .26 * lowSun) + pow(sunCos, 24.) * (.38 + .28 * lowSun) + pow(sunCos, 180.) * (.72 + .35 * lowSun);
      float disc = smoothstep(.9991, .99975, sunCos) * 2.5 * (1. - smoothstep(.35, .88, overcast));
      c += fhSunColor * (mie * (1. - overcast * .72) + disc) * (1. - fhNight * .92);
      // Warm sunset/dawn horizon glow band
      float horizonBand = exp(-h * mix(9.5, 6.2, lowSun)) * (pow(sunCos, 1.45) * (.32 + .42 * lowSun) + .12 * lowSun);
      c += fhSunColor * horizonBand * (1. - overcast * .68) * (1. - fhNight * .85);

      // Summer night stars & cool moon halo
      vec3 moonDir = normalize(vec3(.56, .48, .66));
      float moonCos = max(dot(d, moonDir), 0.);
      float moonDisc = smoothstep(.9986, .99935, moonCos) * 1.9;
      float moonHalo = pow(moonCos, 16.) * .16 + pow(moonCos, 140.) * .45;
      float starVis = fhNight * (1. - overcast * .92) * smoothstep(.04, .22, h);
      float stars = 0.;
      if (starVis > .02) {
        vec2 suv = d.xz / (h + .32) * 58.;
        vec2 sc = floor(suv), sf = fract(suv) - .5;
        float sh = fhHash(sc);
        if (sh > .915) {
          float twinkle = .68 + .32 * sin(fhTime * (1.5 + sh * 4.) + sh * 41.);
          float sdist = length(sf - (vec2(fhHash(sc + 7.), fhHash(sc + 13.)) - .5) * .55);
          stars += smoothstep(.16, .01, sdist) * twinkle * (1.1 + (sh - .915) * 8.);
        }
      }

      float cloudMask = 0.;
      if (fhDetail > .5 && h > .008) {
        // Layer 1: High-altitude wispy cirrus catching rose-gold sunset light
        vec2 cuv = d.xz / (h + .26) * vec2(.62, 1.45) + vec2(fhTime * .0038, -1.7);
        float cWarp = fhNoise(cuv * 1.15);
        float cirrusN = fhFbm(cuv * vec2(1.0, 2.2) + vec2(cWarp * .65, -cWarp * .35));
        float cirrus = smoothstep(.52, .80, cirrusN) * smoothstep(.02, .20, h) * (1. - smoothstep(.78, .98, h)) * (.42 + fhCloud * .28) * (1. - fhRain * .55);
        vec3 cirrusDay = mix(vec3(1.04, 1.02, 1.00), fhSunColor * 1.28 + vec3(.32, .16, .08), .30 + .54 * lowSun);
        cirrusDay += fhSunColor * pow(sunCos, 3.) * .34 * lowSun * (1. - overcast * .55);
        vec3 cirrusCol = mix(cirrusDay, vec3(.20, .28, .42), fhNight);
        c = mix(c, cirrusCol, cirrus * (1. - fhNight * .42));

        // Layer 2: Low-altitude volumetric cumulus with 2-tap sun-marching self-shadowing
        vec2 uv = d.xz / (h + .14) * vec2(1.08, 1.56) + vec2(fhTime * (.0062 + fhCloud * .0035), 2.1);
        float base = fhNoise(uv * .76);
        vec2 warp = vec2(base, fhNoise(uv + 4.3)) * .52;
        vec2 wuv = uv + warp;
        float bank = fhFbm(wuv);
        float puff = fhFbm(wuv * 2.18 + vec2(fhTime * .0038, -fhTime * .0028));
        float density = bank * .64 + puff * .36;
        float cLow = mix(.48, .27, fhCloud);
        float cHigh = mix(.74, .55, fhCloud);
        float veil = smoothstep(cLow, cHigh, density) * smoothstep(.008, .12, h);

        vec2 sunDir2D = normalize(fhSun.xz + vec2(1e-4)) * vec2(1.08, 1.56);
        float marchScale = mix(.16, .28, lowSun);
        float dSun1 = fhFbm(wuv + sunDir2D * (marchScale * .55));
        float dSun2 = fhFbm(wuv + sunDir2D * (marchScale * 1.35));
        float sunOcc = clamp((dSun1 * .55 + dSun2 * .45 - density * .82) * 2.4 + .38, 0., 1.);
        float lit = exp(-sunOcc * mix(1.45, 2.35, lowSun));

        float edgeFactor = smoothstep(cLow, cLow + .14, density) * (1. - smoothstep(cLow + .12, cHigh + .06, density) * .68);
        float silverLining = (pow(sunCos, 5.) * (.55 + .85 * lowSun) + pow(sunCos, 22.) * (.65 + .95 * lowSun)) * edgeFactor * (1. - fhRain * .72) * (1. - fhNight * .92);
        float moonRim = pow(moonCos, 6.) * edgeFactor * fhNight * (1. - fhRain * .70);

        vec3 noonShadow = mix(fhHorizon * .78, fhSky * .64, .45);
        vec3 sunsetShadow = mix(fhSky * vec3(.42, .44, .66), vec3(.22, .20, .34), .55);
        vec3 cloudDark = mix(noonShadow, sunsetShadow, lowSun);
        cloudDark = mix(cloudDark, vec3(.38, .44, .50), fhCloud * .52);
        cloudDark = mix(cloudDark, vec3(.08, .12, .20), fhNight);

        vec3 noonLit = mix(vec3(1.06, 1.05, 1.02), fhSunColor * 1.08 + vec3(.24), .24);
        vec3 sunsetLit = fhSunColor * vec3(1.42, 1.06, .78) + vec3(.26, .12, .04);
        vec3 dayLit = mix(noonLit, sunsetLit, lowSun);
        dayLit = mix(dayLit, vec3(.78, .83, .87), fhCloud * .44);
        vec3 cloudLit = mix(dayLit, vec3(.22, .30, .44), fhNight);

        vec3 cloudCol = mix(cloudDark, cloudLit, clamp(lit * (.92 - fhCloud * .24), 0., 1.));
        cloudCol += (fhSunColor * vec3(1.45, 1.12, .80) + vec3(.22, .12, .05)) * silverLining * .88;
        cloudCol += vec3(.52, .68, .92) * moonRim * .42;
        c = mix(c, cloudCol, veil * (.76 + fhCloud * .18 - fhRain * .10 - fhNight * .22));
        cloudMask = clamp(max(veil, cirrus * .65), 0., 1.);
      }
      c += vec3(.86, .93, 1.04) * stars * starVis * (1. - cloudMask * .88);
      c += vec3(.78, .88, 1.04) * (moonDisc + moonHalo) * fhNight * (1. - overcast * .85) * (1. - cloudMask * .75);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 20), material);
  sky.name = 'Valley sky';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);
}

export function dressEarth(mat, uniforms, rows = false, splatMap = null) {
  const hasSplat = Boolean(splatMap);
  mat.customProgramCacheKey = () => `fh-earth-v3-${rows}-${hasSplat}`;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    if (hasSplat) s.uniforms.uSplatMap = { value: splatMap };
    s.vertexShader = worldPos + '\n' + s.vertexShader.replace('#include <begin_vertex>', readWorld);
    const splatDecl = hasSplat ? 'uniform sampler2D uSplatMap;\n' : '';
    const splatColor = hasSplat ? `
      vec2 spUv = vec2((p.x + 120.0) / 240.0, (110.0 - p.y) / 220.0);
      vec4 sp = texture2D(uSplatMap, clamp(spUv, 0.0, 1.0));
      float edgeWarp = (fhNoise(p * .62 + 3.7) - .5) * .28 + (fhNoise(p * 1.9 - 1.4) - .5) * .12;
      float dirtMask = smoothstep(.18, .72, sp.r + edgeWarp * .55);
      float rutMask = smoothstep(.15, .75, sp.g) * dirtMask;
      float stoneMask = smoothstep(.24, .68, sp.b + edgeWarp * .22);
      float skirtMask = smoothstep(.08, .78, sp.a);
      // 1) 自然草地宏微色差 + 树脚/石脚/水岸接地暗土
      vec3 earthSkirt = vec3(.22, .22, .12);
      diffuseColor.rgb = mix(diffuseColor.rgb, earthSkirt, skirtMask * .36);
      // 2) 二级夯土农机道：温润江南黄土、微砾石与压实双车辙（线性色空间）
      float laneGrain = fhNoise(p * 2.2) - .5;
      float laneFine = fhDetail > .5 ? (fhNoise(p * 22.0) - .5) * .18 : 0.;
      vec3 dirtCol = vec3(.52, .38, .19) * (1. + laneGrain * .18 + laneFine);
      vec3 rutCol = dirtCol * (.76 - fhRain * .16);
      vec3 roadCol = mix(dirtCol, rutCol, rutMask * .88);
      diffuseColor.rgb = mix(diffuseColor.rgb, roadCol, dirtMask);
      // 3) 一级宋风青石板礼仪院道：错缝暖青石 + 灰缝微苔（与大院台基同源线性色）
      if (stoneMask > .005) {
        vec2 sGrid = p / vec2(1.18, .74);
        sGrid.x += mod(floor(sGrid.y), 2.) * .5;
        vec2 sCell = floor(sGrid);
        vec2 sf = fract(sGrid);
        float sEdge = min(min(sf.x, 1. - sf.x) * 1.18, min(sf.y, 1. - sf.y) * .74);
        float sMortar = 1. - smoothstep(.018, .052, sEdge);
        float sTint = (fhHash(sCell) - .5) * .14;
        float sMoss = smoothstep(.54, .84, fhNoise(p * .42 + 4.1)) * sMortar;
        vec3 flagstone = vec3(.39, .37, .29) * (1. + sTint + laneFine * .5);
        flagstone = mix(flagstone, vec3(.16, .16, .12), sMortar * .58);
        flagstone = mix(flagstone, vec3(.14, .22, .09), sMoss * .60);
        diffuseColor.rgb = mix(diffuseColor.rgb, flagstone, stoneMask);
      }` : '';
    const splatRough = hasSplat ? `
      vec2 rSpUv = vec2((fhP.x + 120.0) / 240.0, (110.0 - fhP.z) / 220.0);
      vec4 rSp = texture2D(uSplatMap, clamp(rSpUv, 0.0, 1.0));
      roughnessFactor -= rSp.g * fhRain * .38;
      roughnessFactor = mix(roughnessFactor, .88, smoothstep(.24, .68, rSp.b) * (1. - fhRain * .5));` : '';
    s.fragmentShader = worldPos + declarations + noise + '\n' + splatDecl + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = fhP.xz;
      float mottling = fhNoise(p * .42) - .5;
      float macro = fhNoise(p * .085) - .5;
      float micro = 0.;
      float puddle = 0.;
      if (fhDetail > .5) {
        float closeUp = 1. - smoothstep(.025, .16, max(fwidth(p.x), fwidth(p.y)));
        micro = (fhNoise(p * 17.) - .5) * .18 * closeUp;
        puddle = smoothstep(.56, .74, fhNoise(p * .24 + 5.1)) * fhRain;
      }
      ${rows ? 'mottling += cos(p.y * 10.65 + fhNoise(p * .6) * .45) * .38;' : ''}
      ${splatColor}
      diffuseColor.rgb *= vec3(1.0, .99, .95) * (1. + mottling * .20 + macro * .15 + micro) * (1. - fhRain * .22 - puddle * .14);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float rainPuddle = fhDetail > .5 ? smoothstep(.56, .74, fhNoise(fhP.xz * .24 + 5.1)) * fhRain : 0.;
      roughnessFactor = mix(roughnessFactor, .52, fhRain);
      roughnessFactor = mix(roughnessFactor, .14, rainPuddle);
      ${splatRough}`);
  };
  mat.envMapIntensity = .34;
  return patchHeightFog(mat, uniforms, { rootAo: false });
}

export function createWater(uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    name: 'Irrigation · reflected sky',
    color: '#386f64',
    roughness: .24,
    metalness: .08,
    envMapIntensity: .42,
    side: THREE.DoubleSide,
  });
  mat.customProgramCacheKey = () => 'fh-irrigation-v3';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = worldPos + '\n' + s.vertexShader.replace('#include <begin_vertex>', readWorld);
    s.fragmentShader = worldPos + declarations + noise + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float silt = fhNoise(fhP.xz * .47 + 7.);
      float depthTint = fhNoise(fhP.xz * .18 - 3.2);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.14, .26, .18), silt * silt * .55);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .44, .42), depthTint * .34);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 p = fhP.xz;
      float jitter = fhNoise(p * .62 + vec2(fhTime * .05, -fhTime * .04)) * 1.65;
      vec2 slope = vec2(0.);
      slope += vec2(1.0, .42) * cos(dot(p, vec2(1.75, .74)) + jitter - fhTime * 1.18) * .022;
      slope += vec2(-.58, .81) * cos(dot(p, vec2(-1.42, 1.98)) - jitter * .8 + fhTime * .92) * .020;
      if (fhDetail > .5) {
        float closeFade = 1. - smoothstep(.08, .48, length(fwidth(p)));
        float fineJitter = fhNoise(p * 1.9 - vec2(fhTime * .12, 0.)) * 2.1;
        slope += vec2(.35, -.94) * cos(dot(p, vec2(1.85, -4.9)) + fineJitter - fhTime * 1.64) * .018 * closeFade;
        slope += vec2(-.89, -.45) * cos(dot(p, vec2(-4.4, -2.2)) + fineJitter + fhTime * 1.41) * .016 * closeFade;
        if (fhRain > .01) {
          vec2 cell = floor(p * 1.25);
          vec2 delta = fract(p * 1.25) - (.25 + .5 * vec2(fhHash(cell), fhHash(cell + 9.)));
          float age = fract(fhTime * .88 + fhHash(cell + 3.));
          float r = length(delta);
          float wave = (r - age * .6) * 26.;
          slope += delta / max(r, .001) * wave * exp(-wave * wave) * (1. - age) * fhRain * .48;
        }
      }
      vec3 wn = normalize(vec3(-slope.x, 1., -slope.y));
      normal = normalize(mat3(viewMatrix) * wn);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      vec3 eye = normalize(cameraPosition - fhP);
      vec3 reflected = reflect(-eye, wn);
      float fresnel = .12 + .78 * pow(1. - max(0., dot(eye, wn)), 3.4);
      vec3 sky = mix(fhHorizon, fhSky, smoothstep(0., .65, max(0., reflected.y)));
      float sunDot = max(0., dot(reflected, normalize(fhSun)));
      float sunVis = (1. - fhRain * .85) * (1. - fhNight * .88);
      float sunSheen = pow(sunDot, 22.) * .42;
      float sunGlint = pow(sunDot, 112.) * 1.85;
      float moonGlint = pow(max(0., dot(reflected, normalize(vec3(.56, .48, .66)))), 72.) * fhNight * (1. - fhRain * .8);
      float iblMix = mix(1., .38, fhIbl);
      reflectedLight.directSpecular *= .68;
      reflectedLight.indirectSpecular += sky * fresnel * .78 * iblMix + fhSunColor * (sunSheen + sunGlint) * sunVis * mix(1., .76, fhIbl) + vec3(.65, .78, .98) * moonGlint * .95 * iblMix;`);
  };
  return patchHeightFog(mat, uniforms, { rootAo: false });
}

// Neo-Chinese bluestone courtyard paving with running-bond mortar grooves & rain sheen.
export function createStonePaving(uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    name: 'Bluestone courtyard paving',
    color: '#aba490',
    roughness: .92,
    metalness: 0,
    envMapIntensity: .22,
  });
  mat.customProgramCacheKey = () => 'fh-stone-paving-v2';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = worldPos + '\n' + s.vertexShader.replace('#include <begin_vertex>', readWorld);
    s.fragmentShader = worldPos + declarations + noise + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 grid = fhP.xz / vec2(1.24, .76);
      float row = floor(grid.y);
      grid.x += mod(row, 2.) * .5;
      vec2 cell = floor(grid);
      vec2 f = fract(grid);
      float edgeDist = min(min(f.x, 1. - f.x) * 1.24, min(f.y, 1. - f.y) * .76);
      float mortar = 1. - smoothstep(.018, .048, edgeDist);
      float tileTint = (fhHash(cell) - .5) * .13;
      float grain = fhDetail > .5 ? (fhNoise(fhP.xz * 7.5) - .5) * .10 : 0.;
      float moss = smoothstep(.58, .86, fhNoise(fhP.xz * .38 + 3.1)) * mortar;
      diffuseColor.rgb *= (1. + tileTint + grain);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.31, .31, .26), mortar * .54);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.26, .37, .21), moss * .58);
      diffuseColor.rgb *= (1. - fhRain * .22);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 pGrid = fhP.xz / vec2(1.24, .76);
      pGrid.x += mod(floor(pGrid.y), 2.) * .5;
      vec2 pf = fract(pGrid);
      float pEdge = min(min(pf.x, 1. - pf.x) * 1.24, min(pf.y, 1. - pf.y) * .76);
      float pMortar = 1. - smoothstep(.018, .048, pEdge);
      float puddle = fhDetail > .5 ? smoothstep(.54, .75, fhNoise(fhP.xz * .32 + 2.4)) * fhRain : 0.;
      roughnessFactor = mix(roughnessFactor, .97, pMortar * .72);
      roughnessFactor = mix(roughnessFactor, .20, puddle);`);
  };
  return patchHeightFog(mat, uniforms, { rootAo: false });
}

export function dressCrop(mat, uniforms, depth = false) {
  mat.customProgramCacheKey = () => depth ? 'fh-crop-depth-v9' : 'fh-crop-lit-v9';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = declarations + `uniform sampler2D uTrailMap; uniform vec4 uTrailBounds;
varying vec3 fhCanopy;
varying float fhTrample;
${depth ? '' : 'varying float fhRel;\n'}float fhHill(vec2 p) {
  float ex = smoothstep(-56.2, -48.2, p.x) * (1.0 - smoothstep(-18.2, -8.2, p.x));
  float ez = smoothstep(-41.6, -33.6, p.y) * (1.0 - smoothstep(-1.2, 8.8, p.y));
  float edge = ex * ez;
  float w = 0.28 * sin((p.x + 30.0) * 0.072 + 0.3) * cos((p.y + 16.0) * 0.062) + 0.22 * cos((p.x + 42.0) * 0.052 - (p.y + 18.0) * 0.048) + 0.28;
  return max(0.0, w) * edge;
}
` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      vec3 worldV = (instanceMatrix * vec4(transformed, 1.0)).xyz;
      float groundY = .025 + fhHill(root.xz);
      float plantH = max(0., worldV.y - groundY);
      vec2 trailUv = (root.xz - uTrailBounds.xy) * uTrailBounds.zw;
      float inTrail = step(0.0, trailUv.x) * step(trailUv.x, 1.0) * step(0.0, trailUv.y) * step(trailUv.y, 1.0);
      vec3 trailSample = texture2D(uTrailMap, clamp(trailUv, 0.0, 1.0)).rgb;
      float trample = trailSample.b * inTrail;
      vec2 rawDir = trailSample.rg * 2.0 - 1.0;
      float dirLen = length(rawDir);
      vec2 trampleDir = dirLen > 0.01 ? (rawDir / dirLen) : vec2(1.0, 0.0);
      float phase = dot(root.xz, vec2(.43, .20)) - fhTime * 2.08;
      float ripple = sin(dot(root.xz, vec2(.82, -.34)) - fhTime * 2.95);
      float gust = (sin(phase) + .46 * sin(phase * .55 + root.z * .10 - fhTime * .62) + .22 * ripple) * (1.0 - trample * 0.86);
      float bendH = pow(clamp(plantH / 1.02, 0., 1.45), 1.72);
      vec3 shift = vec3(.23, -.022 * abs(gust), .11) * gust * (1. + fhRain * .65) * bendH;
      if (trample > 0.005) {
        // Rotate entire plant (stalk + leaves + ear) around its ground root so ears lie flat cleanly
        float theta = trample * 1.38 * smoothstep(0.0, 0.82, plantH);
        float cT = cos(theta), sT = sin(theta);
        vec2 relXZ = worldV.xz - root.xz;
        float along = dot(relXZ, trampleDir);
        vec2 perp = relXZ - trampleDir * along;
        float newAlong = along * cT + plantH * sT;
        float newUp = max(0.035, -along * sT + plantH * cT);
        vec3 bentWorld = vec3(root.x + perp.x + trampleDir.x * newAlong, groundY + newUp, root.z + perp.y + trampleDir.y * newAlong);
        shift += (bentWorld - worldV);
      }
      transformed.x += dot(shift, instanceMatrix[0].xyz) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), .0001);
      transformed.y += dot(shift, instanceMatrix[1].xyz) / max(dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), .0001);
      transformed.z += dot(shift, instanceMatrix[2].xyz) / max(dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz), .0001);
      fhCanopy = vec3(clamp(plantH, 0., 1.45), gust, .5 + .5 * sin(root.x * .31 + sin(root.z * .38)));
      fhTrample = trample;
      ${depth ? '' : 'fhRel = clamp(plantH / max(length(instanceMatrix[1].xyz), .05), 0., 1.2);'}
    `);
    if (!depth) {
      s.fragmentShader = declarations + 'varying vec3 fhCanopy;\nvarying float fhTrample;\nvarying float fhRel;\n' + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
        float tip = smoothstep(.04, 1.14, fhCanopy.x);
        float tipRel = smoothstep(.04, .92, fhRel);
        float rootAo = mix(.42, 1.0, pow(smoothstep(0.0, .52, fhRel), 1.12));
        float waveGlow = smoothstep(-.25, .95, fhCanopy.y) * tipRel;
        float huskGrain = 1.0 + sin(fhRel * 44.0 + fhCanopy.z * 19.0) * 0.055 * smoothstep(.45, .95, fhRel);
        float rutShade = 1.0 - fhTrample * mix(0.32, 0.16, tipRel);
        diffuseColor.rgb *= mix(vec3(.60, .52, .34), vec3(1.12, 1.00, .74), tipRel) * (.94 + .10 * fhCanopy.z + .13 * waveGlow) * huskGrain * rootAo * rutShade;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float lowSun = (1.0 - smoothstep(.10, .48, fhSun.y)) * (1.0 - fhNight * .92);
        float viewSun = max(0., dot(normalize(mat3(viewMatrix) * fhSun), -normalize(vViewPosition)));
        float through = pow(viewSun, 4.0);
        float earThrough = pow(viewSun, 6.0);
        float earMask = smoothstep(.58, 1.16, fhCanopy.x);
        float sss = (.02 + (.18 + .16 * lowSun) * through) * tip + (.08 + .16 * lowSun) * earThrough * earMask;
        vec3 sssTint = min(mix(fhSunColor, fhSunColor * vec3(1.18, .86, .46), .42 + lowSun * .42), vec3(1.12));
        reflectedLight.indirectDiffuse += diffuseColor.rgb * sssTint * sss * (1. - fhNight * .95) * (1. - fhRain * .55) * (1. - fhTrample * .42);`);
    }
  };
  if (depth) return mat;
  mat.envMapIntensity = .24;
  return patchHeightFog(mat, uniforms, { rootAo: false });
}

// 远景观赏麦海着色器：与 dressCrop 同步风浪相位、根部 AO 与日暮次表面透射，
// 但按局部株高计算弯曲与着色，无需采样压麦贴图，可在任意地形高程（含西岭缓坡）无缝延展。
export function dressVistaCrop(mat, uniforms, isEar = false) {
  mat.customProgramCacheKey = () => isEar ? 'fh-vista-ear-v2' : 'fh-vista-culm-v2';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = declarations + 'varying vec3 fhCanopy;\nvarying float fhRel;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float scaleY = length(instanceMatrix[1].xyz);
      float plantH = ${isEar ? '0.86 * scaleY + max(0., position.y * scaleY)' : 'max(0., position.y * scaleY)'};
      float phase = dot(root.xz, vec2(.43, .20)) - fhTime * 2.08;
      float ripple = sin(dot(root.xz, vec2(.82, -.34)) - fhTime * 2.95);
      float gust = sin(phase) + .46 * sin(phase * .55 + root.z * .10 - fhTime * .62) + .22 * ripple;
      float bendH = pow(clamp(plantH / 1.02, 0., 1.45), 1.72);
      vec3 shift = vec3(.23, -.022 * abs(gust), .11) * gust * (1. + fhRain * .65) * bendH;
      transformed.x += dot(shift, instanceMatrix[0].xyz) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), .0001);
      transformed.y += dot(shift, instanceMatrix[1].xyz) / max(dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), .0001);
      transformed.z += dot(shift, instanceMatrix[2].xyz) / max(dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz), .0001);
      fhCanopy = vec3(clamp(plantH, 0., 1.45), gust, .5 + .5 * sin(root.x * .31 + sin(root.z * .38)));
      fhRel = ${isEar ? '1.0' : 'clamp(position.y, 0., 1.2)'};
    `);
    s.fragmentShader = declarations + 'varying vec3 fhCanopy;\nvarying float fhRel;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float tip = smoothstep(.04, 1.14, fhCanopy.x);
      float tipRel = smoothstep(.04, .92, fhRel);
      float rootAo = mix(.42, 1.0, pow(smoothstep(0.0, .52, fhRel), 1.12));
      float waveGlow = smoothstep(-.25, .95, fhCanopy.y) * tipRel;
      float huskGrain = 1.0 + sin(fhRel * 44.0 + fhCanopy.z * 19.0) * 0.055 * smoothstep(.45, .95, fhRel);
      diffuseColor.rgb *= mix(vec3(.60, .52, .34), vec3(1.12, 1.00, .74), tipRel) * (.94 + .10 * fhCanopy.z + .13 * waveGlow) * huskGrain * rootAo;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float lowSun = (1.0 - smoothstep(.10, .48, fhSun.y)) * (1.0 - fhNight * .92);
      float viewSun = max(0., dot(normalize(mat3(viewMatrix) * fhSun), -normalize(vViewPosition)));
      float through = pow(viewSun, 4.0);
      float earThrough = pow(viewSun, 6.0);
      float earMask = smoothstep(.58, 1.16, fhCanopy.x);
      float sss = (.02 + (.18 + .16 * lowSun) * through) * tip + (.08 + .16 * lowSun) * earThrough * earMask;
      vec3 sssTint = min(mix(fhSunColor, fhSunColor * vec3(1.18, .86, .46), .42 + lowSun * .42), vec3(1.12));
      reflectedLight.indirectDiffuse += diffuseColor.rgb * sssTint * sss * (1. - fhNight * .95) * (1. - fhRain * .55);`);
  };
  mat.envMapIntensity = .24;
  return patchHeightFog(mat, uniforms, { rootAo: false });
}

export function createLane(uniforms) {
  const mat = new THREE.MeshStandardMaterial({
    color: '#d4b274',
    roughness: .93,
    envMapIntensity: .38,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.customProgramCacheKey = () => 'fh-cart-lane-v3';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'varying vec2 laneCoord;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlaneCoord=uv;');
    s.fragmentShader = declarations + noise + '\nvarying vec2 laneCoord;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 p = laneCoord;
      float laneNoise = fhNoise(p * vec2(2.6, .72));
      float edgeNoise = (fhNoise(p * vec2(1.8, .48) + 4.2) - .5) * .42;
      float rutD = abs(abs(p.x + .045 * sin(p.y * .83)) - .84);
      float rut = 1. - smoothstep(.095, .32, rutD);
      float shoulder = smoothstep(1.16, 1.78, abs(p.x) + edgeNoise);
      float edgeFade = 1. - smoothstep(1.26, 1.84, abs(p.x) + edgeNoise * .9);
      float median = (1. - smoothstep(.08, .54, abs(p.x))) * smoothstep(.34, .78, laneNoise);
      vec3 warmSoil = diffuseColor.rgb * vec3(1.03, .98, .88);
      vec3 turfBlend = vec3(.43, .46, .23);
      diffuseColor.rgb = mix(warmSoil, turfBlend, max(median * .68, shoulder * .72));
      diffuseColor.rgb *= 1. + (laneNoise - .5) * .18 - rut * (.16 + .18 * fhRain);
      if (fhDetail > .5) {
        float closeUp = 1. - smoothstep(.03, .12, length(fwidth(p)));
        diffuseColor.rgb *= 1. + (fhNoise(p * 27.) - .5) * .20 * closeUp;
      }
      diffuseColor.a *= clamp(edgeFade, 0., 1.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor-=rut*fhRain*.46;');
  };
  return patchHeightFog(mat, uniforms, { rootAo: false });
}

export function dressPlant(mat, uniforms, isGrass) {
  mat.customProgramCacheKey = () => `fh-plant-v3-${isGrass}`;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = declarations + (isGrass ? 'uniform sampler2D uTrailMap; uniform vec4 uTrailBounds;\n' : '') + 'varying vec2 plantLight;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 root = instanceMatrix[3].xyz;
      float h = clamp(position.y / ${isGrass ? '.30' : '6.1'}, 0., 1.);
      float phase = dot(root.xz, vec2(.39, .16));
      plantLight = vec2(h, .5 + .5 * sin(phase));
      ${isGrass ? `vec2 gUv = (root.xz - uTrailBounds.xy) * uTrailBounds.zw;
      float gIn = step(0.0, gUv.x) * step(gUv.x, 1.0) * step(0.0, gUv.y) * step(gUv.y, 1.0);
      vec3 gTr = texture2D(uTrailMap, clamp(gUv, 0.0, 1.0)).rgb;
      float gFlat = gTr.b * gIn;
      vec2 gDir = gTr.rg * 2.0 - 1.0;
      vec3 gShift = vec3(sin(phase - fhTime * 1.75) * .048 * (1. + fhRain * .65) * (1. - gFlat * .8) + gDir.x * gFlat * .24, -gFlat * .16, gDir.y * gFlat * .24) * h * h;
      transformed.x += dot(gShift, instanceMatrix[0].xyz) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), .0001);
      transformed.z += dot(gShift, instanceMatrix[2].xyz) / max(dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz), .0001);
      transformed.y += gShift.y / max(length(instanceMatrix[1].xyz), .0001);` : ''}`);
    s.fragmentShader = declarations + 'varying vec2 plantLight;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(vec3(.76, .78, .75), vec3(1.13, 1.07, .94), plantLight.x) * (.93 + .12 * plantLight.y);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float rim = pow(max(0., dot(normalize(mat3(viewMatrix) * fhSun), -normalize(vViewPosition))), 2.);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * fhSunColor * (.12 + .52 * rim) * plantLight.x * (1. - fhNight * .88);`);
  };
  mat.envMapIntensity = .44;
  return patchHeightFog(mat, uniforms, { rootAo: true, localAo: true, aoMin: .62, aoRange: isGrass ? .22 : .42 });
}

// 3-layer misty Chinese ink-wash mountain horizon rings.
export function createMountainRing(radius, base, tint, phase, uniforms) {
  const points = [], indices = [];
  for (let i = 0; i <= 220; i++) {
    const a = i * Math.PI / 110, x = radius * Math.cos(a), z = radius * Math.sin(a);
    // 西/西北/正北半圈压低为平缓远丘线，同时释放西向夕阳与北向麦海开阔天际；东/南半圈保留层峦叠翠
    const dWest = Math.atan2(Math.sin(a - 3.85), Math.cos(a - 3.85));
    const westOpen = 1 - THREE.MathUtils.smoothstep(Math.abs(dWest), .75, 1.65);
    const rawH = base + 7.5 * Math.sin(3 * a + phase) + 4.5 * Math.sin(7 * a - phase) + 2.4 * Math.cos(13 * a + phase) + 1.1 * Math.sin(23 * a);
    const h = rawH * (1 - westOpen * .55);
    points.push(x, -14, z, x, h, z);
    if (i < 220) { const j = i * 2; indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const baseColor = new THREE.Color(tint);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uBase: { value: baseColor }, uMaxH: { value: base + 14 } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `${declarations} uniform vec3 uBase; uniform float uMaxH; varying vec3 vW;
    void main(){
      float hFactor = smoothstep(-2., uMaxH, vW.y);
      float lowSun = (1. - smoothstep(.12, .48, fhSun.y)) * (1. - fhNight * .85);
      vec3 col = mix(fhHorizon * .96, uBase * (.65 + .35 * fhSky), hFactor);
      float sunWrap = pow(max(0., dot(normalize(vW), fhSun)), 3.);
      col += fhSunColor * sunWrap * (.22 + .22 * lowSun) * hFactor * (1. - fhRain) * (1. - fhNight);
      float dist = length(vW - cameraPosition);
      float den = .0034 + .0034 * fhRain + .0014 * fhNight;
      float hFog = (1. - exp(-max(dist - 12., 0.) * den)) * exp(-max(vW.y - uFogBaseY, 0.) * uFogFalloff);
      vec3 vDir = normalize(vW - cameraPosition);
      float sunDot = max(dot(vDir, fhSun), 0.);
      float scat = fhDetail > .5 ? (pow(sunDot, 3.) * (.28 + .38 * lowSun) + pow(sunDot, 12.) * (.20 + .44 * lowSun)) * (1. - fhRain * .75) * (1. - fhNight * .85) : 0.;
      vec3 fCol = mix(fhHorizon, uFogSunTint, clamp(scat * .85, 0., .88));
      col = mix(col, fCol, clamp(max(hFog * (1. + scat * .22 * lowSun), .12 + fhRain * .34 + fhNight * .14), 0., .88));
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Misty Mountain Layer';
  return mesh;
}
