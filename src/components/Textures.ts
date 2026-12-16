import * as THREE from 'three';
import { coastTile } from './CoastMaterials';
import { COAST_SUN } from '../game/worldMath';

const TEX_ANISOTROPY = 8;

function makeSeededRand(seedInit: number) {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  clampT = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = TEX_ANISOTROPY;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

/**
 * Generates a one-time PMREM environment map from a rich procedural sunlit sky/ocean scene.
 * Gives clearcoat car paint, glass skyscrapers, chrome rides, and water realistic reflections at 0ms/frame.
 */
export function createProceduralEnvMap(gl: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(50, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { uSunDir: { value: COAST_SUN } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uSunDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 dir = normalize(vDir);
        float y = dir.y;
        vec3 zenith = vec3(0.032, 0.165, 0.36);
        vec3 midSky = vec3(0.18, 0.44, 0.72);
        vec3 horizon = vec3(0.76, 0.87, 0.94);
        vec3 warmRim = vec3(1.0, 0.88, 0.68);
        vec3 oceanBounce = vec3(0.04, 0.24, 0.32);
        vec3 sandBounce = vec3(0.32, 0.28, 0.21);

        vec3 col;
        if (y >= 0.0) {
          col = mix(horizon, midSky, smoothstep(0.0, 0.32, y));
          col = mix(col, zenith, pow(smoothstep(0.15, 1.0, y), 0.78));
          // Soft sunlit cloud puffs in environment reflection for realistic car/glass highlights
          vec2 cuv = dir.xz / (y + 0.22) * 1.4;
          float c = noise(cuv * 2.1) * 0.65 + noise(cuv * 4.8) * 0.35;
          float cloudMask = smoothstep(0.54, 0.78, c) * smoothstep(0.04, 0.24, y) * (1.0 - smoothstep(0.65, 0.95, y));
          col = mix(col, vec3(1.05, 1.03, 0.98), cloudMask * 0.45);
        } else {
          float landMix = smoothstep(-0.08, -0.52, y) * 0.38;
          vec3 ground = mix(oceanBounce, sandBounce, landMix);
          col = mix(horizon * 0.72, ground, pow(-y, 0.42));
        }

        vec3 sunDir = normalize(uSunDir);
        float sunDot = max(dot(dir, sunDir), 0.0);
        col += warmRim * pow(sunDot, 6.0) * 0.28 * pow(1.0 - abs(y), 2.5);
        col += vec3(1.0, 0.95, 0.82) * pow(sunDot, 36.0) * 1.6;
        col += vec3(1.0, 0.98, 0.92) * pow(sunDot, 220.0) * 4.8;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  const rt = pmrem.fromScene(envScene, 0.018);
  skyGeo.dispose();
  skyMat.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * Architectural Glass Curtain-Wall Skyscraper PBR with warm lit interior depth,
 * brushed anodized mullions, spandrel shadow bands, and crisp roughness contrast.
 */
export function createSkyscraperPBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  // Deep architectural slate-blue & steel-teal curtain-wall sky-tinted base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#24364e');
  bg.addColorStop(0.42, '#142033');
  bg.addColorStop(1, '#09111e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Ultra-glossy architectural glass baseline
  rCtx.fillStyle = 'rgb(14,14,14)';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(108);
  const cols = 16;
  const rows = 32;
  const bayW = w / cols; // 32px
  const rowH = h / rows; // 32px

  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const isMechanicalFloor = row === 15 || row === 31;
    const floorSuiteActive = rand() > 0.68;
    const floorWarmth = rand();

    for (let col = 0; col < cols; col++) {
      const x = col * bayW;
      const r = rand();

      if (isMechanicalFloor) {
        ctx.fillStyle = '#0d1524';
        ctx.fillRect(x + 2, y + 4, bayW - 3, rowH - 5);
        ctx.fillStyle = '#3b4c63';
        for (let ly = y + 6; ly < y + rowH - 3; ly += 4) {
          ctx.fillRect(x + 3, ly, bayW - 5, 1.5);
        }
        rCtx.fillStyle = 'rgb(175,175,175)';
        rCtx.fillRect(x + 2, y + 4, bayW - 3, rowH - 5);
        continue;
      }

      // Per-pane sky reflection gradient (slight panel-to-panel tilt variance like real curtain walls)
      const g = ctx.createLinearGradient(x, y + 4, x + bayW * 0.4, y + rowH - 1);
      if (r > 0.62) {
        g.addColorStop(0, '#44607f');
        g.addColorStop(0.45, '#253952');
        g.addColorStop(1, '#101b2c');
      } else if (r > 0.25) {
        g.addColorStop(0, '#2c4460');
        g.addColorStop(0.55, '#192a40');
        g.addColorStop(1, '#0c1524');
      } else {
        g.addColorStop(0, '#1f3248');
        g.addColorStop(1, '#09101b');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x + 2, y + 4, bayW - 3, rowH - 5);

      // Subtle architectural interior depth (recessed floor slab + silhouette desk/column)
      const isLit = r > 0.78 || (floorSuiteActive && r > 0.52);
      if (isLit) {
        const warmSuite = floorWarmth > 0.22;
        const ceilGrad = ctx.createLinearGradient(x, y + 5, x, y + rowH - 2);
        if (warmSuite) {
          ceilGrad.addColorStop(0, 'rgba(255, 246, 206, 0.76)');
          ceilGrad.addColorStop(0.38, 'rgba(253, 214, 134, 0.44)');
          ceilGrad.addColorStop(0.75, 'rgba(180, 128, 72, 0.24)');
          ceilGrad.addColorStop(1, 'rgba(24, 32, 48, 0.28)');
        } else {
          ceilGrad.addColorStop(0, 'rgba(224, 244, 255, 0.62)');
          ceilGrad.addColorStop(0.45, 'rgba(147, 210, 245, 0.30)');
          ceilGrad.addColorStop(1, 'rgba(15, 23, 42, 0.25)');
        }
        ctx.fillStyle = ceilGrad;
        ctx.fillRect(x + 3, y + 5, bayW - 5, rowH - 7);

        // Recessed linear LED office ceiling troffer
        ctx.fillStyle = warmSuite ? 'rgba(255, 252, 235, 0.88)' : 'rgba(240, 249, 255, 0.82)';
        ctx.fillRect(x + 5, y + 6, bayW - 9, 2);

        // Subtle silhouetted interior desk / partition in lower third for parallax depth
        if (rand() > 0.42) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
          ctx.fillRect(x + 4, y + rowH - 9, (bayW - 8) * (0.4 + rand() * 0.5), 6);
        }
      } else if (r > 0.35) {
        // Subtle partially lowered solar roller blind at top of unlit office
        const blindH = 4 + Math.floor(rand() * 7);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.fillRect(x + 3, y + 5, bayW - 5, blindH);
      }

      // Diagonal specular sky glint stripe across glass pane
      ctx.fillStyle = 'rgba(191, 219, 254, 0.12)';
      ctx.beginPath();
      ctx.moveTo(x + 3, y + 5);
      ctx.lineTo(x + bayW * 0.56, y + 5);
      ctx.lineTo(x + bayW * 0.30, y + rowH - 2);
      ctx.lineTo(x + 3, y + rowH - 2);
      ctx.closePath();
      ctx.fill();

      // Fine secondary center sub-mullion
      ctx.fillStyle = '#1b2738';
      ctx.fillRect(x + bayW * 0.5, y + 4, 1, rowH - 5);
    }
  }

  // Structural spandrel bands between floors (dark anodized slate + upper bevel glint)
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    ctx.fillStyle = '#0c1322';
    ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, y + 4, w, 1);
    rCtx.fillStyle = 'rgb(142,142,142)';
    rCtx.fillRect(0, y, w, 5);
  }

  // Brushed silver-charcoal vertical structural mullions
  for (let col = 0; col < cols; col++) {
    const x = col * bayW;
    ctx.fillStyle = '#2b394d';
    ctx.fillRect(x, 0, 2, h);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x, 0, 0.85, h);
    rCtx.fillStyle = 'rgb(120,120,120)';
    rCtx.fillRect(x, 0, 2, h);
  }

  return {
    map: configureTexture(cColor, 2, 2, true),
    roughnessMap: configureTexture(cRough, 2, 2, false),
  };
}

