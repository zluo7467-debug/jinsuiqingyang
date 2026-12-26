// 宋韵手绘淡彩 SVG 图标库 · 适配宣纸手绘风 HUD、风物手作与二十四节气物候圆章
// 设色：暖墨褐 #3a3026 · 麦金 #e3b554/#c48a2c · 石青竹绿 #3b6e5c/#6ea37a · 朱砂 #c04a38 · 泉蓝 #4c96a8 · 杉木 #9c6b3b · 宣白 #fbf6ea

const INK = '#3a3026';

const ICONS = {
  // === 农具与田作核心 ===
  wheat: `
    <path d="M9.5 21.5C11 16 13.5 9.5 16.5 3" stroke="#9c6b3b" stroke-width="1.5"/>
    <ellipse cx="9.2" cy="14.5" rx="3.1" ry="1.5" transform="rotate(-32 9.2 14.5)" fill="#e3b554" stroke="${INK}" stroke-width="1.1"/>
    <ellipse cx="11.4" cy="9.6" rx="2.9" ry="1.4" transform="rotate(-32 11.4 9.6)" fill="#ecc66c" stroke="${INK}" stroke-width="1.1"/>
    <ellipse cx="14.2" cy="15.2" rx="3.1" ry="1.5" transform="rotate(24 14.2 15.2)" fill="#d49a38" stroke="${INK}" stroke-width="1.1"/>
    <ellipse cx="15.9" cy="10.4" rx="2.8" ry="1.4" transform="rotate(24 15.9 10.4)" fill="#e3b554" stroke="${INK}" stroke-width="1.1"/>
    <ellipse cx="15.8" cy="5.4" rx="2.3" ry="1.2" transform="rotate(-12 15.8 5.4)" fill="#f3d689" stroke="${INK}" stroke-width="1.05"/>
    <path d="M5 18.5c1.8-1 3.4-.9 4.7-.1" stroke="#6ea37a" stroke-width="1.4"/>`,

  sickle: `
    <path d="M11.8 11.8C6.6 7.4 8.8 2.4 16.2 3.2c3.5.4 5.2 3.1 4.4 6.1-.8 3-4.1 4.6-8.8 2.5Z" fill="#dce5e2" stroke="${INK}" stroke-width="1.2"/>
    <path d="M12.2 10.4C9.5 7.4 11.1 4.8 15.6 5c2.2.1 3.3 1.5 2.8 3.2-.5 1.7-2.6 2.9-6.2 2.2Z" fill="#f7fbfa"/>
    <path d="M12.4 11.6 6.2 19.6c-.7.9-2 .9-2.7.2-.7-.7-.6-1.9.2-2.6l6.7-7.1Z" fill="#9c6b3b" stroke="${INK}" stroke-width="1.2"/>
    <path d="M9.6 12.2l2.6 2.1" stroke="#c64e3b" stroke-width="1.8"/>`,

  seed: `
    <path d="M4 20.5c2.5-2 13.5-2 16 0" fill="#b79163" stroke="${INK}" stroke-width="1.2"/>
    <path d="M12 19.5V11" stroke="#3b6e5c" stroke-width="1.6"/>
    <path d="M12 15.2C6.4 15.4 4.2 11.2 4.8 8.2c4.4-.5 7.5 2.1 7.2 7Z" fill="#6ea37a" stroke="${INK}" stroke-width="1.15"/>
    <path d="M12 12.5C12.2 6.8 16.2 4.2 19.6 4.8c.2 4.6-2.4 7.8-7.6 7.7Z" fill="#99c487" stroke="${INK}" stroke-width="1.15"/>
    <circle cx="17.8" cy="16.5" r="1.4" fill="#e3b554" stroke="${INK}" stroke-width=".9"/>`,

  water: `
    <path d="M5.5 10.5h9.5v8.5a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5v-8.5Z" fill="#5da6b8" stroke="${INK}" stroke-width="1.2"/>
    <path d="M6.5 14h7.5v5.5H6.5Z" fill="#8fd0df"/>
    <path d="M7.8 10.5V7.8a2.5 2.5 0 0 1 5 0v2.7" stroke="#9c6b3b" stroke-width="1.5" fill="none"/>
    <path d="M15 13l4.2-4.6 1.6 1.2-3.6 6.4" fill="#4c96a8" stroke="${INK}" stroke-width="1.15"/>
    <path d="M5.5 12H3.6a1.4 1.4 0 0 0 0 2.8h1.9" stroke="#3b6e5c" stroke-width="1.4" fill="none"/>
    <circle cx="20.4" cy="14.5" r="1.2" fill="#7fd0e6"/>
    <circle cx="19.3" cy="17.8" r="1" fill="#4c96a8"/>`,

  soil: `
    <path d="M3 19.5c3-2.8 6.5-1.4 9.2-2.2 3-.9 6.2-.5 8.8 2.2v1H3Z" fill="#8f6842" stroke="${INK}" stroke-width="1.15"/>
    <path d="M12 17V9.5" stroke="#3b6e5c" stroke-width="1.5"/>
    <path d="M12 13C7.2 13 5.2 9.4 6 6.8c4.2-.2 6.4 2.2 6 6.2Z" fill="#72a878" stroke="${INK}" stroke-width="1.1"/>
    <path d="M12 10.8C12 6.4 15.2 4.2 18.6 5c0 4-2.5 6.2-6.6 5.8Z" fill="#a2cc8c" stroke="${INK}" stroke-width="1.1"/>`,

  sprout: `
    <path d="M12 21.5V10.5" stroke="#3b6e5c" stroke-width="1.6"/>
    <path d="M12 15.2C5.8 15.4 3.4 10.4 4.4 6.6c5.4.2 8.2 3.4 7.6 8.6Z" fill="#6ea37a" stroke="${INK}" stroke-width="1.15"/>
    <path d="M12 11.8C12.2 6.2 16 3.4 20 4.2c-.2 5.2-3 8.1-8 7.6Z" fill="#a5cf8a" stroke="${INK}" stroke-width="1.15"/>
    <path d="M6.5 21.5h11" stroke="#4c96a8" stroke-width="1.4"/>`,

  // === 天象与时辰 ===
  sun: `
    <circle cx="12" cy="12" r="4.6" fill="#f0c15a" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="11" cy="11" r="1.8" fill="#fff2c2"/>
    <path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M5.2 18.8l1.7-1.7M17.1 6.9l1.7-1.7" stroke="#c48a2c" stroke-width="1.6"/>`,

  rain: `
    <path d="M6.5 14.2a4.3 4.3 0 1 1 1.7-8.2 4.8 4.8 0 0 1 8.8 1.9 3.2 3.2 0 1 1 .8 6.3H6.5Z" fill="#cfe0e3" stroke="${INK}" stroke-width="1.2"/>
    <path d="M8 17.2l-1 3.3M12.5 17.2l-1 3.3M17 17.2l-1 3.3" stroke="#3f8ba1" stroke-width="1.7"/>`,

  cloud: `
    <circle cx="16.5" cy="8.5" r="3.1" fill="#ecc062" stroke="${INK}" stroke-width="1"/>
    <path d="M5.8 17.2a4.3 4.3 0 1 1 1.7-8.2 4.8 4.8 0 0 1 8.8 1.9 3.2 3.2 0 1 1 .8 6.3H5.8Z" fill="#e9efe8" stroke="${INK}" stroke-width="1.2"/>`,

  moon: `
    <path d="M19.4 14.6A8 8 0 0 1 9.4 4.6a8 8 0 1 0 10 10Z" fill="#f0d27a" stroke="${INK}" stroke-width="1.2"/>
    <path d="M17.2 5.2l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6Z" fill="#e3b554"/>`,

  sunset: `
    <path d="M6.5 16.5a5.5 5.5 0 0 1 11 0Z" fill="#e88a58" stroke="${INK}" stroke-width="1.2"/>
    <path d="M12 4.5v2.4M5.4 8.2l1.6 1.6M18.6 8.2l-1.6 1.6" stroke="#c48a2c" stroke-width="1.5"/>
    <path d="M2.5 16.5h19" stroke="#3b6e5c" stroke-width="1.5"/>
    <path d="M5 19.8h14" stroke="#c48a2c" stroke-width="1.4"/>`,

  wind: `
    <path d="M3 8.5h10.5c2.6 0 2.6-3.8 0-3.8-1.3 0-2 .8-2 1.8" stroke="#3b6e5c" stroke-width="1.65" fill="none"/>
    <path d="M3 12.5h14.8c2.8 0 2.8-3.8.2-3.8" stroke="#5c9b87" stroke-width="1.65" fill="none"/>
    <path d="M4.5 16.5h9.5c2.8 0 2.8 3.6.2 3.6-1.2 0-1.9-.7-1.9-1.7" stroke="#c48a2c" stroke-width="1.55" fill="none"/>`,

  // === 侧边栏与建筑设施 ===
  book: `
    <path d="M4 4.5h15.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" fill="#f6ecd6" stroke="${INK}" stroke-width="1.2"/>
    <path d="M4 4.5h3.6v15H4a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" fill="#3b6e5c" stroke="${INK}" stroke-width="1.15"/>
    <path d="M3 8h4.6M3 12h4.6M3 16h4.6" stroke="#fbf6ea" stroke-width="1.1"/>
    <rect x="11" y="7.2" width="5.8" height="4.4" rx=".8" fill="#c64e3b" opacity=".88"/>
    <path d="M11 14.5h6M11 17h4.2" stroke="#8f7d60" stroke-width="1.2"/>`,

  barn: `
    <path d="M2.5 11.2 12 4l9.5 7.2H2.5Z" fill="#3b6e5c" stroke="${INK}" stroke-width="1.2"/>
    <path d="M5 11.2h14v9.3H5Z" fill="#f4ead3" stroke="${INK}" stroke-width="1.2"/>
    <rect x="9.3" y="13.5" width="5.4" height="7" rx=".6" fill="#9c6b3b" stroke="${INK}" stroke-width="1.1"/>
    <circle cx="12" cy="8.4" r="1.2" fill="#e3b554"/>`,

  basket: `
    <path d="M4.2 10h15.6l-1.9 9.5a1.2 1.2 0 0 1-1.2 1H7.3a1.2 1.2 0 0 1-1.2-1L4.2 10Z" fill="#deb871" stroke="${INK}" stroke-width="1.2"/>
    <path d="M7.5 10l2.6-5.5M16.5 10l-2.6-5.5" stroke="#9c6b3b" stroke-width="1.5"/>
    <path d="M5 14h14M9.2 10l.6 10.2M14.8 10l-.6 10.2" stroke="#9c6b3b" stroke-width="1.1"/>
    <path d="M3.2 10h17.6" stroke="${INK}" stroke-width="1.35"/>`,

  leaf: `
    <path d="M4.8 19.2C2.2 11.2 9.4 4.2 19.6 4.8c.6 10.4-6.2 16.8-14.8 14.4Z" fill="#6ea37a" stroke="${INK}" stroke-width="1.2"/>
    <path d="M4.8 19.2C8.5 13.8 13.2 9.5 19 5.5" stroke="#fbf6ea" stroke-width="1.3"/>
    <path d="M9.5 14.2 8.2 10.6M13.2 10.8 11.8 8" stroke="#fbf6ea" stroke-width="1.1"/>`,

  spark: `
    <path d="M12 2.8 14.3 9.4 21 11.8l-6.7 2.4L12 20.8l-2.3-6.6L3 11.8l6.7-2.4L12 2.8Z" fill="#e8b84e" stroke="${INK}" stroke-width="1.15"/>
    <circle cx="12" cy="11.8" r="2" fill="#fff5d1"/>`,

  heart: `
    <path d="M12 20s-6.8-4.2-8.6-8.4C2 8.4 4.2 5.4 7.3 5.4c1.9 0 3.6 1.1 4.7 2.8 1.1-1.7 2.8-2.8 4.7-2.8 3.1 0 5.3 3 3.9 6.2C18.8 15.8 12 20 12 20Z" fill="#d4634e" stroke="${INK}" stroke-width="1.2"/>
    <path d="M6.8 8.8c.4-1 1.4-1.5 2.4-1.3" stroke="#fff2eb" stroke-width="1.3"/>`,

  // === 载具、摄影、罗盘与系统 ===
  tractor: `
    <path d="M4.6 13.4V8.6h9.6v4.8H4.6Z" fill="#a9783f" stroke="${INK}" stroke-width="1.2"/>
    <path d="M4.6 10.9h9.6" stroke="${INK}" stroke-width=".8" opacity=".55"/>
    <path d="M5.2 8.6V3.6" stroke="${INK}" stroke-width="1.1"/>
    <path d="M5.2 3.8h3.4l-1 1.5 1 1.5H5.2Z" fill="#2f4a66" stroke="${INK}" stroke-width=".8"/>
    <circle cx="9.4" cy="11" r="1.5" fill="#b08a45" stroke="${INK}" stroke-width=".7" stroke-dasharray="1.1 .7"/>
    <path d="M14.2 12.6c.4-2.6 1.6-4.2 3.4-4.6l.5-2.4 1 2.2c1.5.3 2.6 1.6 2.9 3.4l-1.9 1.2-.4 1.6h-5.5Z" fill="#b08a45" stroke="${INK}" stroke-width="1.1"/>
    <path d="M18.6 5.6c.9-.9 2.2-1.1 3.2-.5" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linecap="round"/>
    <circle cx="7.2" cy="16.6" r="4" fill="#c79a62" stroke="${INK}" stroke-width="1.2"/>
    <path d="M7.2 12.6v8M3.2 16.6h8M4.4 13.8l5.6 5.6M10 13.8l-5.6 5.6" stroke="${INK}" stroke-width=".7" opacity=".7"/>
    <circle cx="7.2" cy="16.6" r="1.3" fill="#b08a45" stroke="${INK}" stroke-width=".8"/>
    <circle cx="18" cy="17.8" r="2.6" fill="#c79a62" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="18" cy="17.8" r=".9" fill="#b08a45" stroke="${INK}" stroke-width=".7"/>`,

  compass: `
    <circle cx="12" cy="12" r="9.2" fill="#f7eed9" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="7" fill="none" stroke="#c48a2c" stroke-width=".85" stroke-dasharray="2 2"/>
    <path d="M15.8 8.2 13.3 13.3 8.2 15.8l2.5-5.1 5.1-2.5Z" fill="#c64e3b" stroke="${INK}" stroke-width="1"/>
    <circle cx="12" cy="12" r="1.2" fill="#fbf6ea"/>`,

  camera: `
    <path d="M3.5 7.5h3.6l1.7-2.6h6.4l1.7 2.6h3.6a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" fill="#6b8f80" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="13.2" r="4" fill="#fbf6ea" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="13.2" r="2.1" fill="#3b6e5c"/>
    <circle cx="17.5" cy="10.2" r=".9" fill="#e3b554"/>`,

  settings: `
    <path d="M9.6 3.5h4.8l.9 2.6 2.5 1 1.7 4.2-1.7 4.2-2.5 1-.9 2.6H9.6l-.9-2.6-2.5-1-1.7-4.2 1.7-4.2 2.5-1 .9-2.6Z" fill="#d8cbb2" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="11.3" r="3" fill="#fbf6ea" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="11.3" r="1.2" fill="#3b6e5c"/>`,

  walk: `
    <circle cx="13.5" cy="4.6" r="2" fill="#e3b554" stroke="${INK}" stroke-width="1.15"/>
    <path d="M12.2 8.2 9.5 13l-3.8 1.8M9.5 13l4.2 2 2.4 5.5M9.5 13 7.2 20.5M12.2 8.2l4.4 3.2h3.4" stroke="${INK}" stroke-width="1.65" fill="none"/>`,

  sound: `
    <path d="M11 4.8 5.8 9.2H3v5.6h2.8L11 19.2V4.8Z" fill="#6ea37a" stroke="${INK}" stroke-width="1.2"/>
    <path d="M14.5 8.5c2.2 1.8 2.2 5.2 0 7M17.5 6c3.6 3.2 3.6 8.8 0 12" stroke="#3b6e5c" stroke-width="1.6" fill="none"/>`,

  'sound-off': `
    <path d="M11 4.8 5.8 9.2H3v5.6h2.8L11 19.2V4.8Z" fill="#c7beaa" stroke="${INK}" stroke-width="1.2"/>
    <path d="m15.2 9.2 5.6 5.6M20.8 9.2l-5.6 5.6" stroke="#c64e3b" stroke-width="1.75"/>`,

  close: `<path d="m6.5 6.5 11 11M17.5 6.5l-11 11" stroke="${INK}" stroke-width="1.9"/>`,
  check: `<circle cx="12" cy="12" r="9" fill="#3b6e5c" stroke="${INK}" stroke-width="1.1"/><path d="m7.8 12.2 2.8 2.9 5.8-6" stroke="#fffaf0" stroke-width="1.9" fill="none"/>`,
  download: `<path d="M12 3.5v11.5m-4.2-4.2L12 15l4.2-4.2" stroke="#3b6e5c" stroke-width="1.8" fill="none"/><path d="M4 16.5v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" stroke="${INK}" stroke-width="1.5" fill="none"/>`,
  cycle: `<path d="M4 10.5a8.2 8.2 0 0 1 13.8-5l2.2 2.2M20 3.5v4.2h-4.2" stroke="#3b6e5c" stroke-width="1.65" fill="none"/><path d="M20 13.5a8.2 8.2 0 0 1-13.8 5L4 16.3M4 20.5v-4.2h4.2" stroke="#c48a2c" stroke-width="1.65" fill="none"/>`,

  // === 六款风物手作专属设色图标 ===
  'craft-grain': `
    <ellipse cx="12" cy="14.5" rx="9" ry="5.5" fill="#d8b473" stroke="${INK}" stroke-width="1.2"/>
    <ellipse cx="12" cy="13.6" rx="6.6" ry="3.7" fill="#ecc058" stroke="#9c6b3b" stroke-width=".9"/>
    <path d="M7.5 13.4c1.5-2.2 7.5-2.2 9 0" fill="#f6d884"/>
    <circle cx="9.8" cy="13.2" r=".9" fill="#b77b24"/><circle cx="12.2" cy="12.5" r=".9" fill="#b77b24"/><circle cx="14.4" cy="13.5" r=".9" fill="#b77b24"/>
    <path d="M12 4.2v2.4M7.8 5.8l1.2 1.8M16.2 5.8 15 7.6" stroke="#c48a2c" stroke-width="1.4"/>`,

  'craft-tea': `
    <path d="M5 10.5h12.5v4.5a5.5 5.5 0 0 1-5.5 5.5h-1.5A5.5 5.5 0 0 1 5 15v-4.5Z" fill="#6b9f8d" stroke="${INK}" stroke-width="1.2"/>
    <ellipse cx="11.25" cy="10.5" rx="6.25" ry="2.1" fill="#c7d89c" stroke="${INK}" stroke-width="1.1"/>
    <path d="M17.5 11.8h1.5a2 2 0 0 1 0 4h-1.7" stroke="${INK}" stroke-width="1.2" fill="none"/>
    <path d="M9.5 6.8c-.6-1.2.8-2.2.2-3.4M13.2 6.8c-.6-1.2.8-2.2.2-3.4" stroke="#8fa69b" stroke-width="1.3" fill="none"/>`,

  'craft-plum': `
    <path d="M12 5.5c.8 2.2 2.4 3.4 4.5 3.6" stroke="#6d4f32" stroke-width="1.3" fill="none"/>
    <path d="M12.2 6C13.8 3.6 17 3.2 19 4.5c-1.1 2.2-3.8 3.2-6.8 1.5Z" fill="#6ea37a" stroke="${INK}" stroke-width="1"/>
    <circle cx="9.2" cy="14.5" r="4.6" fill="#7cb16a" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="7.8" cy="13" r="1.3" fill="#c7e6a8"/>
    <circle cx="15.4" cy="15.8" r="4.2" fill="#9bc472" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="14.2" cy="14.4" r="1.1" fill="#dcf0bd"/>`,

  'craft-pastry': `
    <rect x="4" y="10.5" width="16" height="9" rx="2.2" fill="#8f4335" stroke="${INK}" stroke-width="1.2"/>
    <rect x="6" y="12.2" width="12" height="5.4" rx="1.2" fill="#f7eed8"/>
    <circle cx="9.4" cy="14.9" r="2" fill="#e5ba61" stroke="#9c6b3b" stroke-width=".9"/>
    <circle cx="14.6" cy="14.9" r="2" fill="#89b884" stroke="#3b6e5c" stroke-width=".9"/>
    <path d="M7.5 8.2c1.2-2.2 7.8-2.2 9 0" stroke="#c48a2c" stroke-width="1.4" fill="none"/>`,

  'craft-plumbox': `
    <rect x="4.5" y="9" width="15" height="11.2" rx="1.8" fill="#f3e6ca" stroke="${INK}" stroke-width="1.2"/>
    <rect x="3.5" y="7" width="17" height="3.2" rx="1" fill="#3b6e5c" stroke="${INK}" stroke-width="1.15"/>
    <path d="M12 7v13.2" stroke="#c64e3b" stroke-width="2.2"/>
    <path d="M12 7C9.6 3.8 6.8 4.6 8 7M12 7c2.4-3.2 5.2-2.4 4 0" fill="#c64e3b" stroke="${INK}" stroke-width=".95"/>`,

  'craft-banquet': `
    <path d="M5.5 11.2h13v9.2H5.5Z" fill="#b94836" stroke="${INK}" stroke-width="1.2"/>
    <path d="M5.5 14.4h13M5.5 17.5h13" stroke="#e3b554" stroke-width="1.25"/>
    <path d="M7.5 11.2V7.2a4.5 4.5 0 0 1 9 0v4" stroke="#7d522c" stroke-width="1.6" fill="none"/>
    <rect x="9.5" y="9.4" width="5" height="2" rx=".7" fill="#e3b554" stroke="${INK}" stroke-width=".9"/>`,

  // === v2.9.3 新增：通宝、阿禾、听雨铃、无人机、月门、荷汀 ===
  coin: `
    <circle cx="12" cy="12" r="8.8" fill="#e3b554" stroke="${INK}" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="6.4" fill="#f0cd75" stroke="#b07a22" stroke-width=".9"/>
    <rect x="9.3" y="9.3" width="5.4" height="5.4" rx=".6" fill="#fbf6ea" stroke="${INK}" stroke-width="1.15"/>`,

  dog: `
    <path d="M6.2 10.2 4.5 6.8c-.4-.8.5-1.6 1.3-1.2l3 1.6" fill="#c78b43" stroke="${INK}" stroke-width="1.15"/>
    <path d="M17.8 10.2 19.5 6.8c.4-.8-.5-1.6-1.3-1.2l-3 1.6" fill="#c78b43" stroke="${INK}" stroke-width="1.15"/>
    <circle cx="12" cy="12.5" r="6.2" fill="#e2ae62" stroke="${INK}" stroke-width="1.2"/>
    <ellipse cx="12" cy="14.6" rx="3.4" ry="2.4" fill="#fbf2de"/>
    <circle cx="9.6" cy="11.4" r="1" fill="${INK}"/>
    <circle cx="14.4" cy="11.4" r="1" fill="${INK}"/>
    <ellipse cx="12" cy="13.8" rx="1.3" ry=".9" fill="${INK}"/>
    <path d="M7.2 17.6c1.5 1.1 8.1 1.1 9.6 0" stroke="#c64e3b" stroke-width="2" fill="none"/>`,

  bell: `
    <path d="M12 3.2v2.2" stroke="#9c6b3b" stroke-width="1.6"/>
    <path d="M12 5.4c-3.4 0-5.4 2.4-5.8 6.4l-.8 3.6h13.2l-.8-3.6c-.4-4-2.4-6.4-5.8-6.4Z" fill="#5d9480" stroke="${INK}" stroke-width="1.2"/>
    <path d="M6.4 13.4h11.2" stroke="#e3b554" stroke-width="1.3"/>
    <circle cx="12" cy="17.2" r="1.7" fill="#c64e3b" stroke="${INK}" stroke-width="1"/>
    <path d="M12 18.9v2.6" stroke="#c64e3b" stroke-width="1.5"/>
    <path d="M3.6 9.6c-.8 1.2-.8 2.8 0 4M20.4 9.6c.8 1.2.8 2.8 0 4" stroke="#4c96a8" stroke-width="1.3" fill="none"/>`,

  drone: `
    <path d="M6 7.5 18 16.5M18 7.5 6 16.5" stroke="${INK}" stroke-width="1.45"/>
    <rect x="8.8" y="9.4" width="6.4" height="5.2" rx="1.5" fill="#3b6e5c" stroke="${INK}" stroke-width="1.15"/>
    <circle cx="12" cy="12" r="1.2" fill="#f0c869"/>
    <ellipse cx="5.5" cy="7.2" rx="3.3" ry="1.2" fill="#8fd0df" stroke="${INK}" stroke-width=".95"/>
    <ellipse cx="18.5" cy="7.2" rx="3.3" ry="1.2" fill="#8fd0df" stroke="${INK}" stroke-width=".95"/>
    <ellipse cx="5.5" cy="16.8" rx="3.3" ry="1.2" fill="#8fd0df" stroke="${INK}" stroke-width=".95"/>
    <ellipse cx="18.5" cy="16.8" rx="3.3" ry="1.2" fill="#8fd0df" stroke="${INK}" stroke-width=".95"/>`,

  moongate: `
    <rect x="3.5" y="5" width="17" height="15.5" rx="1.6" fill="#efe6cf" stroke="${INK}" stroke-width="1.2"/>
    <path d="M2.5 5.4h19" stroke="#3b6e5c" stroke-width="2.2"/>
    <circle cx="12" cy="13.5" r="5.2" fill="#d8e8dd" stroke="${INK}" stroke-width="1.15"/>
    <path d="M9.5 18.2V12.5M14.5 18.2V11.2M9.5 14l-2-1.5M14.5 13l2-1.4" stroke="#3b6e5c" stroke-width="1.2" fill="none"/>`,

  lotus: `
    <ellipse cx="12" cy="17.8" rx="8.8" ry="3" fill="#6ea37a" stroke="${INK}" stroke-width="1.15"/>
    <path d="M12 6.5c2.2 2.4 2.8 5.8 0 9.2-2.8-3.4-2.2-6.8 0-9.2Z" fill="#e98a7c" stroke="${INK}" stroke-width="1.1"/>
    <path d="M12 15.6C8.5 14.8 6.4 12.2 6.8 9.2c2.8.8 4.6 3.1 5.2 6.4Z" fill="#f3b0a4" stroke="${INK}" stroke-width="1.1"/>
    <path d="M12 15.6c3.5-.8 5.6-3.4 5.2-6.4-2.8.8-4.6 3.1-5.2 6.4Z" fill="#f3b0a4" stroke="${INK}" stroke-width="1.1"/>`,
};

