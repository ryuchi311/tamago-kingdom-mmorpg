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
 * Generates a rich, sunlit storybook Ragnarok Online ground map texture
 * directly onto an HTML canvas and registers it with Phaser's texture cache.
 */
export function ensureMapGroundTexture(scene: Phaser.Scene, map: MapDef): string {
  const key = `ground_${map.id}`;
  if (scene.textures.exists(key)) return key;

  const canvasTex = scene.textures.createCanvas(key, map.width, map.height);
  if (!canvasTex) return key;
  const ctx = canvasTex.getContext();
  const rand = seededRandom(map.id === 'tamago_town' ? 101 : map.id === 'sunny_field' ? 202 : 303);

  // 1. Base painterly grass gradient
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
    // Sakura Shrine enchanted spring moss
    grad.addColorStop(0, '#9bd98d');
    grad.addColorStop(0.5, '#86cb82');
    grad.addColorStop(1, '#77be7c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, map.width, map.height);

  // 2. Soft sunlit grass patches & clover variation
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

  // 3. Cute hand-drawn grass blades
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

  // 4. Theme-specific stone plazas, walkways, & borders
  if (map.theme === 'town') {
    drawCobblePath(ctx, 800, 110, 800, 1100, 150, rand);
    drawCobblePath(ctx, 180, 650, 1490, 650, 150, rand);
    drawPronteraPlaza(ctx, 800, 650, 315, rand);
    // Decorative cozy garden stone curbs
    drawFlowerRing(ctx, 800, 650, 330, 36, rand);
  } else if (map.theme === 'meadow') {
    // Winding warm sandy-stone trail connecting Town (west) -> Sakura Shrine (north) & meadow loop
    drawDirtTrail(ctx, [
      [90, 650],
      [420, 660],
      [760, 560],
      [920, 340],
      [920, 95],
    ], 110, rand);
    drawDirtTrail(ctx, [
      [760, 560],
      [1120, 740],
      [1460, 680],
    ], 86, rand);
    // Cute wildflowers scattered across the meadow
    drawWildflowers(ctx, map.width, map.height, 140, rand, ['#fff7ae', '#ffb3c6', '#ffffff', '#bde0fe']);
  } else {
    // Sakura Shrine: stepping stone path + mystic blossom shrine ring at King Eggy's court
    drawDirtTrail(ctx, [
      [800, 1130],
      [800, 740],
      [800, 450],
    ], 116, rand);
    drawDirtTrail(ctx, [
      [800, 820],
      [1150, 910],
      [1460, 960],
    ], 92, rand);
    drawShrineCircle(ctx, 800, 450, 270, rand);
    // Pink fallen sakura petals carpeting the ground!
    drawWildflowers(ctx, map.width, map.height, 260, rand, ['#ffc2d4', '#ff9ebb', '#ffe5ec', '#ffffff']);
  }

  // 5. Soft border hedge vignette around outer edges of the map
  ctx.strokeStyle = 'rgba(42, 92, 42, 0.42)';
  ctx.lineWidth = 34;
  ctx.strokeRect(10, 10, map.width - 20, map.height - 20);

  canvasTex.refresh();
  return key;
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

  // Outer warm stone curb
  ctx.fillStyle = '#c9b796';
  ctx.beginPath();
  ctx.roundRect(rx - 8, ry - 8, rw + 16, rh + 16, 26);
  ctx.fill();

  // Inner cream cobblestone base
  ctx.fillStyle = '#ede2c8';
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 20);
  ctx.fill();

  // Individual cute rounded cobblestone pavers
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
  // Outer carved stone rim
  ctx.fillStyle = '#bfa986';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 14, 0, Math.PI * 2);
  ctx.fill();

  // Main sunlit Prontera plaza stone
  const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, radius);
  g.addColorStop(0, '#fbf3dc');
  g.addColorStop(0.7, '#efe2c2');
  g.addColorStop(1, '#dfd0ab');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Ornate concentric Ragnarok mosaic rings
  ctx.strokeStyle = 'rgba(176, 146, 98, 0.55)';
  ctx.lineWidth = 3;
  for (const r of [110, 185, 255, radius - 10]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Radial sunburst stone joints
  ctx.strokeStyle = 'rgba(166, 138, 92, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
    ctx.lineTo(cx + Math.cos(a) * (radius - 10), cy + Math.sin(a) * (radius - 10));
    ctx.stroke();
  }

  // Golden pastel diamond tiles in the inner ring
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const dx = cx + Math.cos(a) * 148;
    const dy = cy + Math.sin(a) * 148;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(246, 204, 110, 0.45)' : 'rgba(130, 192, 232, 0.35)';
    ctx.beginPath();
    ctx.arc(dx, dy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle tile speckles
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

  // Soft grassy edge blend
  ctx.strokeStyle = 'rgba(182, 160, 108, 0.55)';
  ctx.lineWidth = width + 18;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Warm sandy path
  ctx.strokeStyle = '#e7d5a7';
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Inner sunlit center
  ctx.strokeStyle = '#f2e4bd';
  ctx.lineWidth = width * 0.62;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();

  // Cute stepping pebbles along segments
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
    // Skip paths (N, S, E, W)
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
