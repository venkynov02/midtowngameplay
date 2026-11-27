import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  buildingGlass: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  buildingBrick: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  buildingDeco: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture };
  tennisCourt: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  makeSignTexture: (title: string, subtitle: string, bgColor: string, accentColor: string) => THREE.CanvasTexture;
}

function finalizeColorTex(tex: THREE.CanvasTexture, anisotropy: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. NYC Asphalt Road Texture
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = '#24272c';
  rctx.fillRect(0, 0, 512, 512);
  // Aggregate noise
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 24);
    rctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Subtle tire wear tracks
  rctx.fillStyle = 'rgba(14, 16, 20, 0.25)';
  rctx.fillRect(105, 0, 55, 512);
  rctx.fillRect(352, 0, 55, 512);
  const asphalt = finalizeColorTex(new THREE.CanvasTexture(roadCanvas), maxAnisotropy, 18, 18);

  // 2. NYC Concrete Sidewalk Slab Texture
  const sideCanvas = document.createElement('canvas');
  sideCanvas.width = 256;
  sideCanvas.height = 256;
  const sctx = sideCanvas.getContext('2d')!;
  sctx.fillStyle = '#7e8287';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const v = 112 + Math.floor(Math.random() * 26);
    sctx.fillStyle = `rgb(${v},${v},${v - 2})`;
    sctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  sctx.strokeStyle = 'rgba(42, 44, 48, 0.5)';
  sctx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    sctx.beginPath();
    sctx.moveTo(g, 0);
    sctx.lineTo(g, 256);
    sctx.stroke();
    sctx.beginPath();
    sctx.moveTo(0, g);
    sctx.lineTo(256, g);
    sctx.stroke();
  }
  const sidewalk = finalizeColorTex(new THREE.CanvasTexture(sideCanvas), maxAnisotropy, 2, 2);

  // 3. Building Facades (Diffuse + Night Emissive Window Maps)
  function createFacade(
    baseBg: string,
    frameColor: string,
    cols: number,
    rows: number,
    litChance: number,
    warmTint: boolean
  ) {
    const diff = document.createElement('canvas');
    diff.width = 256;
    diff.height = 512;
    const dctx = diff.getContext('2d')!;
    dctx.fillStyle = baseBg;
    dctx.fillRect(0, 0, 256, 512);

    const em = document.createElement('canvas');
    em.width = 256;
    em.height = 512;
    const ectx = em.getContext('2d')!;
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 256, 512);

    const padX = 12;
    const padY = 14;
    const cellW = (256 - padX * 2) / cols;
    const cellH = (512 - padY * 2) / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = padX + c * cellW + 3;
        const wy = padY + r * cellH + 4;
        const ww = cellW - 6;
        const wh = cellH - 8;

        // Diffuse glass pane
        dctx.fillStyle = frameColor;
        dctx.fillRect(wx - 1, wy - 1, ww + 2, wh + 2);
        dctx.fillStyle = warmTint ? '#1f2b38' : '#25394d';
        dctx.fillRect(wx, wy, ww, wh);

        // Specular sky reflection hint
        dctx.fillStyle = 'rgba(170, 210, 240, 0.14)';
        dctx.fillRect(wx, wy, ww, wh * 0.45);

        // Emissive window at night
        if (Math.random() < litChance) {
          const palette = warmTint
            ? ['#ffd89b', '#ffe6b8', '#f6b97a', '#d8e8ff']
            : ['#cfe7ff', '#ffe2a8', '#b9dcff', '#fff0cc'];
          ectx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
          ectx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        }
      }
    }

    const map = finalizeColorTex(new THREE.CanvasTexture(diff), maxAnisotropy, 1, 1);
    const emissiveMap = finalizeColorTex(new THREE.CanvasTexture(em), maxAnisotropy, 1, 1);
    return { map, emissiveMap };
  }

  const buildingGlass = createFacade('#1d2733', '#121820', 6, 14, 0.58, false);
  const buildingBrick = createFacade('#6d3b2e', '#2a1d19', 4, 10, 0.48, true);
  const buildingDeco = createFacade('#8a8174', '#38332c', 5, 12, 0.52, true);

  // 4. US Open Style Midtown Tennis Court Texture
  const tc = document.createElement('canvas');
  tc.width = 512;
  tc.height = 1024;
  const tctx = tc.getContext('2d')!;
  // Outer green apron
  tctx.fillStyle = '#255c42';
  tctx.fillRect(0, 0, 512, 1024);
  // Inner blue playing court
  const courtX = 76;
  const courtY = 128;
  const courtW = 360;
  const courtH = 768;
  tctx.fillStyle = '#1e5aa8';
  tctx.fillRect(courtX, courtY, courtW, courtH);
  // Crisp white lines
  tctx.strokeStyle = '#f8fafc';
  tctx.lineWidth = 6;
  // Outer doubles perimeter
  tctx.strokeRect(courtX, courtY, courtW, courtH);
  // Singles sidelines
  const singlesInset = 44;
  tctx.beginPath();
  tctx.moveTo(courtX + singlesInset, courtY);
  tctx.lineTo(courtX + singlesInset, courtY + courtH);
  tctx.moveTo(courtX + courtW - singlesInset, courtY);
  tctx.lineTo(courtX + courtW - singlesInset, courtY + courtH);
  tctx.stroke();
  // Service lines
  const netY = courtY + courtH / 2;
  const serviceDist = 175;
  tctx.beginPath();
  tctx.moveTo(courtX + singlesInset, netY - serviceDist);
  tctx.lineTo(courtX + courtW - singlesInset, netY - serviceDist);
  tctx.moveTo(courtX + singlesInset, netY + serviceDist);
  tctx.lineTo(courtX + courtW - singlesInset, netY + serviceDist);
  // Center service line
  tctx.moveTo(256, netY - serviceDist);
  tctx.lineTo(256, netY + serviceDist);
  // Center marks on baselines
  tctx.moveTo(256, courtY);
  tctx.lineTo(256, courtY + 14);
  tctx.moveTo(256, courtY + courtH);
  tctx.lineTo(256, courtY + courtH - 14);
  tctx.stroke();
  const tennisCourt = finalizeColorTex(new THREE.CanvasTexture(tc), maxAnisotropy);

  // 5. Soft Radial Contact Shadow Texture
  const sh = document.createElement('canvas');
  sh.width = 128;
  sh.height = 128;
  const shCtx = sh.getContext('2d')!;
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sh);

  // 6. Storefront Sign Texture Factory
  const makeSignTexture = (title: string, subtitle: string, bgColor: string, accentColor: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 48);

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle, 256, 92);

    return finalizeColorTex(new THREE.CanvasTexture(c), maxAnisotropy);
  };

  return {
    asphalt,
    sidewalk,
    buildingGlass,
    buildingBrick,
    buildingDeco,
    tennisCourt,
    contactShadow,
    makeSignTexture,
  };
}