export function icon(name) {
  const body = ICONS[name] || ICONS.leaf;
  return `<svg class="song-ic" viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(.65 .65)" opacity=".15" fill="#9c7a48" stroke="none">${body}</g>${body}</svg>`;
}

// === 二十四节气·五段物候宋韵圆章（用于《岁时风物帖》候应卡片） ===
const PHENOLOGY_MEDALLIONS = {
  'xiaoman-tail': {
    bg: '#f4edd3', ring: '#c48a2c',
    art: `
      <circle cx="44" cy="20" r="7" fill="#ecc15a"/>
      <path d="M10 44c10-6 20-8 44-3v14H10Z" fill="#9bc084"/>
      <path d="M10 49c14-5 28-4 44 2v7H10Z" fill="#deb04d"/>
      <path d="M22 46c1-9 4-16 8-22M32 47c1-8 3-15 6-20M42 48c0-7 2-12 4-17" stroke="#8f6327" stroke-width="1.6"/>
      <ellipse cx="29" cy="28" rx="3.4" ry="1.6" transform="rotate(-24 29 28)" fill="#f0ca6b"/>
      <ellipse cx="38" cy="31" rx="3.2" ry="1.5" transform="rotate(-20 38 31)" fill="#f0ca6b"/>`,
  },
  'mangzhong-1': {
    bg: '#eef2df', ring: '#5d8d72',
    art: `
      <path d="M12 46c12-12 24-18 40-20" stroke="#7d5932" stroke-width="2" fill="none"/>
      <path d="M22 39c-5-2-8-6-7-10 5 0 9 3 7 10Z" fill="#6ea37a"/>
      <path d="M40 28c4-5 9-6 12-4-2 5-7 7-12 4Z" fill="#89ba7e"/>
      <ellipse cx="33" cy="30" rx="6.5" ry="2.8" transform="rotate(-18 33 30)" fill="#4d8f5d" stroke="${INK}" stroke-width="1.1"/>
      <circle cx="26.5" cy="28.5" r="2.6" fill="#6ab06e" stroke="${INK}" stroke-width="1"/>
      <path d="M25 27 21 21M26.5 26 24.5 19.5M28 31l-4 5 2 3M35 31l3 6" stroke="#365f50" stroke-width="1.3" fill="none"/>`,
  },
  'mangzhong-2': {
    bg: '#e6f0ec', ring: '#3b6e5c',
    art: `
      <path d="M10 42c14-3 28-8 44-16" stroke="#7a5430" stroke-width="2" fill="none"/>
      <ellipse cx="30" cy="31" rx="8.5" ry="5.5" transform="rotate(-12 30 31)" fill="#637b73" stroke="${INK}" stroke-width="1.1"/>
      <circle cx="38" cy="25.5" r="4.2" fill="#4f665f" stroke="${INK}" stroke-width="1.1"/>
      <path d="M41.8 25l5 1.4-4.5 1.8Z" fill="#d9a441"/>
      <circle cx="39" cy="24.8" r=".9" fill="#fbf6ea"/>
      <path d="M22 33 13 38 19 36Z" fill="#3c524b"/>
      <path d="M45 18c2.2 1 3.2 2.4 3.2 4M48 16c3 1.4 4.2 3.2 4.2 5.4" stroke="#c64e3b" stroke-width="1.3" fill="none"/>`,
  },
  'mangzhong-3': {
    bg: '#e5efe9', ring: '#4c8270',
    art: `
      <path d="M10 42h44v14H10Z" fill="#a8d1d6"/>
      <path d="M14 45h12M32 48h16M20 51h14" stroke="#fbf6ea" stroke-width="1.2" opacity=".75"/>
      <path d="M22 44V26M22 36c-5-2-7-6-6-10M22 34c5-2 7-6 6-10" stroke="#3b6e5c" stroke-width="1.8" fill="none"/>
      <path d="M36 45V24M36 35c-5-2-7-6-6-10M36 33c5-2 7-6 6-10" stroke="#538f6e" stroke-width="1.8" fill="none"/>
      <path d="M47 44V30M47 37c-4-2-5-5-4-8" stroke="#6ea37a" stroke-width="1.6" fill="none"/>`,
  },
  'xiazhi-eve': {
    bg: '#f5ebd6', ring: '#c64e3b',
    art: `
      <circle cx="32" cy="25" r="9.5" fill="#e69658"/>
      <path d="M10 42c10-6 22-7 44-1v15H10Z" fill="#d9a441"/>
      <path d="M18 39 32 29l14 10Z" fill="#3b6e5c" stroke="${INK}" stroke-width="1.1"/>
      <rect x="23" y="39" width="18" height="10" fill="#fbf6ea" stroke="${INK}" stroke-width="1.1"/>
      <circle cx="17" cy="22" r="1.8" fill="#f7e28a"/>
      <circle cx="48" cy="21" r="1.5" fill="#f7e28a"/>
      <circle cx="45" cy="30" r="1.2" fill="#f7e28a"/>`,
  },
};

export function phenologyMedallion(stageId) {
  const m = PHENOLOGY_MEDALLIONS[stageId] || PHENOLOGY_MEDALLIONS['mangzhong-1'];
  return `<svg class="phenology-medallion" viewBox="0 0 64 64" aria-hidden="true">
    <defs><clipPath id="pm-clip-${stageId}"><path d="M5 32 Q6 7 32 5 Q58 6 59 32 Q58 58 32 59 Q6 58 5 32 Z"/></clipPath></defs>
    <path d="M2.5 32 Q4 3.5 32 2.5 Q60.5 4 61.5 32 Q60 60.5 32 61.5 Q3.5 60 2.5 32 Z" fill="${m.bg}" stroke="${m.ring}" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M4.2 31 Q5.5 6 33 4.8 Q59 6.5 59.8 33 Q58.5 59.2 31 59.8 Q5.2 58 4.2 31 Z" fill="none" stroke="${INK}" stroke-width="0.75" stroke-dasharray="4 3" opacity=".48"/>
    <g clip-path="url(#pm-clip-${stageId})">${m.art}</g>
  </svg>`;
}