/**
 * Warm Venetian Stucco Palazzo Facade PBR with plaster trowel grain, travertine cornices,
 * louvered shutters, and arched windows with warm interior glow.
 */
export function createPalazzoPBR(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#f5e8d4');
  grad.addColorStop(0.5, '#eddcc4');
  grad.addColorStop(1, '#e1ccb0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(404);
  // Venetian lime-plaster trowel mottling
  for (let i = 0; i < 2400; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.48 ? 'rgba(175,132,90,0.08)' : 'rgba(255,252,245,0.10)';
    ctx.fillRect(x, y, 3 + rand() * 5, 2 + rand() * 4);
  }

  // Molded travertine cornice bands with drop shadow
  for (let y = 0; y < h; y += 128) {
    ctx.fillStyle = '#f8f1e6';
    ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = '#d4c3ab';
    ctx.fillRect(0, y + 4, w, 7);
    ctx.fillStyle = 'rgba(72, 54, 38, 0.34)';
    ctx.fillRect(0, y + 11, w, 3);
  }

  // Arched Italian windows with louvered olive shutters & warm interior depth
  for (let row = 0; row < 4; row++) {
    const wy = row * 128 + 30;
    for (let col = 0; col < 6; col++) {
      const wx = col * 85 + 22;

      // Louvered shutters
      for (const sx of [wx - 11, wx + 40]) {
        ctx.fillStyle = '#2f4f1c';
        ctx.fillRect(sx, wy + 12, 9, 58);
        ctx.fillStyle = '#1e3611';
        for (let ly = wy + 15; ly < wy + 68; ly += 4) {
          ctx.fillRect(sx + 1, ly, 7, 1.5);
        }
      }

      // Carved stone frame & keystone
      ctx.fillStyle = '#efe5d6';
      ctx.fillRect(wx - 3, wy - 2, 44, 75);
      ctx.fillStyle = '#c8b8a1';
      ctx.fillRect(wx - 5, wy + 71, 48, 4);

      // Arched opening with warm interior depth or sky reflection
      const lit = rand() > 0.52;
      ctx.save();
      ctx.beginPath();
      ctx.arc(wx + 19, wy + 18, 17, Math.PI, 0);
      ctx.lineTo(wx + 36, wy + 70);
      ctx.lineTo(wx + 2, wy + 70);
      ctx.closePath();
      const winGrad = ctx.createLinearGradient(wx, wy, wx, wy + 70);
      if (lit) {
        winGrad.addColorStop(0, '#fef3c7');
        winGrad.addColorStop(0.55, '#f59e0b');
        winGrad.addColorStop(1, '#78350f');
      } else {
        winGrad.addColorStop(0, '#3b526b');
        winGrad.addColorStop(0.6, '#1e293b');
        winGrad.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = winGrad;
      ctx.fill();
      ctx.restore();

      // Delicate sash muntins
      ctx.fillStyle = '#d6cab8';
      ctx.fillRect(wx + 18, wy + 1, 2, 69);
      ctx.fillRect(wx + 2, wy + 34, 34, 2);
    }
  }

  return configureTexture(canvas, 1, 1, true);
}

export function createLimestonePBR() {
  return coastTile('shellstone', 3, 3);
}

export function createBoardwalkWoodPBR() {
  return coastTile('timber', 14, 24);
}

export function createShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.58)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.26)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

