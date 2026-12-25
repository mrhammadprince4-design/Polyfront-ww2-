import * as THREE from 'three';

export interface ProceduralTextures {
  terrainBump: THREE.CanvasTexture;
  masonryBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  alliedStar: THREE.CanvasTexture;
  axisCross: THREE.CanvasTexture;
  dispose: () => void;
}

function makeNoiseCanvas(size: number, contrast: number, seed: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(128 + (rand() - 0.5) * contrast);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Subtle blotches for low-poly micro relief
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 18;
    const lum = Math.floor(105 + rand() * 55);
    ctx.fillStyle = `rgba(${lum},${lum},${lum},0.16)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvas;
}

function makeMasonryCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const rowH = size / rows;
  let s = 918273;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const shade = Math.floor(118 + rand() * 48);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(c * colW + offset + 2, r * rowH + 2, colW - 4, rowH - 4);
    }
  }
  return canvas;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAlliedStarTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#f2efe4';
  ctx.beginPath();
  const cx = size / 2;
  const cy = size / 2;
  const spikes = 5;
  const outerR = size * 0.44;
  const innerR = size * 0.18;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / spikes - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAxisCrossTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  // White outer arms
  ctx.fillStyle = '#eceae2';
  ctx.fillRect(42, 10, 44, 108);
  ctx.fillRect(10, 42, 108, 44);
  // Dark inner cross
  ctx.fillStyle = '#1b1d20';
  ctx.fillRect(52, 18, 24, 92);
  ctx.fillRect(18, 52, 92, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const terrainBump = new THREE.CanvasTexture(makeNoiseCanvas(256, 72, 4421));
  terrainBump.wrapS = THREE.RepeatWrapping;
  terrainBump.wrapT = THREE.RepeatWrapping;
  terrainBump.repeat.set(22, 22);
  terrainBump.anisotropy = Math.min(8, maxAnisotropy);

  const masonryBump = new THREE.CanvasTexture(makeMasonryCanvas(256));
  masonryBump.wrapS = THREE.RepeatWrapping;
  masonryBump.wrapT = THREE.RepeatWrapping;
  masonryBump.repeat.set(2, 2);
  masonryBump.anisotropy = Math.min(8, maxAnisotropy);

  const contactShadow = makeContactShadowTexture();
  const alliedStar = makeAlliedStarTexture();
  const axisCross = makeAxisCrossTexture();

  return {
    terrainBump,
    masonryBump,
    contactShadow,
    alliedStar,
    axisCross,
    dispose() {
      terrainBump.dispose();
      masonryBump.dispose();
      contactShadow.dispose();
      alliedStar.dispose();
      axisCross.dispose();
    },
  };
}

export function createSkyGradientTexture(
  topHex: number,
  horizonHex: number,
  bottomHex: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  const cTop = new THREE.Color(topHex);
  const cHor = new THREE.Color(horizonHex);
  const cBot = new THREE.Color(bottomHex);
  grad.addColorStop(0.0, `#${cTop.getHexString()}`);
  grad.addColorStop(0.46, `#${cHor.getHexString()}`);
  grad.addColorStop(0.56, `#${cHor.getHexString()}`);
  grad.addColorStop(1.0, `#${cBot.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
