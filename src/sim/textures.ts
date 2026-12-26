import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-detail asphalt runway texture with threshold piano keys, centerline dashes,
 * touchdown zone bars, aiming point markers, runway numbers, and tire skid marks.
 */
export function createRunwayTexture(
  anisotropy: number,
  numSouth: string,
  numNorth: string
): THREE.CanvasTexture {
  const w = 512;
  const h = 2048;
  const [canvas, ctx] = makeCanvas(w, h);

  // Base dark asphalt
  ctx.fillStyle = '#2a2e33';
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt grain + lateral tone banding
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = 34 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.35)`;
    ctx.fillRect(x, y, 2, 2 + Math.random() * 3);
  }

  // Dark tire rubber streaks in touchdown zones
  const drawSkids = (yStart: number, yEnd: number) => {
    const grad = ctx.createLinearGradient(0, yStart, 0, yEnd);
    grad.addColorStop(0, 'rgba(12,14,17,0)');
    grad.addColorStop(0.25, 'rgba(12,14,17,0.48)');
    grad.addColorStop(0.75, 'rgba(12,14,17,0.42)');
    grad.addColorStop(1, 'rgba(12,14,17,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(w * 0.29, yStart, w * 0.14, yEnd - yStart);
    ctx.fillRect(w * 0.57, yStart, w * 0.14, yEnd - yStart);
  };
  drawSkids(140, 620);
  drawSkids(h - 620, h - 140);

  // White edge stripes
  ctx.fillStyle = '#eaeef2';
  ctx.fillRect(20, 12, 10, h - 24);
  ctx.fillRect(w - 30, 12, 10, h - 24);

  // Threshold piano keys (both ends)
  const drawThreshold = (y: number) => {
    ctx.fillStyle = '#eef2f6';
    const bars = 8;
    const gap = 14;
    const totalW = w - 104;
    const bw = (totalW - gap * (bars - 1)) / bars;
    for (let i = 0; i < bars; i++) {
      const bx = 52 + i * (bw + gap);
      ctx.fillRect(bx, y, bw, 96);
    }
  };
  drawThreshold(26);
  drawThreshold(h - 122);

  // Aiming point blocks (big white rectangles)
  ctx.fillStyle = '#edf1f5';
  ctx.fillRect(92, 310, 62, 165);
  ctx.fillRect(w - 154, 310, 62, 165);
  ctx.fillRect(92, h - 475, 62, 165);
  ctx.fillRect(w - 154, h - 475, 62, 165);

  // Centerline dashes
  ctx.fillStyle = '#eef2f6';
  for (let y = 510; y < h - 510; y += 116) {
    ctx.fillRect(w / 2 - 5, y, 10, 62);
  }

  // Touchdown zone bars
  ctx.fillStyle = '#e6ebf0';
  const drawTDZ = (y: number) => {
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(102 + i * 22, y, 13, 62);
      ctx.fillRect(w - 115 - i * 22, y, 13, 62);
    }
  };
  drawTDZ(540);
  drawTDZ(h - 602);

  // Runway numbers
  ctx.save();
  ctx.fillStyle = '#f0f4f8';
  ctx.font = 'bold 92px Outfit, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // South end (seen when heading North / -Z, bottom of texture)
  ctx.fillText(numSouth, w / 2, h - 220);
  // North end (upside down)
  ctx.translate(w / 2, 220);
  ctx.rotate(Math.PI);
  ctx.fillText(numNorth, 0, 0);
  ctx.restore();

  return configureTexture(canvas, true, anisotropy);
}

/**
 * Fine organic terrain micro-grain detail texture (tiling seamlessly).
 */
export function createTerrainDetailTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n1 = Math.sin(x * 0.19) * Math.cos(y * 0.23) * 0.5 + 0.5;
      const n2 = Math.random();
      const val = Math.floor(205 + (n1 * 0.4 + n2 * 0.6) * 50);
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = Math.max(0, val - 3);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, true, anisotropy, 64, 64);
}

/**
 * Soft fluffy radial cloud puff sprite texture for volumetric-style 3D cloud layers.
 */
export function createCloudPuffTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 128, y: 128, r: 90, a: 0.72 },
    { x: 88, y: 138, r: 64, a: 0.56 },
    { x: 170, y: 135, r: 68, a: 0.58 },
    { x: 112, y: 98, r: 58, a: 0.48 },
    { x: 152, y: 102, r: 56, a: 0.46 },
    { x: 128, y: 155, r: 60, a: 0.45 },
  ];

  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y - 10, p.r * 0.08, p.x, p.y, p.r);
    g.addColorStop(0, `rgba(255,255,255,${p.a})`);
    g.addColorStop(0.55, `rgba(242,246,252,${p.a * 0.58})`);
    g.addColorStop(1, 'rgba(220,230,242,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Building facade texture with subtle daytime window grid & warm emissive map.
 */
export function createBuildingFacadeTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 128;
  const h = 256;
  const [cDay, ctxDay] = makeCanvas(w, h);
  const [cNight, ctxNight] = makeCanvas(w, h);

  ctxDay.fillStyle = '#aeb8c4';
  ctxDay.fillRect(0, 0, w, h);
  ctxNight.fillStyle = '#000000';
  ctxNight.fillRect(0, 0, w, h);

  const cols = 6;
  const rows = 16;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cw + 3;
      const wy = r * rh + 4;
      const ww = cw - 6;
      const wh = rh - 8;
      const lit = Math.random() > 0.42;
      ctxDay.fillStyle = Math.random() > 0.5 ? '#2c4157' : '#3a536d';
      ctxDay.fillRect(wx, wy, ww, wh);
      if (lit) {
        const warm = Math.random() > 0.35;
        ctxNight.fillStyle = warm ? '#ffcf86' : '#cbe4ff';
        ctxNight.fillRect(wx, wy, ww, wh);
      }
    }
  }

  return {
    map: configureTexture(cDay, true, anisotropy, 1, 1),
    emissiveMap: configureTexture(cNight, true, anisotropy, 1, 1),
  };
}

/**
 * Soft radial light glow sprite for airport runway lights, beacons, and wingtip strobes.
 */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Fuselage subtle panel seams + cabin window strip texture for Horizon 737.
 */
export function createAirlinerHullTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.fillStyle = '#f4f6f9';
  ctx.fillRect(0, 0, w, h);

  // Subtle navy belly cheatline
  ctx.fillStyle = '#0f2947';
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Sky-blue sweeping pinstripe
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, h * 0.63, w, h * 0.055);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, h * 0.59, w, h * 0.025);

  // Panel seam lines
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Passenger cabin windows
  ctx.fillStyle = '#102033';
  for (let x = 140; x < 880; x += 22) {
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, h * 0.42, 10, 15, 4);
    } else {
      ctx.rect(x, h * 0.42, 10, 15);
    }
    ctx.fill();
  }

  return configureTexture(canvas, true, anisotropy);
}

/**
 * 4-lane urban asphalt road texture (oriented along canvas Y / mesh Z).
 * Includes asphalt micro-grain, subtle tire wear tracks, white shoulder edge lines,
 * dashed white lane dividers, and a double-yellow center line.
 */
export function createCityRoadTexture(anisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w, h);

  // Dark weathered urban asphalt base
  ctx.fillStyle = '#2d3239';
  ctx.fillRect(0, 0, w, h);

  // Micro-grain asphalt texture
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = 36 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.32)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Faint tire wear tracks in each of the 4 lanes
  const laneCenters = [w * 0.16, w * 0.36, w * 0.64, w * 0.84];
  ctx.fillStyle = 'rgba(15,18,22,0.18)';
  for (const cx of laneCenters) {
    ctx.fillRect(cx - 12, 0, 8, h);
    ctx.fillRect(cx + 4, 0, 8, h);
  }

  // Crisp white shoulder edge lines
  ctx.fillStyle = '#e5e9ef';
  ctx.fillRect(10, 0, 6, h);
  ctx.fillRect(w - 16, 0, 6, h);

  // Dashed white lane dividers (separating outer and inner lanes on both sides)
  ctx.fillStyle = 'rgba(232,237,242,0.88)';
  for (let y = 32; y < h; y += 128) {
    ctx.fillRect(w * 0.26 - 2.5, y, 5, 64);
    ctx.fillRect(w * 0.74 - 2.5, y, 5, 64);
  }

  // Double solid yellow center divider
  ctx.fillStyle = '#eab308';
  ctx.fillRect(w * 0.5 - 7, 0, 5, h);
  ctx.fillRect(w * 0.5 + 2, 0, 5, h);

  return configureTexture(canvas, true, anisotropy, 1, 1);
}

/**
 * 4-way urban intersection texture with weathered asphalt, zebra crosswalk bars,
 * and right-hand approach stop lines.
 */
export function createIntersectionTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = '#2d3239';
  ctx.fillRect(0, 0, size, size);

  // Subtle asphalt grain
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 36 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 5},0.3)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle darker worn center box
  const wear = ctx.createRadialGradient(size / 2, size / 2, 24, size / 2, size / 2, 210);
  wear.addColorStop(0, 'rgba(18,21,26,0.22)');
  wear.addColorStop(1, 'rgba(18,21,26,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, size, size);

  // Subtle crosswalk zebra stripes on all 4 sides
  ctx.fillStyle = '#e8edf2';
  const stripeLen = 58;
  const stripeW = 20;
  const stripeStep = 44;
  const inset = 14;
  for (let pos = 54; pos <= size - 74; pos += stripeStep) {
    // North & South crosswalks
    ctx.fillRect(pos, inset, stripeW, stripeLen);
    ctx.fillRect(pos, size - inset - stripeLen, stripeW, stripeLen);
    // West & East crosswalks
    ctx.fillRect(inset, pos, stripeLen, stripeW);
    ctx.fillRect(size - inset - stripeLen, pos, stripeLen, stripeW);
  }

  // Matching corner edge ticks so shoulder lines terminate cleanly
  ctx.fillStyle = 'rgba(229,233,239,0.75)';
  ctx.fillRect(20, 0, 12, inset);
  ctx.fillRect(size - 32, 0, 12, inset);
  ctx.fillRect(20, size - inset, 12, inset);
  ctx.fillRect(size - 32, size - inset, 12, inset);
  ctx.fillRect(0, 20, inset, 12);
  ctx.fillRect(0, size - 32, inset, 12);
  ctx.fillRect(size - inset, 20, inset, 12);
  ctx.fillRect(size - inset, size - 32, inset, 12);

  return configureTexture(canvas, true, anisotropy, 1, 1);
}