export function createAsphaltRoadTexture(markings = true) {
  return markings ? coastTile('avenue', 1, 14) : coastTile('coast');
}

export function createAsphaltRoughnessTexture() {
  return coastTile('avenue-rough', 1, 14);
}

// Periodic central differences on the two small procedural roof height maps.
function createNormalMapFromCanvas(source: HTMLCanvasElement, strength: number, repeatX: number, repeatY: number) {
  const { width, height } = source;
  const data = source.getContext('2d')!.getImageData(0, 0, width, height).data;
  const result = document.createElement('canvas');
  result.width = width;
  result.height = height;
  const ctx = result.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  const sample = (x: number, y: number) => data[((y + height) % height * width + (x + width) % width) * 4];
  const scale = strength / 510;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x);
    const dx = (sample(x - 1, y) - sample(x + 1, y)) * scale;
    const dy = (sample(x, y + 1) - sample(x, y - 1)) * scale;
    const norm = 127 / Math.sqrt(1 + dx * dx + dy * dy);
    image.data[i] = 128 + dx * norm;
    image.data[i + 1] = 128 + dy * norm;
    image.data[i + 2] = 128 + norm;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return configureTexture(result, repeatX, repeatY, false);
}

export function createBarkPBR() {
  return { map: coastTile('palm', 1, 3), normalMap: coastTile('palm-normal', 1, 3) };
}

/**
 * 1. Art Deco Carved Limestone & Bronze Spandrel Office Facade PBR
 */
