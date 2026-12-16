import * as THREE from 'three';

// Dimensions must match the offline bake. WebGL allocates immutable storage on
// the first frame, so an unloaded map must already have its final dimensions.
const tiles = {
  avenue: [1024, 1024, '#505255'],
  'avenue-rough': [512, 512, '#dbdbdb'],
  crossroads: [1024, 1024, '#505255'],
  'crossroads-rough': [512, 512, '#dbdbdb'],
  coast: [512, 512, '#505255'],
  'coast-rough': [256, 256, '#dbdbdb'],
  pavers: [512, 512, '#bbb5aa'],
  'pavers-normal': [256, 256, '#8080ff'],
  'pavers-rough': [256, 256, '#dadada'],
  shellstone: [512, 512, '#d5cabc'],
  'shellstone-normal': [256, 256, '#8080ff'],
  palm: [256, 512, '#826748'],
  'palm-normal': [256, 512, '#8080ff'],
  timber: [512, 512, '#95623f'],
  ground: [512, 512, '#808080'],
} as const;

type Tile = keyof typeof tiles;
type TileSource = { base: THREE.CanvasTexture; ready: Promise<void> };
const sources = new Map<Tile, TileSource>();

function loadTile(tile: Tile): TileSource {
  const [width, height, fallback] = tiles[tile];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.fillStyle = fallback;
  ctx.fillRect(0, 0, width, height);

  const base = new THREE.CanvasTexture(canvas);
  base.name = tile;
  base.wrapS = base.wrapT = THREE.RepeatWrapping;
  base.anisotropy = tile === 'ground' ? 2 : 4;
  if (tile !== 'ground' && !tile.endsWith('-normal') && !tile.endsWith('-rough')) {
    base.colorSpace = THREE.SRGBColorSpace;
  }

  const image = new Image();
  image.src = '/materials/' + tile + '.webp';
  const ready = image.decode().then(() => {
    ctx.drawImage(image, 0, 0, width, height);
  }).catch(() => console.warn('Using fallback material for', tile));

  return { base, ready };
}

// Shared pixel source and GPU storage, independent UV transforms and disposal.
export function coastTile(tile: Tile, repeatX = 1, repeatY = 1) {
  let source = sources.get(tile);
  if (!source) {
    source = loadTile(tile);
    sources.set(tile, source);
  }
  const texture = source.base.clone();
  texture.repeat.set(repeatX, repeatY);
  source.ready.then(() => { texture.needsUpdate = true; });
  return texture;
}

// Use metre-scale UVs on all six faces, regardless of how long the sidewalk
// segment is. Derive from position so repeated updates never accumulate scale.
export function streetStoneUV(geometry: THREE.BoxGeometry) {
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
    const u = nx ? -z * nx : nz ? x * nz : x;
    const v = ny ? -z * ny : y;
    uv.setXY(i, u / 3, v / 3);
  }
  uv.needsUpdate = true;
}
