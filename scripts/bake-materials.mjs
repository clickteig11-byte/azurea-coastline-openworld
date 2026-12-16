// Optional offline bake. Run from repo root with Node, curl and ImageMagick.
// Build/deploy use the checked-in WebP output and require no network.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const cache = process.argv[2] || 'node_modules/.cache/coast-scans';
const output = 'public/materials';
for (const dir of [cache, output]) mkdirSync(dir, { recursive: true });

const size = 1024;
function scan(name, channel = 'diff') {
  const file = name + '_' + channel + '_1k.jpg';
  const target = join(cache, file);
  if (!existsSync(target)) {
    const url = 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/' + name + '/' + file;
    execFileSync('curl', ['-fsSL', '--retry', '2', url, '-o', target]);
  }
  return target;
}

function encode(name, args, input, quality = 82) {
  execFileSync('convert', [...args, '-strip', '-quality', String(quality), join(output, name + '.webp')], { input });
}

function read(name) {
  return execFileSync('convert', [scan(name), '-resize', '1024x1024!', '-depth', '8', 'rgb:-'], { maxBuffer: 4 << 20 });
}

function bake(name, pixels, width = size, quality = 84) {
  encode(name, ['-size', '1024x1024', '-depth', '8', 'rgb:-', '-resize', width + 'x' + width], pixels, quality);
}

// Each lane has two polished wheel paths. Keep the paint wear, tar seams and
// reflectors aligned in the albedo and roughness maps, including across repeats.
const aggregate = read('asphalt_04');
const repairs = read('aerial_asphalt_01');
const fissures = read('asphalt_02');
const clamp = (n) => Math.min(1, Math.max(0, n));
function bakeStreet(name) {
  const color = new Uint8ClampedArray(size * size * 3);
  const roughness = new Uint8ClampedArray(color.length);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = 3 * (x + y * size);
    const grain = aggregate[i + 1] - 127;
    const crack = fissures[i + 1] - 87;
    const tar = repairs[i + 1] - 96;
    const dx = Math.abs(x - 511.5);
    const dy = Math.abs(y - 511.5);
    let base = 81 + grain * 0.52 + crack * 0.45 + tar * 0.75;
    let white = false, yellow = false, wear = 0;
    if (name === 'avenue') {
      const gutter = dx > 488;
      const path = Math.abs(Math.abs(Math.min(Math.abs(dx - 176), Math.abs(dx - 368))) - 27);
      wear = Math.exp(-path * path / 380);
      base += gutter ? 34 - 65 * clamp((dx - 501) / 10) : 0;
      if (dx > 490 && dx < 507 && y > 320 && y < 356) base = y % 5 < 3 ? 23 : 64;
      if (gutter && y % 128 < 2) base -= 35;
      if (Math.abs(dx - 269) < 2 || Math.abs(dx - 488) < 2) base -= 19;
      white = Math.abs(dx - 468) < 3 || (Math.abs(dx - 272) < 3 && y % 256 < 104);
      yellow = Math.abs(dx - 9) < 3;
      if (dx < 3 && y % 128 < 6) base = y % 128 < 4 ? 204 : 27;
    } else if (name === 'crossroads') {
      // Zebra bars along the four edges. Keep a clear central turning box.
      white = (dx < 397 && dy > 382 && dy < 498 && (x + 2) % 46 < 25)
        || (dy < 352 && dx > 415 && dx < 498 && (y + 4) % 52 < 26)
        || (dy > 356 && dy < 366 && dx < 390 && (x < 512) === (y < 512))
        || (dx > 393 && dx < 402 && dy < 348 && (x < 512) !== (y < 512));
      const turn = Math.hypot(512 - dx, (512 - dy) * 0.75);
      wear = 0.72 * Math.exp(-Math.pow((Math.abs(turn - 280) - 28) / 20, 2));
    } else {
      base = 75 + grain * 0.93 + crack * 0.68;
    }
    const paint = white || yellow ? clamp(0.86 + grain * 0.007 + crack * 0.007 + tar * 0.005 - wear * 0.15) : 0;
    base -= 13 * wear;
    const dry = 221 - 39 * wear + grain * 0.42 + crack * 0.4;
    const finish = dry * (1 - paint) + 157 * paint;
    for (let c = 0; c < 3; c++) {
      color[i + c] = (base + c * 1.8) * (1 - paint) + (yellow ? [246, 177, 43][c] : 234) * paint;
      roughness[i + c] = finish;
    }
  }
  bake(name, color, name === 'coast' ? 512 : size);
  bake(name + '-rough', roughness, name === 'coast' ? 256 : 512);
}
for (const street of ['avenue', 'crossroads', 'coast']) bakeStreet(street);

// Pack three neutral-centred signals into one fetch on the terrain. Lossless
// coding preserves independence between channels at low grazing angles.
const sand = read('coast_sand_02');
const grass = read('grass_ground');
const detail = new Uint8ClampedArray(sand.length);
for (let i = 0; i < sand.length; i += 3) {
  detail[i] = 128 + (sand[i + 1] - 119) * 2;
  detail[i + 1] = 128 + (grass[i + 1] - 97) * 2;
  detail[i + 2] = 128 + (aggregate[i + 1] - 127) * 2;
}
bake('ground', detail, 512, 100);
for (const [tile, id, shade, resolution] of [
  ['pavers', 'concrete_pavement', ['-modulate', '132,67,100'], 512],
  ['shellstone', 'white_sandstone_bricks_03', ['-modulate', '112,55,100'], 512],
  ['palm', 'palm_tree_bark', ['-modulate', '84,110,100'], 256],
  ['timber', 'wood_floor_deck', ['-modulate', '138,44,100'], 512],
]) {
  encode(tile, [scan(id), '-resize', resolution + 'x', ...shade]);
  if (tile !== 'timber') encode(tile + '-normal', [scan(id, 'nor_gl'), '-resize', '256x'], null, 89);
}
encode('pavers-rough', [scan('concrete_pavement', 'rough'), '-resize', '256x']);