export function createArtDecoLimestonePBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#e7dfd3';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(192,192,192)';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(212);
  for (let y = 0; y < h; y += 16) {
    const offset = ((y / 16) % 2) * 21;
    for (let x = -32; x < w + 32; x += 42) {
      const shade = 218 + Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${shade},${shade - 6},${shade - 16})`;
      ctx.fillRect(x + offset + 1, y + 1, 40, 14);
    }
  }

  for (let cy = 0; cy < h; cy += 256) {
    ctx.fillStyle = '#f8f2e8';
    ctx.fillRect(0, cy, w, 6);
    ctx.fillStyle = '#a89a86';
    ctx.fillRect(0, cy + 6, w, 3.5);
  }

  const cols = 12;
  const rows = 28;
  const bayW = w / cols;
  const rowH = h / rows;

  for (let col = 0; col < cols; col++) {
    const bx = Math.round(col * bayW);
    const nextBx = Math.round((col + 1) * bayW);
    const bw = nextBx - bx;

    // Fluted Indiana limestone pilaster with sunlit edge highlight
    ctx.fillStyle = '#f5efe4';
    ctx.fillRect(bx, 0, 10, h);
    ctx.fillStyle = '#c4b6a1';
    ctx.fillRect(bx + 3, 0, 1.5, h);
    ctx.fillRect(bx + 6.5, 0, 1.5, h);
    ctx.fillStyle = 'rgba(84, 72, 58, 0.25)';
    ctx.fillRect(bx + 9.5, 0, 1.5, h);

    const winX = bx + 11;
    const winW = bw - 13;

    for (let row = 0; row < rows; row++) {
      const by = Math.round(row * rowH) + 3;
      const winH = Math.round(rowH) - 12;

      // Cast-bronze Art Deco spandrel medallion panel
      ctx.fillStyle = '#2d241b';
      ctx.fillRect(winX, by + winH + 1, winW, 8);
      ctx.strokeStyle = '#927858';
      ctx.lineWidth = 1;
      ctx.strokeRect(winX + 2, by + winH + 2.5, winW - 4, 5);
      rCtx.fillStyle = 'rgb(112,112,112)';
      rCtx.fillRect(winX, by + winH + 1, winW, 8);

      // Recessed dark-bronze window jamb
      ctx.fillStyle = '#181412';
      ctx.fillRect(winX, by, winW, winH);

      const r = rand();
      const winGrad = ctx.createLinearGradient(winX, by + 2, winX, by + winH - 2);
      winGrad.addColorStop(0, '#3a4f69');
      winGrad.addColorStop(0.55, '#1e2c40');
      winGrad.addColorStop(1, '#0e1726');
      ctx.fillStyle = winGrad;
      ctx.fillRect(winX + 2, by + 2, winW - 4, winH - 4);

      if (r > 0.76) {
        const glowGrad = ctx.createLinearGradient(winX, by + 2, winX, by + winH - 2);
        glowGrad.addColorStop(0, 'rgba(255, 245, 200, 0.72)');
        glowGrad.addColorStop(0.5, 'rgba(253, 218, 128, 0.38)');
        glowGrad.addColorStop(1, 'rgba(42, 32, 22, 0.22)');
        ctx.fillStyle = glowGrad;
        ctx.fillRect(winX + 2, by + 2, winW - 4, winH - 4);
      }

      rCtx.fillStyle = 'rgb(22,22,22)';
      rCtx.fillRect(winX + 2, by + 2, winW - 4, winH - 4);

      ctx.fillStyle = '#1c1917';
      ctx.fillRect(winX + Math.floor(winW * 0.5) - 1, by + 1, 2, winH - 2);
      ctx.fillRect(winX + 1, by + Math.floor(winH * 0.42), winW - 2, 1.5);
    }
  }

  return {
    map: configureTexture(cColor, 2, 2, true),
    roughnessMap: configureTexture(cRough, 2, 2, false),
  };
}

/**
 * 2. Classic Urban Red/Terracotta & Brownstone Brick Residential PBR
 */
export function createBrickResidentialPBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#cfc6b8';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(214,214,214)';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(616);
  const brickH = 6;
  const brickW = 16;
  for (let y = 0; y < h; y += brickH) {
    const rowOffset = ((y / brickH) % 2) * (brickW / 2);
    for (let x = -brickW; x < w + brickW; x += brickW) {
      const kiln = rand();
      const r = 122 + Math.floor(kiln * 48);
      const g = 48 + Math.floor(kiln * 28);
      const b = 34 + Math.floor(kiln * 20);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + rowOffset + 1, y + 1, brickW - 2, brickH - 2);
    }
  }

  // Carved cream limestone belt courses with underside shadow
  ctx.fillStyle = '#ede5d8';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillRect(0, 252, w, 6);
  ctx.fillStyle = '#8f8476';
  ctx.fillRect(0, 10, w, 2);
  ctx.fillRect(0, 258, w, 2);

  const cols = 8;
  const rows = 8;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let row = 0; row < rows; row++) {
    const wy = row * cellH + 14;
    const winH = 38;
    for (let col = 0; col < cols; col++) {
      const wx = col * cellW + 14;
      const winW = 36;

      // Stone keystone lintel & projecting sill
      ctx.fillStyle = '#f0e8db';
      ctx.fillRect(wx - 3, wy - 5, winW + 6, 5);
      ctx.fillRect(wx - 4, wy + winH, winW + 8, 4);
      ctx.fillStyle = '#8a7f72';
      ctx.fillRect(wx - 4, wy + winH + 4, winW + 8, 2);

      ctx.fillStyle = '#1c1917';
      ctx.fillRect(wx, wy, winW, winH);

      const lit = rand() > 0.72;
      const g = ctx.createLinearGradient(wx, wy + 2, wx, wy + winH - 2);
      g.addColorStop(0, '#364a63');
      g.addColorStop(0.55, '#1d2a3d');
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);

      if (lit) {
        const lg = ctx.createLinearGradient(wx, wy + 2, wx, wy + winH - 2);
        lg.addColorStop(0, 'rgba(254, 243, 199, 0.72)');
        lg.addColorStop(0.65, 'rgba(251, 191, 36, 0.34)');
        lg.addColorStop(1, 'rgba(92, 48, 20, 0.25)');
        ctx.fillStyle = lg;
        ctx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);
      }

      rCtx.fillStyle = 'rgb(22,22,22)';
      rCtx.fillRect(wx + 2, wy + 2, winW - 4, winH - 4);

      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(wx + Math.floor(winW * 0.5) - 1, wy + 2, 1.5, winH - 4);
      ctx.fillRect(wx + 2, wy + Math.floor(winH * 0.5) - 1, winW - 4, 2);
    }
  }

  return {
    map: configureTexture(cColor, 2, 2, true),
    roughnessMap: configureTexture(cRough, 2, 2, false),
  };
}

/**
 * 3. Architectural Board-Formed Concrete & Brushed Anodized Steel PBR
 */
export function createModernConcreteSteelPBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(168,168,168)';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(707);
  for (let py = 0; py < h; py += 32) {
    for (let px = 0; px < w; px += 64) {
      const shade = 192 + Math.floor(rand() * 22);
      ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 8})`;
      ctx.fillRect(px + 1, py + 1, 62, 30);

      // Subtle board-formed horizontal formwork striations
      ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
      ctx.fillRect(px + 1, py + 8, 62, 1);
      ctx.fillRect(px + 1, py + 18, 62, 1);

      // Tie-rod cone dimples
      ctx.fillStyle = '#64748b';
      ctx.fillRect(px + 8, py + 5, 2, 2);
      ctx.fillRect(px + 54, py + 5, 2, 2);
    }
  }

  // Sleek horizontal ribbon windows with anodized steel mullions & interior lighting
  for (let row = 0; row < 16; row++) {
    const wy = row * 32 + 10;
    ctx.fillStyle = '#0c1322';
    ctx.fillRect(0, wy, w, 18);
    rCtx.fillStyle = 'rgb(18,18,18)';
    rCtx.fillRect(0, wy, w, 18);

    for (let col = 0; col < 16; col++) {
      const wx = col * 32;
      const isLit = rand() > 0.76;
      const wg = ctx.createLinearGradient(wx, wy + 2, wx, wy + 16);
      wg.addColorStop(0, '#334e6b');
      wg.addColorStop(1, '#142033');
      ctx.fillStyle = wg;
      ctx.fillRect(wx + 2, wy + 2, 28, 14);
      if (isLit) {
        ctx.fillStyle = 'rgba(254, 240, 188, 0.62)';
        ctx.fillRect(wx + 2, wy + 2, 28, 14);
      }
      ctx.fillStyle = '#64748b';
      ctx.fillRect(wx, wy, 1.5, 18);
    }
  }

  return {
    map: configureTexture(cColor, 2, 2, true),
    roughnessMap: configureTexture(cRough, 2, 2, false),
  };
}

