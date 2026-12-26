// 宋韵「芒种岁时声景」：立体声卷积混响、古筝/古琴/竹笛/洞箫多乐器动态组曲、立体声自然声床与分层写实农作音效
const D_GONG = {
  D3: 146.83, E3: 164.81, Fs3: 185.00, A3: 220.00, B3: 246.94,
  D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440.00, B4: 493.88,
  D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880.00, B5: 987.77, D6: 1174.66,
};

const COLLECT_SCALE = [D_GONG.D5, D_GONG.E5, D_GONG.Fs5, D_GONG.A5, D_GONG.B5, D_GONG.D6];

const BGM_GAIN = .68;
const STEM_GAIN = .6;
const VOICE_GAIN = .9;
const MUSIC_TAU = 1.1;
const LAYER_PAN = { dizi: -.14, xiao: .12, zheng: -.1, tight: .16, bass: 0, chime: .18, rhythm: -.12 };
const MUSIC_MIX = {
  day: { dizi: 1, xiao: 0, zheng: .86, tight: 0, bass: .42, chime: .16, rhythm: 0 },
  preRain: { dizi: .36, xiao: 0, zheng: .9, tight: .85, bass: .55, chime: .34, rhythm: .9 },
  rain: { dizi: 0, xiao: 1, zheng: .12, tight: 0, bass: 1, chime: .75, rhythm: .1 },
  night: { dizi: 0, xiao: .92, zheng: .32, tight: 0, bass: .9, chime: .4, rhythm: 0 },
};

export const MUSIC_STEMS = [
  { id: 'lead', path: './assets/audio/stem-lead.opus', layers: ['dizi', 'xiao'] },
  { id: 'pluck', path: './assets/audio/stem-pluck.opus', layers: ['zheng', 'tight'] },
  { id: 'bass', path: './assets/audio/stem-bass.opus', layers: ['bass'] },
  { id: 'perc', path: './assets/audio/stem-perc.opus', layers: ['chime', 'rhythm'] },
];

export const VOICE_LINES = [
  { id: 'mangzhong', text: '芒种不种，再种无用', path: './assets/audio/voice-mangzhong.opus' },
  { id: 'maishu', text: '麦熟一晌，龙口夺粮', path: './assets/audio/voice-maishu.opus' },
  { id: 'shiyu', text: '时雨不待人，插秧趁水浑', path: './assets/audio/voice-shiyu.opus' },
  { id: 'hou1', text: '一候螳螂生', path: './assets/audio/voice-hou1.opus' },
  { id: 'hou2', text: '二候鵙始鸣', path: './assets/audio/voice-hou2.opus' },
  { id: 'hou3', text: '三候反舌无声', path: './assets/audio/voice-hou3.opus' },
  { id: 'luyou1', text: '时雨及芒种，四野皆插秧', path: './assets/audio/voice-luyou1.opus' },
  { id: 'luyou2', text: '家家麦饭美，处处菱歌长', path: './assets/audio/voice-luyou2.opus' },
];

// 《芒种岁时组曲》四境乐句（D 宫五声：晴耕 / 雨前赶刻 / 梅天时雨 / 暮色星夜）
const BGM_PHRASES = {
  day: [
    {
      pad: D_GONG.D3,
      melody: [
        { t: 0.0, n: D_GONG.A4, d: 1.35, v: .058, p: -.14, k: 'flute' },
        { t: 1.15, n: D_GONG.B4, d: 0.72, v: .050, p: -.10, k: 'flute' },
        { t: 1.80, n: D_GONG.D5, d: 1.45, v: .062, p: -.04, k: 'flute' },
        { t: 3.10, n: D_GONG.B4, d: 0.85, v: .048, p: .04, k: 'flute' },
        { t: 3.85, n: D_GONG.A4, d: 1.10, v: .052, p: .08, k: 'flute' },
        { t: 4.85, n: D_GONG.Fs4, d: 1.85, v: .054, p: .10, k: 'flute' },
      ],
      pluck: [
        { t: 0.0, n: D_GONG.D4, d: 2.8, v: .075, p: -.32 },
        { t: 0.55, n: D_GONG.A3, d: 2.6, v: .058, p: -.22 },
        { t: 1.80, n: D_GONG.D4, d: 2.8, v: .068, p: .26 },
        { t: 2.40, n: D_GONG.Fs4, d: 2.4, v: .052, p: .34 },
        { t: 3.85, n: D_GONG.A3, d: 2.8, v: .062, p: -.26 },
        { t: 4.85, n: D_GONG.D4, d: 3.2, v: .068, p: .18 },
      ],
      gliss: { t: 6.1, notes: [D_GONG.D4, D_GONG.Fs4, D_GONG.A4, D_GONG.D5], v: .038, step: .09, p: .24 },
      rest: 3.2,
    },
    {
      pad: D_GONG.A3,
      melody: [
        { t: 0.0, n: D_GONG.D5, d: 1.10, v: .056, p: -.08, k: 'flute' },
        { t: 0.95, n: D_GONG.E5, d: 1.25, v: .060, p: .02, k: 'flute' },
        { t: 2.05, n: D_GONG.D5, d: 0.78, v: .050, p: .06, k: 'flute' },
        { t: 2.75, n: D_GONG.B4, d: 1.10, v: .052, p: .00, k: 'flute' },
        { t: 3.75, n: D_GONG.A4, d: 0.85, v: .048, p: -.08, k: 'flute' },
        { t: 4.50, n: D_GONG.E4, d: 1.65, v: .050, p: -.12, k: 'flute' },
        { t: 5.95, n: D_GONG.D4, d: 2.00, v: .054, p: -.05, k: 'flute' },
      ],
      pluck: [
        { t: 0.0, n: D_GONG.B3, d: 2.6, v: .064, p: -.30 },
        { t: 0.95, n: D_GONG.Fs4, d: 2.5, v: .054, p: .22 },
        { t: 2.05, n: D_GONG.A3, d: 2.8, v: .060, p: -.20 },
        { t: 3.75, n: D_GONG.E4, d: 2.6, v: .056, p: .28 },
        { t: 4.50, n: D_GONG.A3, d: 2.8, v: .062, p: -.24 },
        { t: 5.95, n: D_GONG.D3, d: 3.6, v: .076, p: -.12 },
        { t: 6.18, n: D_GONG.A3, d: 3.2, v: .052, p: .18 },
      ],
      rest: 3.6,
    },
  ],
  preRain: [
    {
      pad: D_GONG.E3,
      melody: [
        { t: 0.0, n: D_GONG.E4, d: 0.72, v: .056, p: -.25, k: 'qinSlide', from: D_GONG.D4 },
        { t: 1.1, n: D_GONG.A4, d: 0.95, v: .052, p: .16, k: 'flute' },
        { t: 2.0, n: D_GONG.B4, d: 0.70, v: .050, p: .22, k: 'flute' },
        { t: 2.65, n: D_GONG.A4, d: 1.15, v: .048, p: .08, k: 'flute' },
      ],
      pluck: [
        { t: 0.0, n: D_GONG.D3, d: 1.4, v: .072, p: -.30 },
        { t: 0.55, n: D_GONG.A3, d: 1.2, v: .056, p: .24 },
        { t: 1.10, n: D_GONG.B3, d: 1.3, v: .062, p: -.22 },
        { t: 1.65, n: D_GONG.A3, d: 1.2, v: .054, p: .28 },
        { t: 2.20, n: D_GONG.E3, d: 1.5, v: .068, p: -.28 },
        { t: 2.75, n: D_GONG.B3, d: 1.4, v: .058, p: .22 },
        { t: 3.30, n: D_GONG.A3, d: 1.8, v: .064, p: -.14 },
      ],
      rest: 1.9,
    },
  ],
  rain: [
    {
      pad: D_GONG.B3,
      melody: [
        { t: 0.3, n: D_GONG.Fs4, d: 2.4, v: .050, p: -.12, k: 'xiao' },
        { t: 2.4, n: D_GONG.A4, d: 1.8, v: .046, p: .06, k: 'xiao' },
        { t: 4.0, n: D_GONG.E4, d: 2.7, v: .048, p: -.08, k: 'xiao' },
      ],
      pluck: [
        { t: 0.0, n: D_GONG.D5, d: 2.4, v: .042, p: .34 },
        { t: 0.65, n: D_GONG.A4, d: 2.2, v: .038, p: -.28 },
        { t: 1.30, n: D_GONG.Fs4, d: 2.6, v: .040, p: .22 },
        { t: 2.20, n: D_GONG.B4, d: 2.4, v: .042, p: -.34 },
        { t: 3.00, n: D_GONG.Fs4, d: 2.3, v: .036, p: .18 },
        { t: 3.85, n: D_GONG.E4, d: 2.8, v: .042, p: -.20 },
        { t: 4.70, n: D_GONG.B3, d: 3.2, v: .052, p: .08 },
      ],
      rest: 3.6,
    },
    {
      pad: D_GONG.Fs3,
      melody: [
        { t: 0.2, n: D_GONG.B4, d: 2.2, v: .048, p: .10, k: 'xiao' },
        { t: 2.2, n: D_GONG.A4, d: 1.5, v: .044, p: -.04, k: 'xiao' },
        { t: 3.55, n: D_GONG.Fs4, d: 2.8, v: .048, p: -.14, k: 'xiao' },
      ],
      pluck: [
        { t: 0.0, n: D_GONG.Fs5, d: 2.2, v: .036, p: -.36 },
        { t: 0.75, n: D_GONG.D5, d: 2.1, v: .038, p: .28 },
        { t: 1.55, n: D_GONG.B4, d: 2.4, v: .040, p: -.18 },
        { t: 2.65, n: D_GONG.A4, d: 2.6, v: .038, p: .30 },
        { t: 3.55, n: D_GONG.D4, d: 3.0, v: .048, p: -.26 },
        { t: 4.35, n: D_GONG.Fs4, d: 3.0, v: .042, p: .16 },
      ],
      rest: 4.0,
    },
  ],
  night: [
    {
      pad: D_GONG.D3,
      melody: [
        { t: 0.4, n: D_GONG.E4, d: 2.8, v: .052, p: -.16, k: 'xiao' },
        { t: 3.0, n: D_GONG.D4, d: 2.4, v: .048, p: .04, k: 'xiao' },
        { t: 5.2, n: D_GONG.A3, d: 3.2, v: .050, p: .12, k: 'xiao' },
      ],
      pluck: [
        { t: 0.0, n: D_GONG.D3, d: 4.0, v: .064, p: -.32 },
        { t: 1.9, n: D_GONG.A3, d: 3.6, v: .050, p: .26 },
        { t: 3.8, n: D_GONG.D4, d: 3.8, v: .052, p: -.20, k: 'qinSlide', from: D_GONG.B3 },
        { t: 6.2, n: D_GONG.E4, d: 3.6, v: .046, p: .28 },
      ],
      rest: 4.6,
    },
  ],
};

