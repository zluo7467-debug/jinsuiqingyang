import { FIELD_DEFS, STATIONS, BASE_HUB_BOUNDS, fieldAt, renderTiles } from './map.js';
import { GARDEN_CATALOG, gardenLevel } from './rules.js';

/**
 * 吉卜力绘本水彩风微缩舆图 (Ghibli Watercolor Circular Minimap)
 * - 温润水彩草绿与浅土肌理底纹、手绘田埂小路、蔚蓝水波溪渠荷塘
 * - 实时金黄麦浪 / 翠绿秧田 / 翻耕褐土水彩笔触
 * - 微缩青瓦屋顶与木质黄铜罗盘边框
 */
export function createCircularMinimap({ canvas, zoneEl, zoomBtn, onSetWaypoint, onClearWaypoint, roadSegments = null, vistaPaddies = [] }) {
  const ctx = canvas.getContext('2d');
  let rangeMetres = 52;
  const tiles = renderTiles();
  const gardenItems = Object.values(GARDEN_CATALOG);
  let gardenMarkers = [];

  // 预绘制一次手绘水彩纸底纹，保持零运行时开销
  const paperCanvas = document.createElement('canvas');
  paperCanvas.width = 256;
  paperCanvas.height = 256;
  const pctx = paperCanvas.getContext('2d');
  if (pctx) {
    const grad = pctx.createRadialGradient(128, 128, 18, 128, 128, 132);
    grad.addColorStop(0, '#eef1dc');
    grad.addColorStop(.55, '#dce5bd');
    grad.addColorStop(1, '#c5d69f');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, 256, 256);
    // 柔和晕染水彩斑块与纸张颗粒
    const blotches = [
      [62, 74, 48, 'rgba(196, 214, 152, 0.36)'],
      [188, 92, 54, 'rgba(229, 214, 162, 0.28)'],
      [96, 186, 52, 'rgba(176, 206, 154, 0.34)'],
      [194, 192, 42, 'rgba(218, 198, 146, 0.30)'],
    ];
    for (const [bx, by, br, col] of blotches) {
      const g = pctx.createRadialGradient(bx, by, 4, bx, by, br);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      pctx.fillStyle = g;
      pctx.beginPath();
      pctx.arc(bx, by, br, 0, Math.PI * 2);
      pctx.fill();
    }
    pctx.fillStyle = 'rgba(130, 118, 86, 0.045)';
    for (let i = 0; i < 420; i++) {
      const x = (Math.sin(i * 78.233) * 43758.5453 % 1 + 1) % 1 * 256;
      const y = (Math.sin(i * 19.913) * 19283.1234 % 1 + 1) % 1 * 256;
      pctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  function toggleZoom() {
    rangeMetres = rangeMetres < 70 ? 96 : 52;
    lastRenderAt = -99;
    if (zoomBtn) zoomBtn.textContent = rangeMetres < 70 ? '近距' : '全谷';
  }
  zoomBtn?.addEventListener('click', e => {
    e.stopPropagation();
    toggleZoom();
  });

  function screenToWorld(clientX, clientY, center, rotAngle, cssSize) {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left - rect.width / 2;
    const py = clientY - rect.top - rect.height / 2;
    const r = (rect.width || cssSize) / 2;
    const scale = Math.max(.001, (r - 10) / rangeMetres);
    const rx = px / scale;
    const rz = py / scale;
    const c = Math.cos(rotAngle), s = Math.sin(rotAngle);
    return {
      x: center.x + rx * c - rz * s,
      z: center.z + rx * s + rz * c,
    };
  }

  let lastCenter = { x: 0, z: 0 }, lastRot = 0;
  canvas.addEventListener('click', e => {
    if (e.detail >= 2) { toggleZoom(); return; }
    const cssSize = canvas.clientWidth || 156;
    const pt = screenToWorld(e.clientX, e.clientY, lastCenter, lastRot, cssSize);
    let garden = null, nearest = Infinity;
    const stationIconHit = STATIONS.some(st => Math.hypot(pt.x - st.x, pt.z - st.z) <= 2.5);
    if (!stationIconHit) {
      for (const marker of gardenMarkers) {
        const distance = Math.hypot(pt.x - marker.item.position.x, pt.z - marker.item.position.z);
        if (distance <= marker.hitRadius && distance < nearest) { garden = marker.item; nearest = distance; }
      }
    }
    if (garden) {
      onSetWaypoint?.({ ...garden.viewPosition, id: garden.id, name: garden.name, kind: 'garden' });
      return;
    }
    onSetWaypoint?.(pt);
  });
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    onClearWaypoint?.();
  });

  function drawRoundedPatch(targetCtx, x, y, w, h, rad = 1.2) {
    const r = Math.min(rad, w / 2, h / 2);
    targetCtx.beginPath();
    targetCtx.moveTo(x + r, y);
    targetCtx.lineTo(x + w - r, y);
    targetCtx.quadraticCurveTo(x + w, y, x + w, y + r);
    targetCtx.lineTo(x + w, y + h - r);
    targetCtx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    targetCtx.lineTo(x + r, y + h);
    targetCtx.quadraticCurveTo(x, y + h, x, y + h - r);
    targetCtx.lineTo(x, y + r);
    targetCtx.quadraticCurveTo(x, y, x + r, y);
    targetCtx.closePath();
    targetCtx.fill();
  }

  function drawStationIcon(targetCtx, s) {
    targetCtx.save();
    targetCtx.translate(s.x, s.z);
    targetCtx.lineWidth = .36;
    targetCtx.strokeStyle = '#3f3528';
    if (s.type === 'depot') {
      // 暖橙青瓦小谷仓
      targetCtx.fillStyle = '#d98c45';
      targetCtx.beginPath();
      targetCtx.moveTo(0, -2.2); targetCtx.lineTo(2.1, .3); targetCtx.lineTo(1.5, .3); targetCtx.lineTo(1.5, 1.9);
      targetCtx.lineTo(-1.5, 1.9); targetCtx.lineTo(-1.5, .3); targetCtx.lineTo(-2.1, .3); targetCtx.closePath();
      targetCtx.fill(); targetCtx.stroke();
    } else if (s.type === 'workshop' || s.type === 'drones') {
      // 竹青飞檐小亭
      targetCtx.fillStyle = s.type === 'drones' ? '#589fb5' : '#4a8a73';
      targetCtx.beginPath();
      targetCtx.moveTo(0, -1.9); targetCtx.lineTo(1.85, 0); targetCtx.lineTo(0, 1.9); targetCtx.lineTo(-1.85, 0); targetCtx.closePath();
      targetCtx.fill(); targetCtx.stroke();
    } else if (s.type === 'water' || s.type === 'sluice') {
      targetCtx.fillStyle = '#4e9cb3';
      targetCtx.beginPath();
      targetCtx.arc(0, .35, 1.35, 0, Math.PI * 2);
      targetCtx.moveTo(-1.1, .1); targetCtx.lineTo(0, -1.8); targetCtx.lineTo(1.1, .1);
      targetCtx.fill();
    } else if (s.type === 'plum' || s.type === 'rest') {
      // 梅花/亭台粉暖印点
      targetCtx.fillStyle = s.type === 'plum' ? '#d98a82' : '#9c6e44';
      targetCtx.beginPath();
      targetCtx.arc(0, 0, 1.4, 0, Math.PI * 2);
      targetCtx.fill(); targetCtx.stroke();
    } else {
      targetCtx.fillStyle = '#8b9e5b';
      targetCtx.beginPath();
      targetCtx.rect(-1.15, -1.15, 2.3, 2.3);
      targetCtx.fill(); targetCtx.stroke();
    }
    targetCtx.restore();
  }

  function drawGardenIcon(item, scale) {
    const radius = Math.max(1.8, Math.min(3.2, scale * 2.6)) / scale;
    ctx.save();
    ctx.translate(item.position.x, item.position.z);
    ctx.fillStyle = 'rgba(239, 245, 229, .88)';
    ctx.strokeStyle = '#5c8f7b';
    ctx.lineWidth = .8 / scale;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5c8f7b';
    ctx.beginPath();
    ctx.moveTo(-radius * .53, radius * .47);
    ctx.quadraticCurveTo(-radius * .68, -radius * .45, radius * .55, -radius * .58);
    ctx.quadraticCurveTo(radius * .68, radius * .48, -radius * .53, radius * .47);
    ctx.fill();
    ctx.restore();
  }

  // 离屏静态世界底图缓存（远景麦海/镜面梯田/道路/水系/田块/大院/站点），每 0.6s 刷新一次避免每帧重复描边填充
  const WORLD_MIN_X = -112, WORLD_MIN_Z = -96, WORLD_W = 224, WORLD_H = 166;
  const BASE_PX = 640;
  const baseLayer = document.createElement('canvas');
  baseLayer.width = BASE_PX;
  baseLayer.height = BASE_PX;
  const bctx = baseLayer.getContext('2d');
  let lastBaseAt = -99, lastRenderAt = -99, lastMode = '', lastHasWaypoint = false;
  const fallbackRoads = [
    [[8, -48], [8, 46]],
    [[-34, 14], [-12, 13], [4.3, 12.4], [17, 14], [39, 14.3], [58, 14]],
    [[28, -48], [28, 46]],
    [[-4.6, -40], [-4.1, -31], [-5.6, -16], [-5.2, 1], [-6, 12.7]],
    [[8, -28.5], [22, -28.5], [28, -24], [58, -20]],
  ];

  function rebuildBaseLayer(cells) {
    if (!bctx) return;
    bctx.clearRect(0, 0, BASE_PX, BASE_PX);
    bctx.save();
    bctx.scale(BASE_PX / WORLD_W, BASE_PX / WORLD_H);
    bctx.translate(-WORLD_MIN_X, -WORLD_MIN_Z);

    // 西岭与北坡延展金麦海（L 形远景麦浪 + 西岭孤树小丘标记）
    bctx.fillStyle = 'rgba(224, 178, 78, 0.56)';
    drawRoundedPatch(bctx, -104, -43, 49, 54, 6);
    drawRoundedPatch(bctx, -104, -86, 96, 45, 6);
    bctx.strokeStyle = 'rgba(255, 244, 194, 0.34)';
    bctx.lineWidth = .45;
    bctx.beginPath();
    for (let wz = -82; wz <= 7; wz += 4.5) {
      const xEnd = wz < -42 ? -10 : -57;
      bctx.moveTo(-101, wz); bctx.lineTo(xEnd, wz);
    }
    bctx.stroke();
    // 西岭孤树地标
    bctx.fillStyle = 'rgba(132, 166, 98, 0.62)';
    bctx.beginPath(); bctx.arc(-78.5, -31.0, 5.2, 0, Math.PI * 2); bctx.fill();
    bctx.fillStyle = '#4f7a49';
    bctx.strokeStyle = 'rgba(247, 242, 231, 0.72)';
    bctx.lineWidth = .45;
    bctx.beginPath(); bctx.arc(-78.5, -31.0, 2.3, 0, Math.PI * 2); bctx.fill(); bctx.stroke();

    // 东翼与东北 9 块等高线月牙弧形镜面梯田（弧形土埂 + 天光水镜 + 同心青秧细弧）
    const tracePoly = pts => {
      bctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) bctx.moveTo(pts[i][0], pts[i][1]);
        else bctx.lineTo(pts[i][0], pts[i][1]);
      }
      bctx.closePath();
    };
    for (const p of vistaPaddies) {
      if (typeof p.outlinePoints === 'function') {
        bctx.fillStyle = 'rgba(148, 128, 92, 0.50)';
        tracePoly(p.outlinePoints(24, -.45)); bctx.fill();
        bctx.fillStyle = 'rgba(104, 178, 196, 0.76)';
        tracePoly(p.outlinePoints(24, .18)); bctx.fill();
        bctx.strokeStyle = 'rgba(90, 176, 124, 0.72)';
        bctx.lineWidth = .42;
        bctx.beginPath();
        for (let r = p.rIn + 2.0; r <= p.rOut - 1.8; r += 2.4) {
          bctx.arc(p.ox, p.oz, r, p.a0 + .08, p.a1 - .08);
        }
        bctx.stroke();
        bctx.strokeStyle = 'rgba(116, 98, 68, 0.42)';
        bctx.lineWidth = .45;
        tracePoly(p.outlinePoints(24, 0)); bctx.stroke();
      } else {
        const px = p.cx - p.w * .5, pz = p.cz - p.d * .5;
        bctx.fillStyle = 'rgba(148, 128, 92, 0.45)';
        drawRoundedPatch(bctx, px - .5, pz - .5, p.w + 1.0, p.d + 1.0, 1.5);
        bctx.fillStyle = 'rgba(104, 178, 196, 0.72)';
        drawRoundedPatch(bctx, px, pz, p.w, p.d, 1.1);
      }
    }

    const roads = Array.isArray(roadSegments) && roadSegments.length ? roadSegments : fallbackRoads;
    bctx.lineCap = 'round';
    bctx.lineJoin = 'round';
    const strokeRoads = (style, width) => {
      bctx.strokeStyle = style;
      bctx.lineWidth = width;
      for (const pts of roads) {
        if (!pts || pts.length < 2) continue;
        bctx.beginPath();
        bctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) bctx.lineTo(pts[i][0], pts[i][1]);
        bctx.stroke();
      }
    };
    strokeRoads('rgba(154, 128, 88, 0.50)', 3.2);
    strokeRoads('rgba(242, 232, 202, 0.85)', 2.0);

    bctx.fillStyle = '#6db7c7';
    bctx.strokeStyle = '#4e91a3';
    bctx.lineWidth = .7;
    bctx.beginPath();
    bctx.ellipse(20, 32, 5.8, 6.2, -.15, 0, Math.PI * 2);
    bctx.fill(); bctx.stroke();
    bctx.fillStyle = '#5c9f62';
    for (const [lx, lz] of [[18.8, 30.8], [21.2, 33.0], [19.4, 34.1]]) {
      bctx.beginPath(); bctx.arc(lx, lz, .95, 0, Math.PI * 2); bctx.fill();
    }
    bctx.strokeStyle = '#6bb6c7';
    bctx.lineWidth = 1.4;
    bctx.beginPath(); bctx.moveTo(25.2, -52); bctx.lineTo(25.2, 24); bctx.lineTo(23.5, 32); bctx.stroke();
    // 东渠水车西岸亲水木栈台
    bctx.fillStyle = '#9c7850';
    bctx.strokeStyle = '#5a4630';
    bctx.lineWidth = .35;
    drawRoundedPatch(bctx, 23.0, 5.0, 1.5, 4.6, .35);
    bctx.strokeRect(23.0, 5.0, 1.5, 4.6);

    for (const t of tiles) {
      let ripe = 0, growing = 0, drops = 0;
      const step = Math.max(1, Math.floor(t.count / 12));
      let sampled = 0;
      for (let i = 0; i < t.count; i += step) {
        const c = cells[t.indices[i]];
        sampled++;
        if (c.state === 'ripe') ripe++;
        else if (c.state === 'growing') growing++;
        if (c.dropGrain > 0) drops++;
      }
      const rr = ripe / Math.max(1, sampled);
      const gr = growing / Math.max(1, sampled);
      const tx = t.cx - t.width / 2, tz = t.cz - t.depth / 2;
      bctx.fillStyle = rr > .5 ? (t.kind === 'rice' ? 'rgba(218, 200, 92, 0.88)' : 'rgba(235, 182, 74, 0.90)')
        : gr > .4 ? (t.kind === 'rice' ? 'rgba(98, 184, 142, 0.85)' : 'rgba(122, 188, 102, 0.86)')
        : rr + gr > .2 ? (t.kind === 'rice' ? 'rgba(136, 182, 128, 0.78)' : 'rgba(182, 170, 98, 0.78)')
        : (t.kind === 'rice' ? 'rgba(104, 158, 170, 0.68)' : 'rgba(176, 142, 102, 0.72)');
      drawRoundedPatch(bctx, tx, tz, t.width - .1, t.depth - .1, 1.0);
      if (rr > .5) {
        bctx.strokeStyle = 'rgba(255, 244, 192, 0.52)';
        bctx.lineWidth = .35;
        bctx.beginPath();
        bctx.moveTo(tx + 1.2, t.cz - 1.2); bctx.lineTo(tx + t.width - 1.2, t.cz - 1.2);
        bctx.moveTo(tx + 1.5, t.cz + 1.2); bctx.lineTo(tx + t.width - 1.5, t.cz + 1.2);
        bctx.stroke();
      }
      if (drops > 0) {
        bctx.fillStyle = '#fff5bd';
        bctx.beginPath(); bctx.arc(t.cx, t.cz, 1.0, 0, Math.PI * 2); bctx.fill();
      }
    }
    for (const f of FIELD_DEFS) {
      bctx.strokeStyle = 'rgba(116, 98, 68, 0.28)';
      bctx.lineWidth = .45;
      bctx.strokeRect(f.cx - f.width / 2, f.cz - f.depth / 2, f.width, f.depth);
    }

    const bw = BASE_HUB_BOUNDS.maxX - BASE_HUB_BOUNDS.minX;
    const bh = BASE_HUB_BOUNDS.maxZ - BASE_HUB_BOUNDS.minZ;
    // 西侧百工露台、东侧交割仓院、北侧无人机坪与中堂正殿分院台基
    bctx.fillStyle = 'rgba(226, 220, 200, 0.88)';
    bctx.strokeStyle = '#8b7f68';
    bctx.lineWidth = .5;
    for (const [ax, az, aw, ah] of [[-3.2, -22.2, 3.6, 6.0], [17.4, -23.4, 6.2, 10.2], [10.2, -36.1, 12.6, 4.6]]) {
      drawRoundedPatch(bctx, ax, az, aw, ah, 1.0);
      bctx.strokeRect(ax, az, aw, ah);
    }
    bctx.fillStyle = 'rgba(238, 232, 214, 0.92)';
    bctx.strokeStyle = '#7e735c';
    bctx.lineWidth = .6;
    drawRoundedPatch(bctx, BASE_HUB_BOUNDS.minX, BASE_HUB_BOUNDS.minZ, bw, bh, 1.4);
    bctx.strokeRect(BASE_HUB_BOUNDS.minX, BASE_HUB_BOUNDS.minZ, bw, bh);
    bctx.fillStyle = '#3d5459';
    drawRoundedPatch(bctx, 1.2, -22.4, 14.6, 10.0, 1.1);
    bctx.strokeStyle = '#d5a74e';
    bctx.lineWidth = .48;
    bctx.beginPath(); bctx.moveTo(3.5, -17.5); bctx.lineTo(13.5, -17.5); bctx.stroke();

    for (const s of STATIONS) drawStationIcon(bctx, s);
    bctx.restore();
  }

  function render({ cells, data, mode, player, orbit, tractor, waypoint, drones = [], dogPos, visitors = [], caravanPos = null, elapsed }) {
    if (!canvas.getClientRects().length) return;
    const sizeCss = Math.round(canvas.clientWidth || 156);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(sizeCss * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
      lastRenderAt = -99;
    }
    const hasWp = Boolean(waypoint);
    if (lastRenderAt >= 0 && Math.abs(elapsed - lastRenderAt) < .032 && mode === lastMode && hasWp === lastHasWaypoint) return;
    lastRenderAt = elapsed;
    lastMode = mode;
    lastHasWaypoint = hasWp;
    if (lastBaseAt < 0 || Math.abs(elapsed - lastBaseAt) >= .6) {
      lastBaseAt = elapsed;
      rebuildBaseLayer(cells);
    }

    const r = sizeCss / 2;
    const scale = (r - 10) / rangeMetres;
    const rotateWithPlayer = mode === 'walk' || mode === 'third' || mode === 'drive';
    const center = mode === 'drive' && tractor ? tractor.position : mode === 'orbit' ? orbit.target : player.position;
    const yaw = mode === 'drive' && tractor ? tractor.rotation.y : player.yaw;
    const rot = rotateWithPlayer ? yaw : 0;
    lastCenter = { x: center.x, z: center.z };
    lastRot = -rot;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, sizeCss, sizeCss);

    ctx.beginPath();
    ctx.arc(r, r, r - 3, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();

    // 1. 绘本水彩纸底纹
    ctx.drawImage(paperCanvas, 0, 0, sizeCss, sizeCss);

    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.translate(-center.x, -center.z);

    // 2. 一次性叠印缓存好的世界静态图（道路/田块/大院/站点），仅动态重绘水波与移动单位
    ctx.drawImage(baseLayer, WORLD_MIN_X, WORLD_MIN_Z, WORLD_W, WORLD_H);
    ctx.strokeStyle = 'rgba(248, 253, 255, 0.55)';
    ctx.lineWidth = .35;
    const waveOff = Math.sin(elapsed * 1.8) * .45;
    ctx.beginPath(); ctx.arc(20 + waveOff, 31.8, 2.6, .2, 1.9); ctx.stroke();

    gardenMarkers = [];
    for (const item of gardenItems) {
      if (gardenLevel(data, item.id) < 1) continue;
      if (Math.hypot(item.position.x - center.x, item.position.z - center.z) * scale > r - 13) continue;
      drawGardenIcon(item, scale);
      gardenMarkers.push({ item, hitRadius: Math.min(5, Math.max(2.8, 5.5 / scale)) });
    }

    // 7. 小满号农车
    if (tractor) {
      ctx.save();
      ctx.translate(tractor.position.x, tractor.position.z);
      ctx.rotate(-tractor.rotation.y);
      ctx.fillStyle = data.tractorUnlocked ? '#c95c3c' : '#9c8b76';
      ctx.strokeStyle = '#fff8e8';
      ctx.lineWidth = .35;
      ctx.fillRect(-1.1, -1.6, 2.2, 3.2);
      ctx.strokeRect(-1.1, -1.6, 2.2, 3.2);
      ctx.restore();
    }

    // 8. 小狗阿禾
    if (dogPos) {
      ctx.fillStyle = '#e59245';
      ctx.beginPath();
      ctx.arc(dogPos.x, dogPos.z, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = .45;
      ctx.stroke();
    }

    // 9. 植保无人机
    for (const d of drones) {
      if (!d.active) continue;
      ctx.fillStyle = d.id === 'harvester' ? '#e5a83b' : d.id === 'nectar' ? '#499cb8' : '#4fa37a';
      ctx.beginPath();
      ctx.arc(d.x, d.z, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = .5;
      ctx.stroke();
    }

    // 10. 节气商队马车驿站（金色菱形 + 脉动外环）
    if (caravanPos) {
      const pulse = 2.8 + Math.sin((elapsed || 0) * 3.2) * 0.6;
      ctx.strokeStyle = 'rgba(229, 166, 62, .55)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(caravanPos.x, caravanPos.z, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.translate(caravanPos.x, caravanPos.z);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#e5a63e';
      ctx.fillRect(-1.55, -1.55, 3.1, 3.1);
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = 0.55;
      ctx.strokeRect(-1.55, -1.55, 3.1, 3.1);
      ctx.restore();
    }

    // 11. 4 位漫步访客（青碧圆点，可赠礼时外绕金环）
    for (const v of visitors) {
      if (v.canGift) {
        ctx.strokeStyle = '#efb846';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        ctx.arc(v.x, v.z, 2.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#4e967f';
      ctx.beginPath();
      ctx.arc(v.x, v.z, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = 0.45;
      ctx.stroke();
    }

    ctx.restore();

    // 10. 中心玩家朱砂指针 + 柔光视野扇
    if (mode === 'orbit') {
      ctx.strokeStyle = '#3b6e5c';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(r, r, 4.8, 0, Math.PI * 2); ctx.stroke();
    } else {
      const cone = ctx.createRadialGradient(r, r, 2, r, r, 34);
      cone.addColorStop(0, 'rgba(255, 240, 188, 0.56)');
      cone.addColorStop(1, 'rgba(255, 240, 188, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(r, r);
      ctx.arc(r, r, 34, -Math.PI / 2 - .54, -Math.PI / 2 + .54);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#c44635';
      ctx.strokeStyle = '#fff9ee';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(r, r - 6.5);
      ctx.lineTo(r + 4.8, r + 5);
      ctx.lineTo(r, r + 2.4);
      ctx.lineTo(r - 4.8, r + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 11. 追踪路标
    if (waypoint) {
      const dx = waypoint.x - center.x;
      const dz = waypoint.z - center.z;
      const c = Math.cos(rot), s = Math.sin(rot);
      const vx = (dx * c - dz * s) * scale;
      const vy = (dx * s + dz * c) * scale;
      const distPx = Math.hypot(vx, vy);
      const maxR = r - 12;
      const clamped = distPx > maxR;
      const pxPos = clamped ? r + vx / distPx * maxR : r + vx;
      const pyPos = clamped ? r + vy / distPx * maxR : r + vy;
      const pulse = 4.6 + Math.sin(elapsed * 5) * 1.4;

      ctx.strokeStyle = '#c44635';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(pxPos, pyPos, pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f2b84b';
      ctx.beginPath(); ctx.arc(pxPos, pyPos, 3.0, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();

    // 12. 手绘焦茶墨双笔罗盘外框 + 朱砂手刻方印「北」
    const traceWobblyCircle = (rad, amp, freq, phase) => {
      const steps = 64;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const jitter = Math.sin(a * freq + phase) * amp + Math.cos(a * (freq + 4) - phase) * amp * 0.45;
        const px = r + Math.cos(a) * (rad + jitter);
        const py = r + Math.sin(a) * (rad + jitter);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    ctx.strokeStyle = '#5a432c';
    ctx.lineWidth = 3.2;
    traceWobblyCircle(r - 2.3, 0.75, 5, 0.4);
    ctx.stroke();
    ctx.strokeStyle = '#3e2f20';
    ctx.lineWidth = 1.1;
    traceWobblyCircle(r - 1.6, 0.9, 7, 1.9);
    ctx.stroke();
    ctx.strokeStyle = '#c59648';
    ctx.lineWidth = 1.15;
    traceWobblyCircle(r - 4.8, 0.55, 6, 2.6);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6 + rot + Math.sin(i * 2.1) * 0.012;
      const r1 = r - 4.8, r2 = i % 3 === 0 ? r - 9.8 : r - 7.4;
      ctx.strokeStyle = i === 9 ? '#b84332' : 'rgba(92, 69, 44, 0.52)';
      ctx.lineWidth = i % 3 === 0 ? 1.35 : 0.95;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r + Math.cos(a) * r1, r + Math.sin(a) * r1);
      ctx.lineTo(r + Math.cos(a) * r2, r + Math.sin(a) * r2);
      ctx.stroke();
    }

    const northAngle = -Math.PI / 2 + rot;
    const nx = r + Math.cos(northAngle) * (r - 12);
    const ny = r + Math.sin(northAngle) * (r - 12);
    ctx.save();
    ctx.translate(nx, ny);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#b84332';
    ctx.strokeStyle = '#f8f0dc';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-7.2, -7.2, 14.4, 14.4, 2.8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(249, 238, 214, 0.6)';
    ctx.lineWidth = 0.65;
    ctx.strokeRect(-5.6, -5.6, 11.2, 11.2);
    ctx.fillStyle = '#fffaf0';
    ctx.font = 'bold 9.5px "MZBrush", "MZHand", "Kaiti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('北', 0, 0.5);
    ctx.restore();

    ctx.restore();

    if (zoneEl) {
      const f = fieldAt(center.x, center.z, 2);
      const inHub = center.x >= -4 && center.x <= 24.5 && center.z >= -36.5 && center.z <= -10.5;
      const inTerrace = vistaPaddies.some(p => typeof p.edgeDist === 'function'
        ? p.edgeDist(center.x, center.z) < 2.5
        : (Math.abs(center.x - p.cx) < p.w * .5 + 2.5 && Math.abs(center.z - p.cz) < p.d * .5 + 2.5));
      const onBoardwalk = center.x >= 22.2 && center.x <= 25.0 && center.z >= 4.4 && center.z <= 10.2;
      const inVistaWheat = (center.x < -56 && center.z < 12) || (center.z < -42 && center.x < -8);
      zoneEl.textContent = inHub ? '云禾司农大院'
        : f ? f.name
        : onBoardwalk ? '东渠亲水木栈'
        : inTerrace ? '东翼镜面梯田'
        : inVistaWheat ? (center.x < -56 ? '西岭金麦海' : '北坡金麦海')
        : (center.x < -6 && center.z > 13 ? '青梅煮酒林' : '阡陌田埂');
    }
  }

  return { render, toggleZoom };
}