/**
 * 4. City Rooftop Tar-and-Gravel Membrane, Skylight & Mechanical Louver Pad PBR
 */
export function createRoofGravelHVACPBR(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rand = makeSeededRand(808);
  for (let i = 0; i < size * size; i++) {
    const v = 44 + Math.floor(rand() * 48);
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v + 3;
    data[p + 2] = v + 7;
    data[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  // Membrane seam strips
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  for (let y = 64; y < size; y += 64) {
    ctx.fillRect(18, y, size - 36, 3);
  }

  // Perimeter parapet metal coping border
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, size - 18, size - 18);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, size - 36, size - 36);

  // Rooftop mechanical louver grates & skylight bays
  for (let gx = 64; gx <= 360; gx += 148) {
    for (let gy = 64; gy <= 360; gy += 148) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(gx, gy, 88, 88);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx, gy, 88, 88);
      ctx.fillStyle = '#1e293b';
      for (let s = 8; s < 80; s += 8) {
        ctx.fillRect(gx + 8, gy + s, 72, 4);
      }
    }
  }

  return configureTexture(canvas, 1, 1, true);
}

export function createSidewalkCobblePBR() {
  return coastTile('pavers', 4, 4);
}

export function createCrosswalkIntersectionPBR() {
  return coastTile('crossroads');
}

/**
 * 7. Riveted Structural Steel Truss & Gusset Plate PBR
 */
export function createSteelTrussPBR(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#b8bec8';
  ctx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(414);
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 165 + Math.floor(rand() * 55);
    ctx.fillStyle = `rgba(${v},${v},${v + 4},0.34)`;
    ctx.fillRect(x, y, 6, 1);
  }

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 10;
  for (let y = 0; y < size; y += 128) {
    for (let x = 0; x < size; x += 128) {
      ctx.strokeRect(x + 4, y + 4, 120, 120);
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 4);
      ctx.lineTo(x + 124, y + 124);
      ctx.moveTo(x + 124, y + 4);
      ctx.lineTo(x + 4, y + 124);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      for (let r = 16; r <= 112; r += 16) {
        ctx.beginPath();
        ctx.arc(x + r, y + 10, 2.5, 0, Math.PI * 2);
        ctx.arc(x + r, y + 118, 2.5, 0, Math.PI * 2);
        ctx.arc(x + 10, y + r, 2.5, 0, Math.PI * 2);
        ctx.arc(x + 118, y + r, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return configureTexture(canvas, 2, 4, true);
}

/**
 * 8. Glossy Chevron-Ribbed Swedish Ceramic Shell Tile PBR (Sydney Opera House)
 */
export function createCeramicShellPBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cColor = document.createElement('canvas');
  cColor.width = size;
  cColor.height = size;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(20,20,20)';
  rCtx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(515);
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x, 0, 3, size);
    rCtx.fillStyle = 'rgb(142,142,142)';
    rCtx.fillRect(x, 0, 3, size);

    for (let y = 0; y < size; y += 16) {
      const cream = rand() > 0.45;
      ctx.fillStyle = cream ? '#fafaf9' : '#f1f5f9';
      ctx.fillRect(x + 4, y + 1, 26, 14);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 8);
      ctx.lineTo(x + 17, y + 2);
      ctx.lineTo(x + 30, y + 8);
      ctx.stroke();
    }
  }

  return {
    map: configureTexture(cColor, 3, 3, true),
    roughnessMap: configureTexture(cRough, 3, 3, false),
  };
}

