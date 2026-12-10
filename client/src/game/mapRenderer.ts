import Phaser from 'phaser';
import type { MapDef } from '@tamago/shared';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates rich painterly storybook Ragnarok Online ground map textures for all 6 biomes.
 */
export function ensureMapGroundTexture(scene: Phaser.Scene, map: MapDef): string {
  const key = `ground_${map.id}`;
  if (scene.textures.exists(key)) return key;

  const canvasTex = scene.textures.createCanvas(key, map.width, map.height);
  if (!canvasTex) return key;
  const ctx = canvasTex.getContext();
  const seeds: Record<string, number> = {
    tamago_town: 101,
    sunny_field: 202,
    sakura_shrine: 303,
    crystal_cavern: 404,
    amber_desert: 505,
    obsidian_citadel: 606,
    endless_tower: 707,
  };
  const rand = seededRandom(seeds[map.id] ?? 777);

  if (map.theme === 'cavern') {
    paintCrystalCavern(ctx, map, rand);
  } else if (map.theme === 'desert') {
    paintAmberDesert(ctx, map, rand);
  } else if (map.theme === 'citadel') {
    paintObsidianCitadel(ctx, map, rand);
  } else if (map.theme === 'tower') {
    paintEndlessTower(ctx, map, rand);
  } else {
    paintPastelGreenland(ctx, map, rand);
  }

  canvasTex.refresh();
  return key;
}

