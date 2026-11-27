import * as THREE from 'three';

export interface ProceduralTextures {
  grass: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  metalCorrugated: THREE.CanvasTexture;
  glooHex: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  roadAsphalt: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 1. Grass & Ground Detail
  const [gCan, gCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#4c7c3c';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = Math.random();
    gCtx.fillStyle = shade > 0.65 ? '#5b8e46' : shade > 0.3 ? '#436e34' : '#3a5e2d';
    gCtx.fillRect(x, y, 2, 4);
  }
  const grass = finalizeTexture(gCan, maxAniso, 36, 36, true);

  // 2. Concrete / Building Wall
  const [cCan, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#c4baa8';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 175 + Math.floor(Math.random() * 35);
    cCtx.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  cCtx.strokeStyle = 'rgba(70,60,50,0.18)';
  cCtx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(256, y);
    cCtx.stroke();
  }
  const concrete = finalizeTexture(cCan, maxAniso, 2, 2, true);

  // 3. Corrugated Industrial Metal
  const [mCan, mCtx] = makeCanvas(128, 128);
  for (let x = 0; x < 128; x += 8) {
    mCtx.fillStyle = x % 16 === 0 ? '#64748b' : '#475569';
    mCtx.fillRect(x, 0, 4, 128);
    mCtx.fillStyle = '#334155';
    mCtx.fillRect(x + 4, 0, 4, 128);
  }
  const metalCorrugated = finalizeTexture(mCan, maxAniso, 3, 2, true);

  // 4. Gloo Wall Hex Gel Texture
  const [glCan, glCtx] = makeCanvas(256, 256);
  const grad = glCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(0.5, '#0284c7');
  grad.addColorStop(1, '#0369a1');
  glCtx.fillStyle = grad;
  glCtx.fillRect(0, 0, 256, 256);
  glCtx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
  glCtx.lineWidth = 2;
  const r = 18;
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 10; col++) {
      const cx = col * r * 1.7 + (row % 2 ? r * 0.85 : 0);
      const cy = row * r * 1.45;
      glCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        const px = cx + r * 0.88 * Math.cos(a);
        const py = cy + r * 0.88 * Math.sin(a);
        if (k === 0) glCtx.moveTo(px, py);
        else glCtx.lineTo(px, py);
      }
      glCtx.closePath();
      glCtx.stroke();
    }
  }
  const glooHex = finalizeTexture(glCan, maxAniso, 2, 1, true);

  // 5. Supply Crate Wood
  const [wCan, wCtx] = makeCanvas(128, 128);
  wCtx.fillStyle = '#8b5e34';
  wCtx.fillRect(0, 0, 128, 128);
  wCtx.strokeStyle = '#5c3d22';
  wCtx.lineWidth = 6;
  wCtx.strokeRect(4, 4, 120, 120);
  wCtx.beginPath();
  wCtx.moveTo(8, 8);
  wCtx.lineTo(120, 120);
  wCtx.moveTo(120, 8);
  wCtx.lineTo(8, 120);
  wCtx.stroke();
  const crateWood = finalizeTexture(wCan, maxAniso, 1, 1, true);

  // 6. Radial Contact Shadow
  const [sCan, sCtx] = makeCanvas(128, 128);
  const rGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  rGrad.addColorStop(0, 'rgba(0,0,0,0.65)');
  rGrad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  rGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = rGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(sCan, maxAniso, 1, 1, true);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Asphalt Road
  const [rCan, rCtx] = makeCanvas(128, 128);
  rCtx.fillStyle = '#333842';
  rCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    rCtx.fillStyle = Math.random() > 0.5 ? '#3d434f' : '#292e36';
    rCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  rCtx.fillStyle = '#eab308';
  rCtx.fillRect(61, 12, 6, 36);
  rCtx.fillRect(61, 76, 6, 36);
  const roadAsphalt = finalizeTexture(rCan, maxAniso, 1, 18, true);

  return {
    grass,
    concrete,
    metalCorrugated,
    glooHex,
    crateWood,
    contactShadow,
    roadAsphalt,
  };
}