/**
 * 9. Oxidized Verdigris Copper Sheet & Riveted Seam PBR (Statue of Liberty)
 */
export function createCopperPatinaPBR(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2dd4bf';
  ctx.fillRect(0, 0, size, size);

  const rand = makeSeededRand(999);
  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      const g = 175 + Math.floor(rand() * 38);
      const b = 155 + Math.floor(rand() * 35);
      ctx.fillStyle = `rgb(42,${g},${b})`;
      ctx.fillRect(x + 1, y + 1, 62, 62);

      ctx.fillStyle = rand() > 0.5 ? 'rgba(13, 148, 136, 0.28)' : 'rgba(180, 130, 80, 0.14)';
      ctx.fillRect(x + 6, y + 6, 50, 50);

      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }

  return configureTexture(canvas, 2, 3, true);
}

/**
 * 10. Roman Travertine 3-Story Semi-Circular Arch Arcade + 4th-Story Corinthian Attic PBR
 */
export function createColosseumArcadePBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#e5dccb';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(195,195,195)';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(1010);

  for (let y = 0; y < h; y += 16) {
    const offset = ((y / 16) % 2) * 16;
    for (let x = -32; x < w + 32; x += 32) {
      const shade = 212 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgb(${shade},${shade - 10},${shade - 26})`;
      ctx.fillRect(x + offset + 1, y + 1, 30, 14);
    }
  }
  for (let i = 0; i < 3000; i++) {
    const px = rand() * w;
    const py = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 114, 92, 0.16)' : 'rgba(250, 245, 235, 0.14)';
    ctx.fillRect(px, py, 3 + rand() * 5, 1.5);
  }

  const numBays = 8;
  const bayW = w / numBays;

  ctx.fillStyle = '#efe7d6';
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = '#a3927a';
  ctx.fillRect(0, 10, w, 4);
  ctx.fillStyle = '#f2ead9';
  ctx.fillRect(0, 96, w, 8);
  ctx.fillStyle = '#9c8b73';
  ctx.fillRect(0, 102, w, 3);

  for (let col = 0; col < numBays; col++) {
    const bx = col * bayW;
    ctx.fillStyle = '#ede3d1';
    ctx.fillRect(bx - 5, 14, 10, 82);
    ctx.fillStyle = '#b8a78e';
    ctx.fillRect(bx - 6, 14, 1.5, 82);
    ctx.fillRect(bx + 5, 14, 1.5, 82);
    ctx.fillStyle = '#f5eee0';
    ctx.fillRect(bx - 7, 14, 14, 6);

    if (col % 2 === 0) {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(bx + 22, 42, 20, 28);
      ctx.strokeStyle = '#c2b299';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx + 21, 41, 22, 30);
      rCtx.fillStyle = 'rgb(240,240,240)';
      rCtx.fillRect(bx + 22, 42, 20, 28);
    } else {
      ctx.fillStyle = '#cbbba2';
      ctx.beginPath();
      ctx.arc(bx + 32, 54, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94836b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  const storyHeight = 136;
  const storyStarts = [104, 240, 376];

  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const sy = storyStarts[sIdx];

    ctx.fillStyle = '#f5ede0';
    ctx.fillRect(0, sy, w, 9);
    ctx.fillStyle = '#cfc0a9';
    ctx.fillRect(0, sy + 9, w, 6);
    ctx.fillStyle = '#8c7b65';
    ctx.fillRect(0, sy + 15, w, 3);

    ctx.fillStyle = '#dfd3be';
    ctx.fillRect(0, sy + storyHeight - 8, w, 8);

    for (let col = 0; col < numBays; col++) {
      const bx = col * bayW;
      const archCenterX = bx + bayW * 0.5;
      const archRadius = 19.5;
      const archSpringY = sy + 46;
      const archBottomY = sy + storyHeight - 8;

      ctx.save();
      ctx.beginPath();
      ctx.arc(archCenterX, archSpringY, archRadius + 6, Math.PI, 0, false);
      ctx.lineTo(archCenterX + archRadius + 6, archBottomY);
      ctx.lineTo(archCenterX - archRadius - 6, archBottomY);
      ctx.closePath();
      ctx.fillStyle = '#d4c5ae';
      ctx.fill();
      ctx.strokeStyle = '#96856e';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      for (let a = 0; a <= 8; a++) {
        const ang = Math.PI + (a * Math.PI) / 8;
        ctx.beginPath();
        ctx.moveTo(archCenterX + Math.cos(ang) * archRadius, archSpringY + Math.sin(ang) * archRadius);
        ctx.lineTo(
          archCenterX + Math.cos(ang) * (archRadius + 6.5),
          archSpringY + Math.sin(ang) * (archRadius + 6.5)
        );
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(archCenterX, archSpringY, archRadius, Math.PI, 0, false);
      ctx.lineTo(archCenterX + archRadius, archBottomY);
      ctx.lineTo(archCenterX - archRadius, archBottomY);
      ctx.closePath();

      const archGrad = ctx.createLinearGradient(archCenterX - archRadius, archSpringY - archRadius, archCenterX + archRadius, archBottomY);
      archGrad.addColorStop(0, '#090d16');
      archGrad.addColorStop(0.55, '#1c1917');
      archGrad.addColorStop(1, '#29221c');
      ctx.fillStyle = archGrad;
      ctx.fill();

      ctx.strokeStyle = '#786852';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      const warmArchGlow = ctx.createLinearGradient(archCenterX, archBottomY - 26, archCenterX, archBottomY);
      warmArchGlow.addColorStop(0, 'rgba(245, 158, 11, 0)');
      warmArchGlow.addColorStop(1, 'rgba(251, 191, 36, 0.30)');
      ctx.fillStyle = warmArchGlow;
      ctx.fillRect(archCenterX - archRadius + 2, archBottomY - 26, archRadius * 2 - 4, 26);
      ctx.restore();

      rCtx.save();
      rCtx.beginPath();
      rCtx.arc(archCenterX, archSpringY, archRadius, Math.PI, 0, false);
      rCtx.lineTo(archCenterX + archRadius, archBottomY);
      rCtx.lineTo(archCenterX - archRadius, archBottomY);
      rCtx.closePath();
      rCtx.fillStyle = 'rgb(248,248,248)';
      rCtx.fill();
      rCtx.restore();

      const colW = 11;
      const colX = bx - colW * 0.5;
      const colTop = sy + 18;
      const colH = storyHeight - 26;
      const colGrad = ctx.createLinearGradient(colX, 0, colX + colW, 0);
      colGrad.addColorStop(0, '#a8977e');
      colGrad.addColorStop(0.35, '#f5ede0');
      colGrad.addColorStop(0.7, '#dfd2bc');
      colGrad.addColorStop(1, '#8c7b64');
      ctx.fillStyle = colGrad;
      ctx.fillRect(colX, colTop, colW, colH);
      if (col === 0) {
        ctx.fillRect(w - colW * 0.5, colTop, colW, colH);
      }

      ctx.fillStyle = '#f5ede0';
      ctx.fillRect(colX - 2, colTop, colW + 4, 5);
      ctx.fillRect(colX - 2, colTop + colH - 5, colW + 4, 5);
      if (col === 0) {
        ctx.fillRect(w - colW * 0.5 - 2, colTop, colW + 4, 5);
        ctx.fillRect(w - colW * 0.5 - 2, colTop + colH - 5, colW + 4, 5);
      }
    }
  }

  return {
    map: configureTexture(cColor, 6, 1, true, true),
    roughnessMap: configureTexture(cRough, 6, 1, false, true),
  };
}

/**
 * 11. Monumental Ribbed Pink-Beige Granite & Travertine Podium PBR
 */
export function createGranitePodiumPBR(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d')!;

  const cRough = document.createElement('canvas');
  cRough.width = w;
  cRough.height = h;
  const rCtx = cRough.getContext('2d')!;

  ctx.fillStyle = '#d8c7b8';
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(185,185,185)';
  rCtx.fillRect(0, 0, w, h);

  const rand = makeSeededRand(1111);
  const rows = 16;
  const cols = 8;
  const rowH = h / rows;
  const colW = w / cols;

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const baseR = 206 + Math.floor(rand() * 22);
      const baseG = baseR - 15 + Math.floor(rand() * 6);
      const baseB = baseR - 28 + Math.floor(rand() * 6);

      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(x + 2, y + 2, colW - 4, rowH - 4);

      ctx.fillStyle = 'rgba(255, 250, 244, 0.35)';
      ctx.fillRect(x + 2, y + 2, colW - 4, 2);
      ctx.fillStyle = 'rgba(92, 78, 66, 0.42)';
      ctx.fillRect(x + 1, y + rowH - 2, colW - 2, 2);
      ctx.fillRect(x + colW - 2, y + 1, 2, rowH - 2);
    }
  }

  for (let x = 0; x < w; x += 16) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(110, 94, 80, 0.26)' : 'rgba(120, 104, 90, 0.10)';
    ctx.fillRect(x, 0, x % 64 === 0 ? 4 : 1.5, h);
    ctx.fillStyle = 'rgba(250, 244, 236, 0.16)';
    ctx.fillRect(x + 2, 0, 1.5, h);
  }

  ctx.fillStyle = '#eadfd3';
  ctx.fillRect(0, 0, w, 18);
  ctx.fillStyle = '#9c8978';
  ctx.fillRect(0, 18, w, 5);
  ctx.fillStyle = '#c4b1a0';
  ctx.fillRect(0, h - 24, w, 24);

  for (let i = 0; i < 6500; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const v = 150 + Math.floor(rand() * 90);
    ctx.fillStyle = `rgba(${v},${v - 8},${v - 16},0.28)`;
    ctx.fillRect(px, py, 2, 2);
  }

  return {
    map: configureTexture(cColor, 4, 1, true),
    roughnessMap: configureTexture(cRough, 4, 1, false),
  };
}

export function createPavementTexture() {
  return coastTile('coast');
}

export function createPavementRoughnessTexture() {
  return coastTile('coast-rough');
}

export function createTerracottaBarrelTilePBR() {
  const size = 256;
  const makeCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    return canvas;
  };
  const color = makeCanvas();
  const height = makeCanvas();
  const roughness = makeCanvas();
  const colorContext = color.getContext('2d')!;
  const heightContext = height.getContext('2d')!;
  const roughContext = roughness.getContext('2d')!;
  const albedo = colorContext.createImageData(size, size);
  const relief = heightContext.createImageData(size, size);
  const rough = roughContext.createImageData(size, size);
  const rand = makeSeededRand(65411);
  const tones = Array.from({ length: 64 }, () => (rand() - 0.5) * 28);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const column = Math.floor(x / 32);
    const across = (x % 32) / 32;
    const pan = Math.cos(across * Math.PI * 2) * 0.5 + 0.5;
    const rowCoord = (y / 32 + (column % 2) * 0.2 + 8) % 8;
    const row = Math.floor(rowCoord);
    const overlap = rowCoord - row;
    const lip = Math.exp(-((overlap - 0.13) ** 2) / 0.004);
    const seam = Math.exp(-((overlap - 0.035) ** 2) / 0.0006);
    const grain = (rand() - 0.5) * 15 + Math.sin(y * 0.083 + x * 0.146) * 5;
    const kiln = tones[column * 8 + row] + grain;
    const light = 0.77 + 0.22 * pan + 0.13 * lip - 0.22 * seam;
    const i = (y * size + x) * 4;
    albedo.data.set([(190 + kiln) * light, (99 + kiln * 0.59) * light, (67 + kiln * 0.28) * light, 255], i);
    const h = Math.round(48 + 149 * pan + 35 * lip - 28 * seam + grain * 0.27);
    relief.data.set([h, h, h, 255], i);
    const r = Math.round(201 - 31 * pan + grain * 0.94 + seam * 13);
    rough.data.set([r, r, r, 255], i);
  }
  colorContext.putImageData(albedo, 0, 0);
  heightContext.putImageData(relief, 0, 0);
  roughContext.putImageData(rough, 0, 0);
  return {
    map: configureTexture(color, 4, 3),
    normalMap: createNormalMapFromCanvas(height, 3.8, 4, 3),
    roughnessMap: configureTexture(roughness, 4, 3, false),
  };
}

export function createCedarShinglePBR() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = makeSeededRand(131);
  ctx.fillStyle = '#41382d';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + (row % 2) * 16;
      const shade = 102 + Math.floor(rand() * 37);
      for (const left of [x, x - 256]) {
        const fade = ctx.createLinearGradient(left, y, left, y + 32);
        fade.addColorStop(0, `rgb(${shade - 20},${shade - 29},${shade - 32})`);
        fade.addColorStop(0.9, `rgb(${shade + 14},${shade - 2},${shade - 9})`);
        fade.addColorStop(1, `rgb(${shade + 24},${shade + 7},${shade - 2})`);
        ctx.fillStyle = fade;
        ctx.fillRect(left, y + 1, 31, 30);
        for (let grain = 0; grain < 7; grain++) {
          const at = left + 2 + ((grain * 14.3 + col * 8.31) % 27);
          ctx.fillStyle = grain % 2 ? 'rgba(37,28,21,0.27)' : 'rgba(227,200,168,0.20)';
          ctx.fillRect(at, y + 3, 1, 24 - grain % 3 * 3);
        }
      }
    }
  }
  const map = configureTexture(canvas, 2, 2);
  const normalMap = createNormalMapFromCanvas(canvas, 3.2, 2, 2);
  return { map, normalMap };
}

// Single masked ground plane with a soft chassis footprint and four tighter
// tyre contact patches. Also visible on devices with shadow maps switched off.
export function createCarShadow() {
  const size=128;
  const data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=Math.abs((x+.5)/size-.5)*3.35, v=Math.abs((y+.5)/size-.5)*6.15;
    const body=Math.hypot(Math.max(0,u-.69),Math.max(0,v-1.72));
    const tyre=((u-.87)/.21)**2+((v-1.45)/.38)**2;
    const alpha=.77*Math.exp(-3.7*body*body);
    const i=(y*size+x)*4;
    data[i]=6;data[i+1]=8;data[i+2]=13;
    data[i+3]=255*(alpha+(1-alpha)*Math.exp(-tyre));
  }
  const texture=new THREE.DataTexture(data,size,size);
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}