function createReverbIR(ctx, seconds = 2.4, decay = 2.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const env = Math.pow(1 - u, decay) * (u < 0.015 ? u / 0.015 : 1);
      const white = Math.random() * 2 - 1;
      // 随衰减自然吸收高频，营造温润山谷/庭院空间感
      const damp = 0.22 + 0.45 * (1 - u);
      lp = lp + (white - lp) * damp;
      data[i] = lp * env;
    }
  }
  return buf;
}

export class GardenAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = .75;
    this.weather = 'sun';
    this.lastPlayed = Object.create(null);
    this.nextBird = 0;
    this.nextCicada = 0;
    this.nextNote = 0;
    this.nextCricket = 0;
    this.nextFrog = 0;
    this.nextWheelTap = 0;
    this.nextCartBell = 0;
    this.cartBellIdx = 0;
    this.noteIndex = 0;
    this.phraseIdx = 0;
    this.collectIdx = 0;
    this.lastCollectAt = -10;
    this.enabled = true;
    this.workingTool = '';
    this.workingIntensity = 0;
    this.lastWorkEvent = -Infinity;
    this.streamTarget = { gain: 0, pan: 0 };
    this.onCicada = null;
    this.trkNodes = null;
    this.trkRpm = .06;
    this.trkLoad = .2;
    this.prevHasThrottle = false;
    this.roofSheltered = false;
    this.mediaDest = null;
    this.stems = null;
    this.stemsState = 'idle';
    this.stemsPromise = null;
    this.stemTargets = Object.create(null);
    this.musicMode = 'auto';
    this.musicWeights = { day: 1, preRain: 0, rain: 0, night: 0 };
    this.workLevel = 0;
    this.voiceBuffers = new Map();
    this.voicePromise = null;
    this.voicePlaying = null;
    this.suppressVoice = false;
    this.musicMeter = null;
    GardenAudio.current = this;
  }

  start() {
    if (!this.enabled) return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this._loadMusic();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) { this.enabled = false; return; }
    try {
      const ctx = this.ctx = new AudioCtx();
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : .42 * this.volume;

      // 柔和动态压缩防削波，确保乐曲与雷雨/收割叠层清晰饱满
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.012;
      this.compressor.release.value = 0.22;
      this.masterOut = ctx.createGain();
      this.masterOut.gain.value = 1.0;

      this.master.connect(this.compressor);
      this.compressor.connect(this.masterOut);
      this.masterOut.connect(ctx.destination);
      if (this.mediaDest) this.masterOut.connect(this.mediaDest);

      this.bgmBus = ctx.createGain();
      this.bgmBus.gain.value = BGM_GAIN;
      this.bgmBus.connect(this.master);

      this.stemBus = ctx.createGain();
      this.stemBus.gain.value = STEM_GAIN;
      this.stemBus.connect(this.bgmBus);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 1.0;
      this.sfxBus.connect(this.master);

      this.voiceBus = ctx.createGain();
      this.voiceBus.gain.value = 1.0;
      this.voiceFilterLP = ctx.createBiquadFilter();
      this.voiceFilterLP.type = 'lowpass';
      this.voiceFilterLP.frequency.value = 2600;
      this.voiceFilterHP = ctx.createBiquadFilter();
      this.voiceFilterHP.type = 'highpass';
      this.voiceFilterHP.frequency.value = 160;
      this.voiceBus.connect(this.voiceFilterHP).connect(this.voiceFilterLP).connect(this.sfxBus);

      // 立体声庭院卷积混响
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = createReverbIR(ctx, 2.4, 2.6);
      const revFilter = ctx.createBiquadFilter();
      revFilter.type = 'lowpass';
      revFilter.frequency.value = 3400;
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = .36;
      this.reverbSend.connect(this.reverb);
      this.reverb.connect(revFilter);
      revFilter.connect(this.master);

      // 轻短回声微缀
      this.echo = ctx.createDelay(1);
      this.echo.delayTime.value = .29;
      const echoLevel = ctx.createGain();
      echoLevel.gain.value = .14;
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1750;
      this.echo.connect(echoFilter).connect(echoLevel).connect(this.reverbSend);

      // 双声道立体声粉红/棕红混合噪声缓冲（3 秒）
      const len = ctx.sampleRate * 3;
      this.noiseBuffer = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const samples = this.noiseBuffer.getChannelData(ch);
        let b0 = 0, b1 = 0, b2 = 0, brown = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          brown = (brown + white * .022) / 1.022;
          samples[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 1.4 + brown * 1.2 + white * .18));
        }
      }

      // 全频段立体声白噪声缓冲（2 秒），用于清脆割麦/挥镰/水花瞬态音效
      const whiteLen = ctx.sampleRate * 2;
      this.whiteNoiseBuffer = ctx.createBuffer(2, whiteLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const samples = this.whiteNoiseBuffer.getChannelData(ch);
        for (let i = 0; i < whiteLen; i++) samples[i] = Math.random() * 2 - 1;
      }

      // 1. 低频温暖风声 + 高频麦穗沙沙拂动声床
      const wind = ctx.createBufferSource();
      wind.buffer = this.noiseBuffer; wind.loop = true;
      this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'lowpass'; this.windFilter.frequency.value = 340;
      this.windGain = ctx.createGain(); this.windGain.gain.value = .09;
      wind.connect(this.windFilter).connect(this.windGain).connect(this.sfxBus);
      wind.start();

      const breeze = ctx.createBufferSource();
      breeze.buffer = this.noiseBuffer; breeze.loop = true; breeze.playbackRate.value = 1.12;
      this.breezeFilter = ctx.createBiquadFilter(); this.breezeFilter.type = 'bandpass'; this.breezeFilter.frequency.value = 1850; this.breezeFilter.Q.value = .82;
      this.breezeGain = ctx.createGain(); this.breezeGain.gain.value = .020;
      breeze.connect(this.breezeFilter).connect(this.breezeGain).connect(this.sfxBus);
      breeze.start();

      // 2. 空间化溪水潺潺声床
      const stream = ctx.createBufferSource();
      stream.buffer = this.noiseBuffer; stream.loop = true; stream.playbackRate.value = .94;
      const streamFilter = ctx.createBiquadFilter(); streamFilter.type = 'bandpass'; streamFilter.frequency.value = 920; streamFilter.Q.value = .55;
      this.streamGain = ctx.createGain(); this.streamGain.gain.value = 0;
      this.streamPanner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (this.streamPanner) stream.connect(streamFilter).connect(this.streamGain).connect(this.streamPanner).connect(this.sfxBus);
      else stream.connect(streamFilter).connect(this.streamGain).connect(this.sfxBus);
      stream.start();

      // 3. 立体声细腻时雨声床
      const rain = ctx.createBufferSource();
      rain.buffer = this.noiseBuffer; rain.loop = true; rain.playbackRate.value = 1.24;
      this.rainFilter = ctx.createBiquadFilter(); this.rainFilter.type = 'highpass'; this.rainFilter.frequency.value = 880;
      this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
      rain.connect(this.rainFilter).connect(this.rainGain).connect(this.sfxBus);
      rain.start();

      const working = ctx.createBufferSource();
      working.buffer = this.noiseBuffer; working.loop = true; working.playbackRate.value = .78;
      this.workingFilter = ctx.createBiquadFilter(); this.workingFilter.type = 'bandpass'; this.workingFilter.frequency.value = 620; this.workingFilter.Q.value = .5;
      this.workingGain = ctx.createGain(); this.workingGain.gain.value = 0;
      working.connect(this.workingFilter).connect(this.workingGain).connect(this.sfxBus);
      working.start();

      this.setWorking(this.workingTool, this.workingIntensity);
      this.setWeather(this.weather);
      this.nextBird = ctx.currentTime + 2.6;
      this.nextCicada = ctx.currentTime + 6.0;
      this.nextNote = ctx.currentTime + 0.9; // 进场即奏响轻柔宋韵开篇乐句
      this.nextCricket = ctx.currentTime + 2.0;
      this.nextFrog = ctx.currentTime + 3.2;
      this.nextWheelTap = ctx.currentTime + 2.0;
      this._loadMusic();
      this._loadVoices();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      this.enabled = false;
    }
  }

  getStream() {
    if (!this.ctx || typeof this.ctx.createMediaStreamDestination !== 'function') return null;
    if (!this.mediaDest) {
      this.mediaDest = this.ctx.createMediaStreamDestination();
      if (this.masterOut) this.masterOut.connect(this.mediaDest);
    }
    return this.mediaDest.stream;
  }

  _audioUrl(path) {
    const embedded = typeof window !== 'undefined' ? window.__FENGHE_EMBEDDED_AUDIO__ : null;
    return embedded?.[path.replace(/^\.\//, '')] || path;
  }

  _loadBuffer(path) {
    const url = this._audioUrl(path);
    const decode = bytes => new Promise((resolve, reject) => {
      const pending = this.ctx.decodeAudioData(bytes, resolve, reject);
      if (pending && typeof pending.catch === 'function') pending.catch(reject);
    });
    if (url.startsWith('data:')) {
      const binary = atob(url.slice(url.indexOf(',') + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return decode(bytes.buffer);
    }
    return fetch(url).then(response => {
      if (!response.ok) throw new Error('audio ' + response.status + ': ' + path);
      return response.arrayBuffer();
    }).then(decode);
  }

  _loadMusic() {
    if (this.stemsPromise || !this.ctx || this.ctx.state === 'closed') return this.stemsPromise;
    this.stemsState = 'loading';
    this.stemsPromise = Promise.all(MUSIC_STEMS.map(async def => [def, await this._loadBuffer(def.path)]))
      .then(entries => this._startStems(entries))
      .catch(error => {
        this.stemsState = 'failed';
        this.stemsPromise = null;
        this.stems = null;
        this.nextNote = this.ctx.currentTime + .9;
        console.warn('芒种配乐分轨不可用，已回退为实时合成乐句：', error?.message || error);
      });
    return this.stemsPromise;
  }

  _startStems(entries) {
    const ctx = this.ctx;
    const loop = entries[0][1].duration;
    for (const [, buffer] of entries) {
      if (Math.abs(buffer.duration - loop) > .005 || buffer.length < 1) throw new Error('stem length mismatch');
    }
    const when = ctx.currentTime + .06;
    const layers = Object.create(null);
    const sources = [];
    for (const [def, buffer] of entries) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const split = ctx.createChannelSplitter(2);
      source.connect(split);
      const stem = ctx.createGain();
      stem.connect(this.stemBus);
      this._connectWet(stem, .12);
      def.layers.forEach((name, index) => {
        const node = ctx.createGain();
        node.channelCount = 1;
        node.channelCountMode = 'explicit';
        node.gain.value = 0;
        if (buffer.numberOfChannels > 1 && index === 1) {
          const invert = ctx.createGain();
          invert.gain.value = -1;
          split.connect(node, 0);
          split.connect(invert, 1);
          invert.connect(node);
        } else {
          split.connect(node, 0);
          if (buffer.numberOfChannels > 1) split.connect(node, 1);
        }
        if (ctx.createStereoPanner && LAYER_PAN[name]) {
          const panner = ctx.createStereoPanner();
          panner.pan.value = LAYER_PAN[name];
          node.connect(panner).connect(stem);
        } else node.connect(stem);
        layers[name] = node;
      });
      source.start(when);
      sources.push(source);
    }
    this.stems = { sources, layers, startedAt: when, loop };
    this.stemsState = 'ready';
    this.nextNote = Infinity;
    this._applyMusicMix(ctx.currentTime, true);
  }

  setMusicMode(mode) {
    this.musicMode = mode === 'synth' ? 'synth' : 'auto';
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.musicMode === 'synth') {
      for (const [name, node] of Object.entries(this.stems?.layers || {})) {
        node.gain.setTargetAtTime(0, now, .4);
        this.stemTargets[name] = 0;
      }
      this.nextNote = now + .6;
    } else if (this.stems) this._applyMusicMix(now, false);
  }

  _applyMusicMix(now, force = false) {
    if (!this.stems) return;
    const { day, preRain, rain, night } = this.musicWeights;
    const moods = { day, preRain, rain, night };
    for (const [name, node] of Object.entries(this.stems.layers)) {
      let target = 0;
      if (this.musicMode !== 'synth') {
        for (const mood of Object.keys(moods)) target += moods[mood] * (MUSIC_MIX[mood][name] ?? 0);
        if (name === 'rhythm') target = Math.min(1, target + .35 * this.workLevel);
      }
      const last = this.stemTargets[name] ?? -1;
      if (!force && Math.abs(target - last) < .004) continue;
      this.stemTargets[name] = target;
      node.gain.setTargetAtTime(target * .5, now, MUSIC_TAU);
    }
  }

  _musicLevel() {
    if (!this.ctx || !this.stemBus) return 0;
    if (!this.musicMeter) {
      this.musicMeter = this.ctx.createAnalyser();
      this.musicMeter.fftSize = 2048;
      this.stemBus.connect(this.musicMeter);
    }
    const data = new Float32Array(this.musicMeter.fftSize);
    this.musicMeter.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    return Math.sqrt(sum / data.length);
  }

  getMusicState() {
    const state = {
      state: this.stemsState,
      mode: this.musicMode,
      context: this.ctx?.state ?? 'none',
      sampleRate: this.ctx?.sampleRate ?? 0,
      weights: { ...this.musicWeights },
      loopSeconds: this.stems?.loop ?? 0,
      position: this.stems ? (this.ctx.currentTime - this.stems.startedAt) % this.stems.loop : 0,
      level: this.stems ? this._musicLevel() : 0,
      layers: {},
      voices: [...this.voiceBuffers.keys()],
      voicePlaying: this.voicePlaying,
    };
    for (const [name, node] of Object.entries(this.stems?.layers || {})) {
      state.layers[name] = { gain: node.gain.value, target: this.stemTargets[name] ?? 0 };
    }
    return state;
  }

  _loadVoices() {
    if (this.voicePromise || !this.ctx || this.ctx.state === 'closed') return this.voicePromise;
    this.voicePromise = Promise.all(VOICE_LINES.map(line => this._loadBuffer(line.path)
      .then(buffer => { this.voiceBuffers.set(line.id, buffer); })
      .catch(() => null)));
    return this.voicePromise;
  }

  playVoice(id, options = {}) {
    if (this.suppressVoice) return Promise.resolve(false);
    const line = VOICE_LINES.find(item => item.id === id);
    if (!line || !this.ctx || !this.voiceBus) return Promise.resolve(false);
    const volume = Math.max(0, Math.min(1.5, Number(options.volume ?? 1) || 0));
    const pan = Math.max(-1, Math.min(1, Number(options.pan) || 0));
    const play = buffer => {
      if (!buffer || !this.ctx || this.voicePlaying === id || this.suppressVoice) return false;
      const ctx = this.ctx, now = ctx.currentTime;
      const source = ctx.createBufferSource(), level = ctx.createGain();
      source.buffer = buffer;
      level.gain.value = VOICE_GAIN * volume;
      source.connect(level);
      const out = this._dest(pan, this.voiceBus);
      level.connect(out);
      const wetNode = this._connectWet(level, .42);
      this.voicePlaying = id;
      this.bgmBus.gain.setTargetAtTime(BGM_GAIN * .7, now, .25);
      source.onended = () => {
        source.disconnect(); level.disconnect();
        if (wetNode) wetNode.disconnect();
        if (out !== this.voiceBus) out.disconnect();
        if (this.voicePlaying === id) {
          this.voicePlaying = null;
          this.bgmBus.gain.setTargetAtTime(BGM_GAIN, ctx.currentTime, .7);
        }
      };
      source.start(now + .02);
      return true;
    };
    const ready = this.voiceBuffers.get(id);
    if (ready) return Promise.resolve(play(ready));
    return this._loadVoices().then(() => play(this.voiceBuffers.get(id)), () => false);
  }

  setMuted(value) {
    this.muted = Boolean(value);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : .42 * this.volume, this.ctx.currentTime, .12);
      if (!this.muted && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : .42 * this.volume, this.ctx.currentTime, .12);
    }
  }

  setWeather(value) {
    this.weather = value === 'rain' ? 'rain' : 'sun';
    this.setRainLevel(this.weather === 'rain' ? 1 : 0);
  }

  setRainLevel(level) {
    const lv = Math.max(0, Math.min(1, Number(level) || 0));
    this.rainLevel = lv;
    const wasRain = this.weather === 'rain';
    this.weather = wasRain ? (lv > .18 ? 'rain' : 'sun') : (lv >= .38 ? 'rain' : 'sun');
    if (this.ctx && this.rainGain) {
      const now = this.ctx.currentTime;
      const maxGain = this.roofSheltered ? .14 : .22;
      const shaped = Math.pow(lv, 1.2) * maxGain;
      this.rainGain.gain.setTargetAtTime(shaped, now, .65);
      if (this.rainFilter && !this.roofSheltered) {
        this.rainFilter.frequency.setTargetAtTime(1180 - lv * 340, now, .65);
      }
    }
  }

  setRoofShelter(sheltered) {
    const next = Boolean(sheltered);
    if (next === this.roofSheltered) return;
    this.roofSheltered = next;
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const lv = this.rainLevel ?? (this.weather === 'rain' ? 1 : 0);
    if (this.rainFilter) {
      this.rainFilter.type = next ? 'lowpass' : 'highpass';
      this.rainFilter.frequency.setTargetAtTime(next ? 500 : 1180 - lv * 340, now, .28);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(Math.pow(lv, 1.2) * (next ? .14 : .22), now, .28);
    }
  }

  setStreamProximity(gain = 0, pan = 0) {
    this.streamTarget.gain = Math.max(0, Math.min(.14, Number(gain) || 0));
    this.streamTarget.pan = Math.max(-1, Math.min(1, Number(pan) || 0));
  }

  setWorking(tool, intensity = 0) {
    const nextTool = typeof tool === 'string' ? tool : '';
    const nextIntensity = Math.max(0, Math.min(1, Number(intensity) || 0));
    const changed = nextTool !== this.workingTool || Math.abs(nextIntensity - this.workingIntensity) > .03;
    this.workingTool = nextTool; this.workingIntensity = nextIntensity;
    if (!this.ctx || !this.workingGain) return;
    const now = this.ctx.currentTime;
    if (!changed && nextIntensity > 0 && now - this.lastWorkEvent < .025) return;
    this.lastWorkEvent = now;
    const frequencies = { collect: 640, harvest: 1680, seed: 440, water: 1350, fertilize: 510 };
    this.workingFilter.frequency.setTargetAtTime(frequencies[nextTool] || 620, now, .06);
    const gain = this.workingGain.gain;
    gain.cancelScheduledValues(now);
    const workPeak = nextTool === 'harvest' ? .095 : .055;
    gain.setTargetAtTime(nextTool && !this.muted ? nextIntensity * workPeak : 0, now, .045);
    gain.setTargetAtTime(0, now + .18, .065);
  }

  _dest(pan = 0, bus = null) {
    const target = bus || this.sfxBus || this.master;
    if (!this.ctx.createStereoPanner || Math.abs(pan) < .03) return target;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(target);
    return p;
  }

  _connectWet(node, amt = .45) {
    if (!this.reverbSend || amt <= 0) return null;
    const g = this.ctx.createGain();
    g.gain.value = amt;
    node.connect(g);
    g.connect(this.reverbSend);
    return g;
  }

  _tone(frequency, duration, volume, offset = 0, type = 'sine', endFrequency = null, pan = 0, bus = null, wet = .22) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime + offset;
    const osc = ctx.createOscillator(), level = ctx.createGain();
    const out = this._dest(pan, bus);
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (endFrequency) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration * .82);
    level.gain.setValueAtTime(.0001, now);
    level.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), now + Math.min(.022, duration * .15));
    level.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(level);
    level.connect(out);
    const wetNode = (duration > .18 && frequency > 220) ? this._connectWet(level, wet) : null;
    osc.start(now); osc.stop(now + duration + .03);
    osc.onended = () => {
      osc.disconnect(); level.disconnect();
      if (wetNode) wetNode.disconnect();
      if (out !== (bus || this.sfxBus || this.master)) out.disconnect();
    };
  }

  _noise(duration, volume, frequency = 1600, offset = 0, filterType = 'bandpass', pan = 0, q = .7, endFrequency = null, wet = .15, useWhite = false) {
    const buf = (useWhite && this.whiteNoiseBuffer) ? this.whiteNoiseBuffer : this.noiseBuffer;
    if (!this.ctx || !buf || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime + offset;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    const out = this._dest(pan, this.sfxBus);
    source.buffer = buf; filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, now);
    if (endFrequency) filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), now + duration * .9);
    filter.Q.value = q;
    gain.gain.setValueAtTime(.0001, now);
    const atk = useWhite ? Math.min(.008, duration * .12) : Math.min(.018, duration * .18);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), now + atk);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    source.connect(filter).connect(gain).connect(out);
    const wetNode = wet > 0 ? this._connectWet(gain, wet) : null;
    const maxStart = Math.max(0.01, buf.duration - duration - .08);
    source.start(now, Math.random() * maxStart); source.stop(now + duration + .03);
    source.onended = () => {
      source.disconnect(); filter.disconnect(); gain.disconnect();
      if (wetNode) wetNode.disconnect();
      if (out !== this.sfxBus) out.disconnect();
    };
  }

  // 古筝 / 古琴丝弦拨奏（基音 + 渐衰谐波 + 指尖起音 + 弦张力微弯回弹）
  _pluckString(freq, duration = 2.6, volume = .06, offset = 0, pan = 0, bright = 1.0, bus = null) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime + offset;
    const targetBus = bus || this.bgmBus || this.master;
    const out = this._dest(pan, targetBus);
    const body = ctx.createBiquadFilter();
    body.type = 'lowpass';
    body.frequency.setValueAtTime(Math.min(5200, freq * (3.2 + bright * 2.4)), now);
    body.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.45), now + Math.min(duration * .75, 1.8));
    body.connect(out);
    const wetNode = this._connectWet(body, .58);

    const harmonics = [
      { mult: 1, amp: 1.0, dec: 1.0 },
      { mult: 2, amp: .42 * bright, dec: .62 },
      { mult: 3, amp: .16 * bright, dec: .38 },
      { mult: 4, amp: .06 * bright, dec: .24 },
    ];
    let left = harmonics.length;
    const cleanup = () => {
      left--;
      if (left <= 0) {
        body.disconnect();
        if (wetNode) wetNode.disconnect();
        if (out !== targetBus) out.disconnect();
      }
    };
    for (const h of harmonics) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const f = freq * h.mult;
      // 模拟拨弦瞬间张力略升再回落
      osc.frequency.setValueAtTime(f * 1.0048, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + .055);
      const hd = duration * h.dec;
      g.gain.setValueAtTime(.0001, now);
      g.gain.linearRampToValueAtTime(Math.max(.0001, volume * h.amp), now + .009);
      g.gain.exponentialRampToValueAtTime(.0001, now + hd);
      osc.connect(g).connect(body);
      osc.start(now);
      osc.stop(now + hd + .04);
      osc.onended = () => { osc.disconnect(); g.disconnect(); cleanup(); };
    }
    // 拨弦指甲/指腹瞬态
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      const bp = ctx.createBiquadFilter();
      const ng = ctx.createGain();
      src.buffer = this.noiseBuffer;
      bp.type = 'bandpass'; bp.frequency.value = Math.min(4800, freq * 2.8); bp.Q.value = 1.6;
      ng.gain.setValueAtTime(volume * .24 * bright, now);
      ng.gain.exponentialRampToValueAtTime(.0001, now + .022);
      src.connect(bp).connect(ng).connect(body);
      src.start(now, Math.random() * 1.5);
      src.stop(now + .03);
      src.onended = () => { src.disconnect(); bp.disconnect(); ng.disconnect(); };
    }
  }

  // 古琴绰/注滑音
  _guqinSlide(fromFreq, toFreq, duration = 2.8, volume = .056, offset = 0, pan = 0) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime + offset;
    const targetBus = this.bgmBus || this.master;
    const out = this._dest(pan, targetBus);
    const osc = ctx.createOscillator(), over = ctx.createOscillator();
    const og = ctx.createGain(), env = ctx.createGain();
    osc.type = 'sine'; over.type = 'sine';
    osc.frequency.setValueAtTime(fromFreq, now);
    osc.frequency.exponentialRampToValueAtTime(toFreq, now + .22);
    over.frequency.setValueAtTime(fromFreq * 2, now);
    over.frequency.exponentialRampToValueAtTime(toFreq * 2, now + .22);
    og.gain.value = .24;
    env.gain.setValueAtTime(.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + .018);
    env.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(env); over.connect(og).connect(env); env.connect(out);
    const wetNode = this._connectWet(env, .62);
    osc.start(now); over.start(now);
    osc.stop(now + duration + .04); over.stop(now + duration + .04);
    osc.onended = () => {
      osc.disconnect(); over.disconnect(); og.disconnect(); env.disconnect();
      if (wetNode) wetNode.disconnect();
      if (out !== targetBus) out.disconnect();
    };
  }

  _guqinHarmonic(freq, duration = 3.0, volume = .05, offset = 0, pan = 0) {
    this._pluckString(freq, duration, volume, offset, pan, .72, this.sfxBus);
  }

  _guzhengGliss(notes, volume = .044, offset = 0, stepSec = .085, pan = .15, bus = null) {
    notes.forEach((n, i) => {
      const p = pan + (i / Math.max(1, notes.length - 1) - .5) * .35;
      this._pluckString(n, 2.2 - i * .08, volume * (.85 + i * .04), offset + i * stepSec, p, 1.05, bus);
    });
  }

  // 玉磬 / 青瓷清叩泛音
  _jadeChime(freq, duration = 2.0, volume = .034, offset = 0, pan = 0) {
    this._tone(freq, duration, volume, offset, 'sine', null, pan, this.sfxBus, .68);
    this._tone(freq * 2.756, duration * .42, volume * .28, offset, 'sine', null, pan, this.sfxBus, .72);
  }

  // 五声温润铺底长音
  _warmPad(rootFreq, duration = 6.5, volume = .024, offset = 0) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime + offset;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420;
    const env = ctx.createGain();
    env.gain.setValueAtTime(.0001, now);
    env.gain.linearRampToValueAtTime(volume, now + Math.min(2.0, duration * .32));
    env.gain.setValueAtTime(volume * .9, now + Math.max(2.1, duration * .68));
    env.gain.exponentialRampToValueAtTime(.0001, now + duration);
    lp.connect(env).connect(this.bgmBus || this.master);
    const wetNode = this._connectWet(env, .45);
    const osc1 = ctx.createOscillator(), osc2 = ctx.createOscillator();
    osc1.type = 'triangle'; osc2.type = 'sine';
    osc1.frequency.setValueAtTime(rootFreq, now);
    osc2.frequency.setValueAtTime(rootFreq * 1.5, now);
    osc1.connect(lp); osc2.connect(lp);
    osc1.start(now); osc2.start(now);
    osc1.stop(now + duration + .08); osc2.stop(now + duration + .08);
    osc1.onended = () => {
      osc1.disconnect(); osc2.disconnect(); lp.disconnect(); env.disconnect();
      if (wetNode) wetNode.disconnect();
    };
  }

  // 竹笛 / 洞箫（xiaoMode 更温润空灵、气声更重、滑音更舒缓）
  _bambooFlute(freq, duration = 2.2, volume = .05, offset = 0, pan = 0, xiaoMode = false) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime + offset;
    const targetBus = this.bgmBus || this.master;
    const osc = ctx.createOscillator();
    const over = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const env = ctx.createGain();
    const out = this._dest(pan, targetBus);

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * (xiaoMode ? .982 : .975), now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + (xiaoMode ? .16 : .085));
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 2, now);
    const overGain = ctx.createGain();
    overGain.gain.value = xiaoMode ? .08 : .22;

    vib.frequency.setValueAtTime(xiaoMode ? 4.3 : 5.0, now);
    vibGain.gain.setValueAtTime(0, now);
    vibGain.gain.linearRampToValueAtTime(freq * (xiaoMode ? .008 : .012), now + Math.min(.55, duration * .36));
    vib.connect(vibGain).connect(osc.frequency);

    const atk = xiaoMode ? .32 : .15;
    env.gain.setValueAtTime(.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), now + atk);
    env.gain.setValueAtTime(Math.max(.0001, volume * .9), now + Math.max(atk + .05, duration * .72));
    env.gain.exponentialRampToValueAtTime(.0001, now + duration);

    osc.connect(env);
    over.connect(overGain).connect(env);
    env.connect(out);
    const wetNode = this._connectWet(env, xiaoMode ? .66 : .52);

    // 竹笛/洞箫吹气气息
    if (this.noiseBuffer) {
      const bSrc = ctx.createBufferSource();
      const bFlt = ctx.createBiquadFilter();
      const bGain = ctx.createGain();
      bSrc.buffer = this.noiseBuffer;
      bFlt.type = 'bandpass'; bFlt.frequency.value = freq * (xiaoMode ? 1.15 : 1.55); bFlt.Q.value = xiaoMode ? 1.4 : 2.1;
      bGain.gain.setValueAtTime(.0001, now);
      bGain.gain.linearRampToValueAtTime(volume * (xiaoMode ? .34 : .20), now + atk);
      bGain.gain.exponentialRampToValueAtTime(.0001, now + Math.min(duration * .85, 1.4));
      bSrc.connect(bFlt).connect(bGain).connect(out);
      bSrc.start(now, Math.random() * 1.4);
      bSrc.stop(now + duration + .04);
      bSrc.onended = () => { bSrc.disconnect(); bFlt.disconnect(); bGain.disconnect(); };
    }

    osc.start(now); over.start(now); vib.start(now);
    osc.stop(now + duration + .05); over.stop(now + duration + .05); vib.stop(now + duration + .05);
    osc.onended = () => {
      osc.disconnect(); over.disconnect(); vib.disconnect(); vibGain.disconnect(); overGain.disconnect(); env.disconnect();
      if (wetNode) wetNode.disconnect();
      if (out !== targetBus) out.disconnect();
    };
  }

  _playPhrase(mode) {
    const bank = BGM_PHRASES[mode] || BGM_PHRASES.day;
    const phrase = bank[this.phraseIdx++ % bank.length];
    if (phrase.pad) this._warmPad(phrase.pad, 7.6, mode === 'night' ? .028 : .020, 0);
    for (const m of phrase.melody || []) {
      if (m.k === 'xiao') this._bambooFlute(m.n, m.d, m.v, m.t, m.p, true);
      else if (m.k === 'qinSlide') this._guqinSlide(m.from || m.n * .92, m.n, m.d, m.v, m.t, m.p);
      else this._bambooFlute(m.n, m.d, m.v, m.t, m.p, false);
    }
    for (const pl of phrase.pluck || []) {
      if (pl.k === 'qinSlide') this._guqinSlide(pl.from || pl.n * .92, pl.n, pl.d, pl.v, pl.t, pl.p);
      else this._pluckString(pl.n, pl.d, pl.v, pl.t, pl.p, mode === 'rain' ? 1.15 : .92);
    }
    if (phrase.gliss) {
      this._guzhengGliss(phrase.gliss.notes, phrase.gliss.v, phrase.gliss.t, phrase.gliss.step, phrase.gliss.p, this.bgmBus);
    }
    const maxEnd = Math.max(
      ...(phrase.melody || []).map(x => x.t + x.d),
      ...(phrase.pluck || []).map(x => x.t + 1.2),
      phrase.gliss ? phrase.gliss.t + 1.0 : 0,
      3.5,
    );
    return maxEnd + (phrase.rest ?? 3.0) + Math.random() * 1.4;
  }

  _playCicada(pan = .35) {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running' || this.muted) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const dur = 2.6;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4350; bp.Q.value = 7.5;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 42;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = .012;
    const env = ctx.createGain();
    const out = this._dest(pan, this.sfxBus);
    env.gain.setValueAtTime(.0001, now);
    env.gain.linearRampToValueAtTime(.020, now + .45);
    env.gain.setValueAtTime(.018, now + 1.9);
    env.gain.exponentialRampToValueAtTime(.0001, now + dur);
    lfo.connect(lfoGain).connect(env.gain);
    src.connect(bp).connect(env).connect(out);
    const wetNode = this._connectWet(env, .28);
    src.start(now); lfo.start(now);
    src.stop(now + dur + .04); lfo.stop(now + dur + .04);
    src.onended = () => {
      src.disconnect(); bp.disconnect(); lfo.disconnect(); lfoGain.disconnect(); env.disconnect();
      if (wetNode) wetNode.disconnect();
      if (out !== this.sfxBus) out.disconnect();
    };
  }

  play(name, mod = 1, pan = 0) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const cooldown = {
      harvest: .075, whoosh: .18, plant: .09, water: .18, card: .45, step: .26, stepStone: .26, stepWater: .24,
      drive: .18, collect: .07, unload: .45, refill: .6, fertilize: .15, compost: .5,
      cuckoo: 2.0, cicada: 4.0, shrike: 1.8, frog: 2.2, cricket: 1.5, bambooTap: 1.5,
      whistle: .6, bark: .4, pet: .4, coin: .14, drone: .45, plum: .6,
      distantThunder: 6.0, timingChime: 1.0,
    }[name] ?? .1;
    if (now - (this.lastPlayed[name] ?? -10) < cooldown) return;
    this.lastPlayed[name] = now;
    if (name === 'harvest' && typeof window !== 'undefined') {
      window.__harvestSfxCount = (window.__harvestSfxCount || 0) + 1;
    }
    const pitch = Math.max(.75, Math.min(1.6, Number(mod) || 1));

    switch (name) {
      case 'harvest': {
        // 三层写实挥镰割麦：清脆镰刃掠风与微锋 + 干麦茎错落脆断 + 金穗落怀沙响
        const j = .90 + Math.random() * .20;
        // Layer 1: blade swish + subtle steel glint
        this._noise(.11, .52, 2900 * pitch * j, 0, 'bandpass', pan, 1.0, 1250, .14, true);
        this._tone(2850 * pitch * j, .048, .026, 0, 'sine', 1950 * j, pan, this.sfxBus, .12);
        // Layer 2: dry wheat stalks snapping clean (staggered crisp bursts)
        this._noise(.072, .68, 3400 * pitch * j, .004, 'bandpass', pan, .95, 1900, .12, true);
        this._noise(.085, .56, 2250 * j, .024, 'bandpass', pan, .85, 1150, .10, true);
        this._noise(.095, .44, 4100 * j, .046, 'highpass', pan, .7, 2600, .08, true);
        // Layer 3: golden sheaf rustle & weight
        this._noise(.19, .46, 1350 * j, .035, 'bandpass', pan, .7, 620, .18, true);
        this._noise(.12, .26, 520 * j, .03, 'lowpass', pan, .7, null, .08, false);
        break;
      }
      case 'whoosh':
        this._noise(.19, .36, 1480 * pitch, 0, 'bandpass', pan, .95, 420, .16, true);
        break;
      case 'plant': {
        // 松土入泥闷声 + 水田泥水轻溅 + 轻脆双水珠/种粒点落
        const j = .92 + Math.random() * .16;
        this._noise(.14, .28, 680 * j, 0, 'bandpass', pan, .7, 260, .14, true);
        this._tone(168 * j, .10, .09, 0, 'sine', 96, pan, this.sfxBus, .08);
        this._tone(740 * j, .09, .036, .038, 'sine', 1180 * j, pan, this.sfxBus, .28);
        break;
      }
      case 'water': {
        // 细腻喷洒雾化 + 三颗错落水珠落水面音
        this._noise(.46, .16, 3200, 0, 'lowpass', pan, .6, 1800, .24);
        this._tone(760, .09, .032, .03, 'sine', 1320, pan - .18, this.sfxBus, .36);
        this._tone(980, .08, .028, .13, 'sine', 1520, pan + .15, this.sfxBus, .36);
        this._tone(640, .11, .030, .25, 'sine', 1120, pan, this.sfxBus, .36);
        break;
      }
      case 'card':
        this._guzhengGliss([D_GONG.D4, D_GONG.Fs4, D_GONG.A4, D_GONG.D5, D_GONG.Fs5], .058, 0, .085, 0, this.sfxBus);
        this._jadeChime(D_GONG.A5, 2.2, .030, .38, .15);
        break;
      case 'step': {
        const j = .88 + Math.random() * .24;
        this._noise(.095, .052 * j, 340 * j, 0, 'lowpass', (Math.random() - .5) * .2, .6, null, .06);
        break;
      }
      case 'stepStone': {
        const j = .88 + Math.random() * .24;
        this._noise(.055, .062 * j, 1280 * j, 0, 'bandpass', (Math.random() - .5) * .2, 1.4, null, .18);
        this._tone(215 * j, .042, .030, 0, 'triangle', 120, 0, this.sfxBus, .12);
        break;
      }
      case 'stepWater': {
        const j = .90 + Math.random() * .20;
        this._noise(.20, .10, 2100 * j, 0, 'bandpass', (Math.random() - .5) * .25, .9, 980, .25);
        this._tone(520 * j, .09, .028, .025, 'sine', 960 * j, 0, this.sfxBus, .30);
        break;
      }
      case 'drive': {
        const rpm = Math.max(.65, Math.min(1.65, Number(mod) || 1));
        this._noise(.26, .042, 240 * rpm, 0, 'lowpass', 0, .6, null, .08);
        break;
      }
      case 'engineStart':
        // 木闩轻叩 + 青铜车铃出发提示（取代工业柴油机点火）
        this._noise(.14, .06, 480, 0, 'bandpass', 0, 1.2, null, .16);
        this._jadeChime(D_GONG.A5, 1.2, .026, .06, .08);
        break;
      case 'engineStop':
        this._noise(.18, .055, 320, 0, 'lowpass', 0, .8, null, .14);
        this._tone(196, .22, .028, .02, 'triangle', 146, 0, this.sfxBus, .12);
        break;
      case 'collect': {
        // 连续拾穗按五声音阶递增如珠落玉盘
        if (now - this.lastCollectAt > 1.8) this.collectIdx = 0;
        this.lastCollectAt = now;
        const note = COLLECT_SCALE[this.collectIdx++ % COLLECT_SCALE.length];
        this._noise(.09, .18, 1650, 0, 'bandpass', pan, 1.1, null, .10, true);
        this._pluckString(note, .85, .036, .01, pan, 1.0, this.sfxBus);
        break;
      }
      case 'unload':
        // 谷粒倾泻沙沙浪涌 + 敦实木仓回响 + 欢快古筝四音琶音
        this._noise(.58, .18, 1280, 0, 'lowpass', pan, .6, 620, .22);
        this._tone(135, .28, .09, .05, 'sine', 84, pan, this.sfxBus, .18);
        this._guzhengGliss([D_GONG.D4, D_GONG.A4, D_GONG.D5, D_GONG.Fs5], .048, .12, .075, pan, this.sfxBus);
        break;
      case 'refill':
        this._noise(.72, .16, 2800, 0, 'lowpass', 0, .6, 1600, .24);
        this._tone(580, .14, .036, .06, 'sine', 960, -.12, this.sfxBus, .34);
        this._tone(740, .13, .032, .22, 'sine', 1240, .12, this.sfxBus, .34);
        break;
      case 'fertilize':
        this._noise(.24, .13, 620, 0, 'lowpass');
        this._tone(220, .18, .07, 0, 'sine', 110);
        break;
      case 'compost':
        this._noise(.30, .12, 340, 0, 'lowpass');
        this._pluckString(D_GONG.Fs4, 1.8, .048, .10, -.1, .85, this.sfxBus);
        this._pluckString(D_GONG.A4, 2.0, .044, .26, .1, .85, this.sfxBus);
        break;
      case 'cuckoo': {
        const p = pan || ((Math.random() - .5) * .9);
        this._noise(.08, .014, 850, 0, 'bandpass', p, 1.2, null, .42);
        this._tone(698.46, .18, .044, .01, 'sine', 672, p, this.sfxBus, .56);
        this._tone(554.37, .34, .040, .26, 'sine', 536, p, this.sfxBus, .56);
        break;
      }
      case 'cicada':
        this._playCicada(pan || .38);
        break;
      case 'shrike': {
        const base = 2250 + Math.random() * 450;
        const p = pan || ((Math.random() - .5) * 1.1);
        this._tone(base, .11, .020, 0, 'sine', base * 1.26, p, this.sfxBus, .48);
        this._tone(base * 1.12, .15, .018, .16, 'sine', base * .84, p, this.sfxBus, .48);
        this._tone(base * 1.32, .12, .015, .36, 'sine', base * 1.05, p, this.sfxBus, .48);
        break;
      }
      case 'frog': {
        const p = pan || ((Math.random() - .5) * 1.2);
        const f = 205 + Math.random() * 55;
        for (let k = 0; k < 2; k++) {
          this._tone(f, .09, .026, k * .16, 'triangle', f * .76, p, this.sfxBus, .36);
          this._noise(.065, .018, 460, k * .16, 'lowpass', p, .9, null, .24);
        }
        break;
      }
      case 'cricket': {
        const p = pan || ((Math.random() - .5) * 1.3);
        for (let k = 0; k < 3; k++) {
          this._tone(4650 + k * 60, .045, .009, k * .09, 'sine', 4520, p, this.sfxBus, .26);
        }
        break;
      }
      case 'bambooTap':
        this._tone(392, .14, .036 * Math.min(1, mod), 0, 'sine', 355, pan, this.sfxBus, .40);
        this._noise(.045, .024 * Math.min(1, mod), 1150, 0, 'bandpass', pan, 2.0, null, .32);
        break;
      case 'whistle':
        this._tone(1280, .12, .046, 0, 'sine', 1760, 0, this.sfxBus, .42);
        this._tone(1740, .17, .042, .15, 'sine', 1380, 0, this.sfxBus, .42);
        break;
      case 'bark':
        this._noise(.065, .062, 680, 0, 'bandpass', pan, 1.1, null, .22);
        this._tone(335, .09, .048, 0, 'triangle', 510, pan, this.sfxBus, .22);
        this._tone(365, .09, .042, .14, 'triangle', 550, pan, this.sfxBus, .22);
        break;
      case 'pet':
        this._tone(420, .11, .040, 0, 'triangle', 680, 0, this.sfxBus, .28);
        this._pluckString(D_GONG.A5, 1.1, .032, .08, .08, .9, this.sfxBus);
        break;
      case 'coin':
        // 青铜古钱清脆非谐波碰响
        this._tone(2540, .20, .028, 0, 'sine', null, pan, this.sfxBus, .30);
        this._tone(3910, .14, .019, 0, 'sine', null, pan, this.sfxBus, .30);
        this._tone(2790, .22, .026, .065, 'sine', null, pan, this.sfxBus, .32);
        this._tone(5280, .12, .014, .065, 'sine', null, pan, this.sfxBus, .32);
        break;
      case 'drone':
        this._tone(740, .15, .018, 0, 'sine', 980, pan, this.sfxBus, .32);
        break;
      case 'plum':
        this._pluckString(D_GONG.A4, 1.9, .046, 0, -.12, .88, this.sfxBus);
        this._jadeChime(D_GONG.D5, 2.0, .034, .12, .12);
        break;
      case 'distantThunder': {
        // 立体声低沉滚雷：分段低通延迟滚过山谷
        const p = pan || ((Math.random() - .5) * .9);
        const vol = .072 * Math.min(1.25, pitch);
        this._noise(2.2, vol, 82, 0, 'lowpass', p, .8, 52, .52);
        this._noise(1.9, vol * .82, 118, .42, 'lowpass', p * .35, .9, 64, .58);
        this._noise(1.5, vol * .55, 68, 1.05, 'lowpass', -p * .45, .8, 48, .55);
        break;
      }
      case 'timingChime':
        this._pluckString(D_GONG.D5, 1.8, .046, 0, pan - .10, 1.05, this.sfxBus);
        this._jadeChime(D_GONG.A5, 2.2, .034, .10, pan + .12);
        break;
    }
  }

  _ensureTractorNodes() {
    if (this.trkNodes || !this.ctx || !this.noiseBuffer) return this.trkNodes;
    const ctx = this.ctx;
    const engMaster = ctx.createGain();
    engMaster.gain.value = 0;
    engMaster.connect(this.sfxBus || this.master);

    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 210;
    engFilter.Q.value = .7;
    engFilter.connect(engMaster);

    const engOsc1 = ctx.createOscillator();
    engOsc1.type = 'triangle';
    engOsc1.frequency.value = 52;
    const osc1Gain = ctx.createGain();
    osc1Gain.gain.value = .30;
    engOsc1.connect(osc1Gain).connect(engFilter);

    const engOsc2 = ctx.createOscillator();
    engOsc2.type = 'sine';
    engOsc2.frequency.value = 104;
    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = .16;
    const thumpMod = ctx.createGain();
    thumpMod.gain.value = .5;
    engOsc2.connect(osc2Gain).connect(thumpMod).connect(engFilter);

    const clatterSrc = ctx.createBufferSource();
    clatterSrc.buffer = this.noiseBuffer;
    clatterSrc.loop = true;
    const clatterFilter = ctx.createBiquadFilter();
    clatterFilter.type = 'bandpass';
    clatterFilter.frequency.value = 520;
    clatterFilter.Q.value = 1.5;
    const clatterMod = ctx.createGain();
    clatterMod.gain.value = .45;
    const clatterLfo = ctx.createOscillator();
    clatterLfo.type = 'sine';
    clatterLfo.frequency.value = 15;
    const clatterDepth = ctx.createGain();
    clatterDepth.gain.value = .45;
    clatterLfo.connect(clatterDepth).connect(clatterMod.gain);
    const thumpDepth = ctx.createGain();
    thumpDepth.gain.value = .5;
    clatterLfo.connect(thumpDepth).connect(thumpMod.gain);
    const clatterGain = ctx.createGain();
    clatterGain.gain.value = .08;
    clatterSrc.connect(clatterFilter).connect(clatterMod).connect(clatterGain).connect(engMaster);

    const exhaustSrc = ctx.createBufferSource();
    exhaustSrc.buffer = this.noiseBuffer;
    exhaustSrc.loop = true;
    const exhaustFilter = ctx.createBiquadFilter();
    exhaustFilter.type = 'lowpass';
    exhaustFilter.frequency.value = 220;
    const exhaustGain = ctx.createGain();
    exhaustGain.gain.value = .10;
    exhaustSrc.connect(exhaustFilter).connect(exhaustGain).connect(engMaster);

    engOsc1.start();
    engOsc2.start();
    clatterSrc.start();
    clatterLfo.start();
    exhaustSrc.start();

    this.trkNodes = {
      engMaster, engFilter, engOsc1, engOsc2, clatterLfo, clatterGain, exhaustGain,
    };
    return this.trkNodes;
  }

  updateTractorEngine(dt, { active = false, throttle = 0, speed = 0, maxSpeed = 9, working = false } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      if (this.trkNodes) this.trkNodes.engMaster.gain.setTargetAtTime(0, now, .08);
      this.prevHasThrottle = false;
      this.trkRpm = .06;
      this.trkLoad = .20;
      return;
    }

    // 机关木牛车：温润木轮碾土、木轴轻鸣与青铜车铃（取代柴油机锯齿波）
    const speedRatio = Math.min(1, Math.abs(speed) / Math.max(1, maxSpeed));
    const moving = speedRatio > .03;
    const n = this._ensureTractorNodes();
    if (!n) return;
    n.engOsc1.frequency.setTargetAtTime(52 + speedRatio * 24, now, .08);
    n.engOsc2.frequency.setTargetAtTime(104 + speedRatio * 48, now, .08);
    n.clatterLfo.frequency.setTargetAtTime(1.8 + speedRatio * 5.2, now, .08);
    n.engFilter.frequency.setTargetAtTime(160 + speedRatio * 200, now, .08);
    n.clatterGain.gain.setTargetAtTime(moving ? (.04 + speedRatio * .12) : 0, now, .08);
    n.exhaustGain.gain.setTargetAtTime(moving ? (.08 + speedRatio * .18) : .006, now, .08);
    n.engMaster.gain.setTargetAtTime(moving ? (.07 + speedRatio * .11) : .008, now, .08);
    if (moving && now > this.nextCartBell) {
      const notes = [D_GONG.A5, D_GONG.D6, D_GONG.Fs5];
      this.cartBellIdx = (this.cartBellIdx + 1) % notes.length;
      this._jadeChime(notes[this.cartBellIdx], 1.1, .010 + .010 * speedRatio, 0, (Math.random() - .5) * .3);
      this.nextCartBell = now + 2.1 - 1.2 * speedRatio + Math.random() * .35;
    }
    this.prevHasThrottle = Math.abs(throttle) > .05;
  }

  update(dt, time, ctx = {}) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const t = Number.isFinite(time) ? time : now;
    const night = ctx.night || 0;
    const solarStage = ctx.solarStage ?? 0;
    const preRain = Boolean(ctx.preRain);
    const cloud = Number(ctx.cloudiness) || 0;
    const windUrgency = (preRain || cloud > .58) && this.weather !== 'rain' ? Math.max(preRain ? 1 : 0, (cloud - .58) / .38) : 0;

    const rain = this.weather === 'rain' ? 1 : 0;
    const dusk = Math.max(0, Math.min(1, (night - .38) / .14));
    const weights = this.musicWeights;
    weights.rain = rain;
    weights.night = (1 - rain) * dusk;
    weights.preRain = (1 - rain) * (1 - dusk) * windUrgency;
    weights.day = Math.max(0, 1 - weights.rain - weights.night - weights.preRain);
    const workTarget = this.workingTool ? this.workingIntensity : 0;
    this.workLevel += (workTarget - this.workLevel) * (1 - Math.exp(-Math.max(0, dt) / 1.5));
    this._applyMusicMix(now, false);

    // 1. 双层立体呼吸麦浪风声（雨前风起云涌时自然抬升）
    const gust = .5 + .5 * Math.sin(t * (.21 + windUrgency * .18));
    this.windGain.gain.setTargetAtTime(.075 + .038 * gust + .042 * windUrgency, now, .6);
    this.windFilter.frequency.setTargetAtTime(290 + 130 * Math.sin(t * .11) + 160 * windUrgency, now, .7);
    this.breezeGain.gain.setTargetAtTime((this.weather === 'rain' ? .008 : .014 + .016 * gust + .012 * windUrgency), now, .6);

    // 2. 溪畔水车空间声音与竹筒轻叩
    if (this.streamGain) {
      this.streamGain.gain.setTargetAtTime(this.streamTarget.gain, now, .35);
      if (this.streamPanner) this.streamPanner.pan.setTargetAtTime(this.streamTarget.pan, now, .25);
      if (this.streamTarget.gain > .02 && now > this.nextWheelTap) {
        this.play('bambooTap', this.streamTarget.gain / .10, this.streamTarget.pan);
        this.nextWheelTap = now + 4.5 + Math.random() * 2.5;
      }
    }

    // 3. 白天树梢鸣鸟（三候「反舌无声」后静栖，雨前林禽先静）与夏蝉初鸣
    if (now > this.nextBird && this.weather !== 'rain' && !preRain && night < .42 && solarStage < 3) {
      this.play('shrike');
      this.nextBird = now + 8 + Math.random() * 12;
    }
    if (now > this.nextCicada && this.weather !== 'rain' && !preRain && night < .35 && solarStage >= 1) {
      this.play('cicada', 1, (Math.random() - .5) * .9);
      this.onCicada?.();
      this.nextCicada = now + 18 + Math.random() * 18;
    }

    // 4. 夏夜草间虫吟与蛙声
    if (now > this.nextCricket && night > .48 && this.weather !== 'rain') {
      this.play('cricket');
      this.nextCricket = now + 3.2 + Math.random() * 5.0;
    }
    if (now > this.nextFrog && night > .52 && this.weather !== 'rain') {
      this.play('frog');
      this.nextFrog = now + 5.5 + Math.random() * 6.5;
    }

    // 5. 四境动态《芒种岁时组曲》调度
    if (!this.stems || this.musicMode === 'synth') {
      if (this.nextNote === Infinity) this.nextNote = now + .6;
      if (now > this.nextNote) {
      const musicMode = this.weather === 'rain' ? 'rain'
        : preRain ? 'preRain'
        : night > .48 ? 'night'
        : 'day';
      const dur = this._playPhrase(musicMode);
      this.nextNote = now + dur;
      }
    }
  }
}

if (typeof globalThis !== 'undefined') globalThis.__fengheGardenAudio = GardenAudio;
