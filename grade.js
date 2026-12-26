import * as THREE from 'three';

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function smoothstepJs(e0, e1, x) {
  const t = clamp01((x - e0) / Math.max(1e-5, e1 - e0));
  return t * t * (3 - 2 * t);
}

const FULLSCREEN_VERT = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;

export function createGrade(renderer) {
  const size = new THREE.Vector2();
  const sunWorldPos = new THREE.Vector3();
  const camFwd = new THREE.Vector3();

  const target = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: 0,
    depthBuffer: true,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  const makeQuarterTarget = () => new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: 0,
    depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  const bloomTargetA = makeQuarterTarget();
  const bloomTargetB = makeQuarterTarget();
  const shaftTarget = makeQuarterTarget();

  const uniforms = {
    tScene: { value: target.texture },
    tBloom: { value: bloomTargetA.texture },
    tShaft: { value: shaftTarget.texture },
    uTexel: { value: new THREE.Vector2(.5, .5) },
    uTime: { value: 0 },
    uWarmth: { value: .5 },
    uNight: { value: 0 },
    uRain: { value: 0 },
    uBloom: { value: .55 },
    uLowSun: { value: 0 },
    uSunShaft: { value: 0 },
    uTilt: { value: 0 },
    uVignette: { value: .28 },
    uSharpness: { value: .12 },
  };

  // Pass 1: 1/4-res bright highlight extraction with 5-tap firefly suppression & golden sunset tint
  const brightUniforms = {
    tScene: { value: target.texture },
    uTexel: uniforms.uTexel,
    uWarmth: uniforms.uWarmth,
    uNight: uniforms.uNight,
    uRain: uniforms.uRain,
    uLowSun: uniforms.uLowSun,
  };
  const brightMat = new THREE.ShaderMaterial({
    uniforms: brightUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene;uniform vec2 uTexel;uniform float uWarmth,uNight,uRain,uLowSun;
      varying vec2 vUv;
      float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      vec3 extractSample(vec2 uv,float lo,float hi){
        vec3 c=max(texture2D(tScene,uv).rgb,vec3(0.));
        float l=luma(c);
        float w=smoothstep(lo,hi,l);
        // Clamp extreme sub-pixel spikes to keep wide bloom silky
        vec3 soft=c/(1.+max(l-3.2,0.)*.35);
        return soft*w;
      }
      void main(){
        vec2 o=uTexel*1.5;
        float warmLow=uWarmth*(.45+.55*uLowSun)*(1.-uNight*.9)*(1.-uRain*.75);
        float lo=mix(1.04,.90,warmLow);
        float hi=mix(2.24,1.98,warmLow);
        vec3 acc=extractSample(vUv,lo,hi)*.32;
        acc+=extractSample(vUv+vec2( o.x, o.y),lo,hi)*.17;
        acc+=extractSample(vUv+vec2(-o.x, o.y),lo,hi)*.17;
        acc+=extractSample(vUv+vec2( o.x,-o.y),lo,hi)*.17;
        acc+=extractSample(vUv+vec2(-o.x,-o.y),lo,hi)*.17;
        vec3 goldenTint=mix(vec3(1.,.99,.97),vec3(1.18,.94,.68),warmLow);
        goldenTint=mix(goldenTint,vec3(.90,.96,1.08),uNight*.45);
        gl_FragColor=vec4(acc*goldenTint,1.);
      }`,
  });

  // Pass 2 & 3: Separable wide 9-tap Gaussian blur at 1/4-res (~28px full-res smooth halo)
  const blurUniforms = {
    tInput: { value: bloomTargetA.texture },
    uDir: { value: new THREE.Vector2(1, 0) },
  };
  const blurMat = new THREE.ShaderMaterial({
    uniforms: blurUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tInput;uniform vec2 uDir;
      varying vec2 vUv;
      void main(){
        vec3 acc=texture2D(tInput,vUv).rgb*0.23394;
        acc+=(texture2D(tInput,vUv+uDir*1.4).rgb+texture2D(tInput,vUv-uDir*1.4).rgb)*0.20645;
        acc+=(texture2D(tInput,vUv+uDir*3.2).rgb+texture2D(tInput,vUv-uDir*3.2).rgb)*0.12177;
        acc+=(texture2D(tInput,vUv+uDir*5.1).rgb+texture2D(tInput,vUv-uDir*5.1).rgb)*0.04454;
        acc+=(texture2D(tInput,vUv+uDir*7.0).rgb+texture2D(tInput,vUv-uDir*7.0).rgb)*0.01027;
        gl_FragColor=vec4(acc,1.);
      }`,
  });

  // Pass 4: 1/4-res screen-space volumetric sun shafts (crepuscular god rays)
  const shaftUniforms = {
    tScene: { value: target.texture },
    uSunScreen: { value: new THREE.Vector2(.5, .5) },
    uTime: uniforms.uTime,
    uWarmth: uniforms.uWarmth,
    uLowSun: uniforms.uLowSun,
  };
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: shaftUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene;uniform vec2 uSunScreen;uniform float uTime,uWarmth,uLowSun;
      varying vec2 vUv;
      float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      void main(){
        vec2 delta=vUv-uSunScreen;
        float dist=length(delta);
        float maxLen=0.84;
        vec2 rayStep=(delta/max(dist,1e-4))*min(dist,maxLen)*(0.88/20.0);
        float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uTime*.13));
        vec2 uv=vUv-rayStep*jitter;
        float decay=1.0;
        vec3 acc=vec3(0.);
        for(int i=0;i<20;i++){
          uv-=rayStep;
          vec2 clamped=clamp(uv,vec2(.002),vec2(.998));
          float inBounds=step(.002,uv.x)*step(uv.x,.998)*step(.002,uv.y)*step(uv.y,.998);
          vec3 s=max(texture2D(tScene,clamped).rgb,vec3(0.));
          float l=luma(s);
          // Bright sky/sun disc emits; dark silhouettes (trees, eaves, hills, tractor) occlude
          float emitter=smoothstep(0.84,2.25,l);
          float radial=exp(-length(clamped-uSunScreen)*2.05);
          vec3 sampleCol=min(s,vec3(2.4))*emitter*radial*inBounds;
          acc+=sampleCol*decay;
          decay*=0.932;
        }
        acc/=20.0;
        float distFade=1.-smoothstep(.08,1.18,dist);
        vec3 rayTint=mix(vec3(1.02,.95,.82),vec3(1.24,.82,.44),clamp(uLowSun*.78+uWarmth*.22,0.,1.));
        gl_FragColor=vec4(acc*rayTint*(0.55+0.45*distFade)*2.35,1.);
      }`,
  });

  // Pass 5: Final composite + ACES Filmic color grading + vignette + dithering
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: `
      uniform sampler2D tScene,tBloom,tShaft;
      uniform vec2 uTexel;
      uniform float uTime,uWarmth,uNight,uRain,uBloom,uLowSun,uSunShaft,uTilt,uVignette,uSharpness;
      varying vec2 vUv;
      float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
      void main(){
        vec3 col=texture2D(tScene,vUv).rgb;
        if(uTilt>.001){
          float band=smoothstep(.12,.46,abs(vUv.y-.47))*uTilt;
          vec3 acc=col;float w=1.;
          for(int i=0;i<12;i++){float a=float(i)*2.39996,r=sqrt(float(i)+.5)/3.46;
            vec2 o=vec2(cos(a),sin(a))*r*band*7.*uTexel;acc+=texture2D(tScene,vUv+o).rgb;w+=1.;}
          col=acc/w;
        }else if(uSharpness>0.){
          vec3 n0=texture2D(tScene,vUv+vec2(uTexel.x,0.)).rgb;
          vec3 n1=texture2D(tScene,vUv-vec2(uTexel.x,0.)).rgb;
          vec3 n2=texture2D(tScene,vUv+vec2(0.,uTexel.y)).rgb;
          vec3 n3=texture2D(tScene,vUv-vec2(0.,uTexel.y)).rgb;
          vec3 avg=(n0+n1+n2+n3)*.25;
          float contrast=clamp(abs(luma(col)-luma(avg))*3.2,0.,1.);
          col=max(vec3(0.),col+clamp(col-avg,-.16,.16)*uSharpness*(.55+.45*(1.-contrast)));
        }
        if(uBloom>0.){
          vec3 wideBloom=texture2D(tBloom,vUv).rgb;
          float bloomGain=(.28+uLowSun*uWarmth*.16+uNight*.10)*uBloom;
          col+=wideBloom*bloomGain;
        }
        if(uSunShaft>.001){
          vec3 rays=texture2D(tShaft,vUv).rgb;
          col+=rays*uSunShaft;
        }
        float l=luma(col);
        vec3 shadowTint=mix(mix(vec3(.905,.962,1.062),vec3(.855,.928,1.095),uNight),vec3(.955,.978,1.022),uRain);
        vec3 lightTint=mix(vec3(1.055,1.012,.942),vec3(1.115,1.020,.885),uWarmth);
        lightTint=mix(lightTint,vec3(.93,.982,1.055),uNight*.42);
        lightTint=mix(lightTint,vec3(1.,1.,1.),uRain*.65);
        col*=mix(shadowTint,lightTint,smoothstep(.04,.72,l));
        col+=vec3(.005,.008,.015)*uNight*(1.-smoothstep(0.,.12,l));
        float ctr=mix(1.12,1.04,max(uRain*.85,uNight*.75));
        col=pow(max(col/0.18,vec3(0.)),vec3(ctr))*0.18;
        float sat=max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b));
        col=mix(vec3(luma(col)),col,1.+(.21-.10*uRain)*(1.-smoothstep(.0,.65,sat/(max(col.r,max(col.g,col.b))+1e-4))));
        vec2 q=(vUv-.5)*vec2(1.,.82);float v=1.-smoothstep(.24,.98,length(q)*1.16);
        col*=mix(vec3(.88),vec3(1.),mix(1.,v,uVignette));
        gl_FragColor=vec4(max(col,0.),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))+uTime*.6180339));
        gl_FragColor.rgb+=(n-.5)/255.;
      }`,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const post = new THREE.Scene(); post.add(quad);
  const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let enabled = true;
  let shaftsAllowed = true;
  let quality = 'auto', performanceStage = 0, photo = false, lastNarrow = null;
  const usesMobileBudget = () => typeof window !== 'undefined' && (window.innerWidth < 800 || window.matchMedia?.('(pointer: coarse)')?.matches === true);

  function configure() {
    const narrow = usesMobileBudget();
    lastNarrow = narrow;
    enabled = quality !== 'low' && performanceStage < 3;
    const mobileAuto = narrow && quality !== 'high';
    uniforms.uBloom.value = !enabled || mobileAuto || performanceStage >= 3 ? 0 : quality === 'high' ? 1 : .58;
    shaftsAllowed = enabled && !mobileAuto && performanceStage < 2;
    uniforms.uTilt.value = photo && enabled ? (quality === 'high' ? .55 : .30) : 0;
    uniforms.uVignette.value = photo ? .46 : .28;
    const desiredSamples = !enabled || mobileAuto || performanceStage > 0 ? 0 : quality === 'high' ? 4 : 2;
    const gl = renderer.getContext();
    let supported = [];
    try {
      const querySamples = gl && typeof gl.getInternalformatParameter === 'function'
        ? gl.getInternalformatParameter.bind(gl)
        : null;
      supported = querySamples ? (querySamples(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || []) : [];
    } catch {
      supported = [];
    }
    const samples = Array.from(supported).filter(n => n <= desiredSamples).sort((a, b) => b - a)[0] || 0;
    if (samples !== target.samples) {
      target.dispose();
      target.samples = samples;
    }
    if (!enabled) {
      target.setSize(2, 2);
      bloomTargetA.setSize(2, 2);
      bloomTargetB.setSize(2, 2);
      shaftTarget.setSize(2, 2);
    } else {
      if (uniforms.uBloom.value <= 0) {
        bloomTargetA.setSize(2, 2);
        bloomTargetB.setSize(2, 2);
      }
      if (!shaftsAllowed) shaftTarget.setSize(2, 2);
    }
  }

  function resize() {
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, size.x), h = Math.max(2, size.y);
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    uniforms.uTexel.value.set(1 / w, 1 / h);
    const qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2);
    if (uniforms.uBloom.value > 0) {
      if (bloomTargetA.width !== qw || bloomTargetA.height !== qh) {
        bloomTargetA.setSize(qw, qh);
        bloomTargetB.setSize(qw, qh);
      }
    }
    if (shaftsAllowed) {
      if (shaftTarget.width !== qw || shaftTarget.height !== qh) shaftTarget.setSize(qw, qh);
    }
  }

  return {
    uniforms,
    setQuality(value) {
      quality = ['low', 'auto', 'high'].includes(value) ? value : 'auto';
      performanceStage = 0;
      configure();
    },
    setPerformanceStage(value) {
      performanceStage = Math.max(0, Math.min(3, Number(value) || 0));
      configure();
    },
    setView(value) {
      const next = !!value;
      if (next !== photo) { photo = next; configure(); }
    },
    get enabled() { return enabled; },
    render(scene, camera, time, sunDir) {
      if (usesMobileBudget() !== lastNarrow) configure();
      uniforms.uSharpness.value = photo ? .04 : THREE.MathUtils.lerp(.12, .025, uniforms.uNight.value);
      if (!photo) uniforms.uTilt.value = 0;
      if (!enabled) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }

      resize();
      uniforms.uTime.value = time % 64;

      // Update low-sun & volumetric sun-shaft screen projection
      let shaftStrength = 0;
      if (sunDir) {
        const lowSun = clamp01((.54 - sunDir.y) / .38) * smoothstepJs(.01, .11, sunDir.y);
        uniforms.uLowSun.value = lowSun;
        if (shaftsAllowed && sunDir.y > .015) {
          camera.getWorldDirection(camFwd);
          const sunAlign = camFwd.dot(sunDir);
          if (sunAlign > .12) {
            sunWorldPos.copy(camera.position).addScaledVector(sunDir, 240).project(camera);
            const sx = sunWorldPos.x * .5 + .5;
            const sy = sunWorldPos.y * .5 + .5;
            shaftUniforms.uSunScreen.value.set(sx, sy);
            const alignF = smoothstepJs(.14, .56, sunAlign);
            const elevF = smoothstepJs(.015, .13, sunDir.y);
            const edgeDist = Math.hypot(sx - .5, sy - .5);
            const edgeF = 1 - smoothstepJs(.68, 1.42, edgeDist);
            const clearF = (1 - uniforms.uNight.value * .94) * (1 - uniforms.uRain.value * .85);
            const tierGain = quality === 'high' ? 1.18 : .88;
            shaftStrength = alignF * elevF * edgeF * clearF * (.24 + .46 * lowSun) * tierGain;
          }
        }
      } else {
        uniforms.uLowSun.value = 0;
      }
      uniforms.uSunShaft.value = shaftStrength > .004 ? shaftStrength : 0;

      // Render main HDR scene
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);

      // 1/4-res wide-radius golden bloom (bright extract -> H blur -> V blur)
      if (uniforms.uBloom.value > 0) {
        quad.material = brightMat;
        renderer.setRenderTarget(bloomTargetA);
        renderer.render(post, orthographic);

        const qtx = 1 / bloomTargetA.width;
        const qty = 1 / bloomTargetA.height;

        blurUniforms.tInput.value = bloomTargetA.texture;
        blurUniforms.uDir.value.set(qtx, 0);
        quad.material = blurMat;
        renderer.setRenderTarget(bloomTargetB);
        renderer.render(post, orthographic);

        blurUniforms.tInput.value = bloomTargetB.texture;
        blurUniforms.uDir.value.set(0, qty);
        renderer.setRenderTarget(bloomTargetA);
        renderer.render(post, orthographic);
      }

      // 1/4-res screen-space volumetric sun shafts (god rays)
      if (uniforms.uSunShaft.value > .001) {
        quad.material = shaftMat;
        renderer.setRenderTarget(shaftTarget);
        renderer.render(post, orthographic);
      }

      // Final composite & ACES tone mapping to screen
      quad.material = material;
      renderer.setRenderTarget(null);
      renderer.render(post, orthographic);
    },
  };
}