function paintPastelGreenland(ctx: CanvasRenderingContext2D, map: MapDef, rand: () => number): void {
  const grad = ctx.createLinearGradient(0, 0, map.width, map.height);
  if (map.theme === 'town') {
    grad.addColorStop(0, '#8dd477');
    grad.addColorStop(0.5, '#7cc86b');
    grad.addColorStop(1, '#6fba61');
  } else if (map.theme === 'meadow') {
    grad.addColorStop(0, '#8ad96c');
    grad.addColorStop(0.5, '#76c95d');
    grad.addColorStop(1, '#63b852');
  } else {
    grad.addColorStop(0, '#9bd98d');
    grad.addColorStop(0.5, '#86cb82');
    grad.addColorStop(1, '#77be7c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, map.width, map.height);

  for (let i = 0; i < 220; i++) {
    const px = rand() * map.width;
    const py = rand() * map.height;
    const rx = 38 + rand() * 95;
    const ry = 22 + rand() * 55;
    ctx.fillStyle =
      rand() > 0.5
        ? map.theme === 'sakura'
          ? 'rgba(182, 232, 152, 0.25)'
          : 'rgba(170, 232, 118, 0.25)'
        : 'rgba(66, 138, 60, 0.14)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(55, 118, 48, 0.35)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i++) {
    const gx = rand() * map.width;
    const gy = rand() * map.height;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx - 3, gy - 7, gx - 5, gy - 10);
    ctx.moveTo(gx + 3, gy + 1);
    ctx.quadraticCurveTo(gx + 5, gy - 6, gx + 7, gy - 9);
    ctx.stroke();
  }

  if (map.theme === 'town') {
    drawCobblePath(ctx, 800, 110, 800, 1100, 150, rand);
    drawCobblePath(ctx, 180, 650, 1490, 650, 150, rand);
    drawPronteraPlaza(ctx, 800, 650, 325, rand);
    drawFlowerRing(ctx, 800, 650, 340, 36, rand);
  } else if (map.theme === 'meadow') {
    drawDirtTrail(ctx, [[90, 650], [420, 660], [760, 560], [920, 340], [920, 95]], 110, rand);
    drawDirtTrail(ctx, [[760, 560], [1120, 740], [1480, 680]], 86, rand);
    drawWildflowers(ctx, map.width, map.height, 150, rand, ['#fff7ae', '#ffb3c6', '#ffffff', '#bde0fe']);
  } else {
    drawDirtTrail(ctx, [[800, 1130], [800, 740], [800, 110]], 116, rand);
    drawDirtTrail(ctx, [[800, 820], [1150, 910], [1460, 960]], 92, rand);
    drawShrineCircle(ctx, 800, 480, 270, rand);
    drawWildflowers(ctx, map.width, map.height, 260, rand, ['#ffc2d4', '#ff9ebb', '#ffe5ec', '#ffffff']);
  }

  ctx.strokeStyle = 'rgba(42, 92, 42, 0.42)';
  ctx.lineWidth = 34;
  ctx.strokeRect(10, 10, map.width - 20, map.height - 20);
}

function paintCrystalCavern(ctx: CanvasRenderingContext2D, map: MapDef, rand: () => number): void {
  // Deep indigo cavern slate gradient
  const grad = ctx.createRadialGradient(map.width / 2, map.height / 2, 120, map.width / 2, map.height / 2, 950);
  grad.addColorStop(0, '#36466d');
  grad.addColorStop(0.55, '#273454');
  grad.addColorStop(1, '#1a233b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, map.width, map.height);

  // Subtle cavern stone slabs
  for (let i = 0; i < 240; i++) {
    const px = rand() * map.width;
    const py = rand() * map.height;
    const rw = 44 + rand() * 88;
    const rh = 28 + rand() * 54;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 124, 186, 0.14)' : 'rgba(18, 26, 46, 0.24)';
    ctx.beginPath();
    ctx.roundRect(px, py, rw, rh, 12);
    ctx.fill();
  }

  // Luminous subterranean crystal river / veins connecting portals
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 112;
  ctx.beginPath();
  ctx.moveTo(850, 1180);
  ctx.lineTo(850, 560);
  ctx.lineTo(1570, 625);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
  ctx.lineWidth = 64;
  ctx.beginPath();
  ctx.moveTo(850, 1180);
  ctx.lineTo(850, 560);
  ctx.lineTo(1570, 625);
  ctx.stroke();

  // Central glowing crystal sanctuary ring
  const cg = ctx.createRadialGradient(850, 560, 20, 850, 560, 290);
  cg.addColorStop(0, 'rgba(103, 232, 249, 0.36)');
  cg.addColorStop(0.65, 'rgba(59, 130, 246, 0.16)');
  cg.addColorStop(1, 'rgba(30, 41, 59, 0)');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(850, 560, 290, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.6)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(850, 560, 215, 0, Math.PI * 2);
  ctx.stroke();

  // Scattered glowing cyan crystal clusters embedded in the floor
  for (let i = 0; i < 85; i++) {
    const cx = 70 + rand() * (map.width - 140);
    const cy = 70 + rand() * (map.height - 140);
    const sz = 6 + rand() * 11;
    ctx.fillStyle = rand() > 0.4 ? 'rgba(103, 232, 249, 0.72)' : 'rgba(165, 180, 252, 0.65)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - sz);
    ctx.lineTo(cx + sz * 0.7, cy);
    ctx.lineTo(cx, cy + sz);
    ctx.lineTo(cx - sz * 0.7, cy);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(14, 21, 38, 0.75)';
  ctx.lineWidth = 38;
  ctx.strokeRect(10, 10, map.width - 20, map.height - 20);
}

function paintAmberDesert(ctx: CanvasRenderingContext2D, map: MapDef, rand: () => number): void {
  // Warm golden Sograt sand dunes gradient
  const grad = ctx.createLinearGradient(0, 0, map.width, map.height);
  grad.addColorStop(0, '#f4d38c');
  grad.addColorStop(0.5, '#e8bc6d');
  grad.addColorStop(1, '#d9a452');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, map.width, map.height);

  // Sweeping sunlit sand dune ripples
  ctx.strokeStyle = 'rgba(255, 244, 212, 0.35)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const sx = rand() * map.width;
    const sy = rand() * map.height;
    const len = 80 + rand() * 160;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + len * 0.5, sy - 22, sx + len, sy + 6);
    ctx.stroke();
  }

  // Sunlit turquoise Desert Oasis lagoon (SW corner near palm trees)
  const ox = 565;
  const oy = 955;
  ctx.fillStyle = '#99d98c';
  ctx.beginPath();
  ctx.ellipse(ox, oy, 205, 130, -0.1, 0, Math.PI * 2);
  ctx.fill();

  const wg = ctx.createRadialGradient(ox, oy, 15, ox, oy, 155);
  wg.addColorStop(0, '#90e0ef');
  wg.addColorStop(0.65, '#48cae4');
  wg.addColorStop(1, '#0096c7');
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.ellipse(ox, oy, 155, 92, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Sandstone caravan road connecting West portal -> North Citadel gate -> Pharaoh Arena
  drawDirtTrail(ctx, [[110, 650], [520, 630], [940, 480], [940, 110]], 104, rand);
  drawDirtTrail(ctx, [[940, 480], [1200, 610]], 94, rand);

  // Ancient Pharaoh Egg-Sphinx sandstone mosaic arena
  const px = 1200;
  const py = 610;
  ctx.fillStyle = '#c99346';
  ctx.beginPath();
  ctx.arc(px, py, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f6dfb0';
  ctx.beginPath();
  ctx.arc(px, py, 204, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 114, 34, 0.6)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(px, py, 145, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 92, 32, 0.45)';
  ctx.lineWidth = 34;
  ctx.strokeRect(10, 10, map.width - 20, map.height - 20);
}

function paintObsidianCitadel(ctx: CanvasRenderingContext2D, map: MapDef, rand: () => number): void {
  // Twilight gothic flagstones gradient
  const grad = ctx.createRadialGradient(850, 360, 80, 850, 620, 1000);
  grad.addColorStop(0, '#46335e');
  grad.addColorStop(0.55, '#2d2342');
  grad.addColorStop(1, '#1a1428');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, map.width, map.height);

  // Gothic stone flagstone grid
  const tw = 68;
  const th = 52;
  ctx.strokeStyle = 'rgba(168, 132, 214, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 20; y < map.height - 20; y += th) {
    const off = (Math.floor(y / th) % 2) * (tw / 2);
    for (let x = 20 + off; x < map.width - 20; x += tw) {
      if (rand() > 0.3) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 68, 134, 0.14)' : 'rgba(20, 14, 34, 0.2)';
        ctx.fillRect(x + 2, y + 2, tw - 6, th - 6);
      }
      ctx.strokeRect(x, y, tw, th);
    }
  }

  // Royal Crimson Citadel Carpet running from south entrance to Emperor Bapho-Chick's throne!
  ctx.fillStyle = '#7f1d3a';
  ctx.fillRect(790, 360, 120, 810);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(796, 360, 108, 810);

  // Emperor Bapho-Chick's glowing violet arcane ritual circle!
  const bx = 850;
  const by = 340;
  const bg = ctx.createRadialGradient(bx, by, 20, bx, by, 260);
  bg.addColorStop(0, 'rgba(216, 118, 255, 0.42)');
  bg.addColorStop(0.6, 'rgba(139, 92, 246, 0.18)');
  bg.addColorStop(1, 'rgba(26, 20, 40, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(bx, by, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(232, 121, 249, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(bx, by, 195, 0, Math.PI * 2);
  ctx.stroke();

  // Inner arcane hexagram star
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 3;
  for (let tri = 0; tri < 2; tri++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i / 3) * Math.PI * 2 + (tri * Math.PI) / 3 - Math.PI / 2;
      const rx = bx + Math.cos(a) * 182;
      const ry = by + Math.sin(a) * 182;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(16, 10, 26, 0.85)';
  ctx.lineWidth = 38;
  ctx.strokeRect(10, 10, map.width - 20, map.height - 20);
}

function paintEndlessTower(ctx: CanvasRenderingContext2D, map: MapDef, rand: () => number): void {
  // Celestial sky-colosseum marble arena floating above the clouds!
  const sky = ctx.createRadialGradient(map.width / 2, map.height / 2, 180, map.width / 2, map.height / 2, 760);
  sky.addColorStop(0, '#eef6ff');
  sky.addColorStop(0.58, '#c7ddfa');
  sky.addColorStop(1, '#5878b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, map.width, map.height);

  const cx = map.width / 2;
  const cy = map.height / 2;

  // Outer golden marble colosseum ring
  ctx.fillStyle = '#d4af37';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 520, 415, 0, 0, Math.PI * 2);
  ctx.fill();

  const floor = ctx.createRadialGradient(cx, cy, 40, cx, cy, 495);
  floor.addColorStop(0, '#fffdf5');
  floor.addColorStop(0.65, '#f4ebd4');
  floor.addColorStop(1, '#dfd2b5');
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 502, 398, 0, 0, Math.PI * 2);
  ctx.fill();

  // Concentric golden boss-rush arena circles
  ctx.strokeStyle = 'rgba(212, 165, 52, 0.55)';
  ctx.lineWidth = 4;
  for (const sc of [0.35, 0.65, 0.92]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 502 * sc, 398 * sc, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Starry golden floor sparkles
  for (let i = 0; i < 65; i++) {
    const a = rand() * Math.PI * 2;
    const d = 50 + rand() * 340;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 214, 102, 0.5)' : 'rgba(125, 211, 252, 0.45)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.78, 4 + rand() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCobblePath(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  rand: () => number,
): void {
  const isHoriz = Math.abs(x2 - x1) > Math.abs(y2 - y1);
  const rx = isHoriz ? Math.min(x1, x2) : x1 - width / 2;
  const ry = isHoriz ? y1 - width / 2 : Math.min(y1, y2);
  const rw = isHoriz ? Math.abs(x2 - x1) : width;
  const rh = isHoriz ? width : Math.abs(y2 - y1);

  ctx.fillStyle = '#c9b796';
  ctx.beginPath();
  ctx.roundRect(rx - 8, ry - 8, rw + 16, rh + 16, 26);
  ctx.fill();

  ctx.fillStyle = '#ede2c8';
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 20);
  ctx.fill();

  const tileW = 34;
  const tileH = 24;
  for (let ty = ry + 6; ty < ry + rh - 10; ty += tileH) {
    const rowOff = Math.floor((ty - ry) / tileH) % 2 === 0 ? 0 : tileW / 2;
    for (let tx = rx + 6 + rowOff; tx < rx + rw - 18; tx += tileW) {
      const shade = 224 + Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${shade}, ${shade - 12}, ${shade - 32})`;
      ctx.strokeStyle = 'rgba(138, 116, 86, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tileW - 5, tileH - 5, 5);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawPronteraPlaza(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rand: () => number,
): void {
  ctx.fillStyle = '#bfa986';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 14, 0, Math.PI * 2);
  ctx.fill();

  const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, radius);
  g.addColorStop(0, '#fbf3dc');
  g.addColorStop(0.7, '#efe2c2');
  g.addColorStop(1, '#dfd0ab');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(176, 146, 98, 0.55)';
  ctx.lineWidth = 3;
  for (const r of [110, 185, 255, radius - 10]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(166, 138, 92, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
    ctx.lineTo(cx + Math.cos(a) * (radius - 10), cy + Math.sin(a) * (radius - 10));
    ctx.stroke();
  }

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const dx = cx + Math.cos(a) * 148;
    const dy = cy + Math.sin(a) * 148;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(246, 204, 110, 0.45)' : 'rgba(130, 192, 232, 0.35)';
    ctx.beginPath();
    ctx.arc(dx, dy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 90; i++) {
    const a = rand() * Math.PI * 2;
    const d = 80 + rand() * (radius - 95);
    ctx.fillStyle = 'rgba(160, 138, 102, 0.22)';
    ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 5, 4);
  }
}

function drawShrineCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rand: () => number,
): void {
  ctx.fillStyle = '#d4b8c7';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
  ctx.fill();

  const g = ctx.createRadialGradient(cx, cy, 30, cx, cy, radius);
  g.addColorStop(0, '#fff2f7');
  g.addColorStop(0.65, '#f2e0ea');
  g.addColorStop(1, '#dfc6d6');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(224, 174, 88, 0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 170, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(218, 132, 168, 0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 14, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 65; i++) {
    const a = rand() * Math.PI * 2;
    const d = 70 + rand() * (radius - 80);
    ctx.fillStyle = '#ff9ebb';
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 4, 2.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDirtTrail(
  ctx: CanvasRenderingContext2D,
  points: [number, number][],
  width: number,
  rand: () => number,
): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = 'rgba(182, 160, 108, 0.55)';
  ctx.lineWidth = width + 18;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  ctx.strokeStyle = '#e7d5a7';
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  ctx.strokeStyle = '#f2e4bd';
  ctx.lineWidth = width * 0.62;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    for (let s = 0; s < 14; s++) {
      const t = rand();
      const px = x1 + (x2 - x1) * t + (rand() - 0.5) * width * 0.7;
      const py = y1 + (y2 - y1) * t + (rand() - 0.5) * width * 0.7;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(182, 152, 104, 0.45)' : 'rgba(255, 250, 232, 0.6)';
      ctx.beginPath();
      ctx.ellipse(px, py, 5 + rand() * 6, 3 + rand() * 4, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFlowerRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  count: number,
  rand: () => number,
): void {
  const colors = ['#fff59d', '#ffb3c6', '#ffffff', '#a5d8ff'];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) > 0.92 || Math.abs(Math.sin(a)) > 0.92) continue;
    const fx = cx + Math.cos(a) * (radius + 14);
    const fy = cy + Math.sin(a) * (radius + 14);
    drawCuteFlower(ctx, fx, fy, colors[Math.floor(rand() * colors.length)]);
  }
}

function drawWildflowers(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  rand: () => number,
  colors: string[],
): void {
  for (let i = 0; i < count; i++) {
    const fx = 60 + rand() * (w - 120);
    const fy = 60 + rand() * (h - 120);
    drawCuteFlower(ctx, fx, fy, colors[Math.floor(rand() * colors.length)]);
  }
}

function drawCuteFlower(ctx: CanvasRenderingContext2D, x: number, y: number, petalColor: string): void {
  ctx.fillStyle = petalColor;
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 3.5, y + Math.sin(a) * 3.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffd43b';
  ctx.beginPath();
  ctx.arc(x, y, 2.2, 0, Math.PI * 2);
  ctx.fill();
}
