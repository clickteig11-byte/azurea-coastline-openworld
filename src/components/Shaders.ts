import { beamGLSL } from '../game/marineLighting';
import { COASTAL_ATOLLS } from '../game/worldMath';

// Keep the terrain and swash fields in the same world-space coordinates as atollHeight.
const atollSurfaceGLSL = /* glsl */ `
  float smoothSlope(float lo, float hi, float x) {
    float t = clamp((x - lo) / (hi - lo), 0.0, 1.0);
    return 6.0 * t * (1.0 - t) / (hi - lo);
  }

  vec3 atollSurface(vec2 delta, float radius, float phase, float summit, float lagoon) {
    float r = max(length(delta), 0.0001);
    float a = atan(delta.x, delta.y + 0.000001);
    float lobe = 1.0 + 0.075 * sin(a * 3.0 + phase) + 0.044 * cos(a * 5.0);
    float lobeSlope = 0.225 * cos(a * 3.0 + phase) - 0.22 * sin(a * 5.0);
    float d = r / (radius * lobe);
    vec2 gradD = (delta / r - (lobeSlope / lobe) * vec2(delta.y, -delta.x) / r) / (radius * lobe);
    float y = 2.8 * (1.0 - smoothstep(0.52, 1.07, d)) - 6.5 * smoothstep(0.84, 1.31, d)
      + summit * (1.0 - smoothstep(0.02, 0.61, d));
    vec2 gradY = gradD * (-2.8 * smoothSlope(0.52, 1.07, d) - 6.5 * smoothSlope(0.84, 1.31, d)
      - summit * smoothSlope(0.02, 0.61, d));
    vec2 basin = delta - vec2(21.0, -10.0);
    float b = length(basin) / radius;
    y -= 6.7 * lagoon * (1.0 - smoothstep(0.17, 0.55, b));
    gradY += 6.7 * lagoon * smoothSlope(0.17, 0.55, b) * basin / max(0.0001, b * radius * radius);
    return vec3(y, gradY);
  }
`;

const solisSurface = `atollSurface(p - vec2(${COASTAL_ATOLLS.solis.x}.0, ${COASTAL_ATOLLS.solis.z}.0),
  ${COASTAL_ATOLLS.solis.radius}.0, ${COASTAL_ATOLLS.solis.phase}, ${COASTAL_ATOLLS.solis.height}, 0.0)`;
const azureaSurface = `atollSurface(p - vec2(${COASTAL_ATOLLS.azurea.x}.0, ${COASTAL_ATOLLS.azurea.z}.0),
  ${COASTAL_ATOLLS.azurea.radius}.0, ${COASTAL_ATOLLS.azurea.phase}, ${COASTAL_ATOLLS.azurea.height.toFixed(1)}, 1.0)`;

// Photographic cloud fields, shared between the sky and the water reflection.
// The projection pins each panorama's sun to the current directional light.
const skyFields = /* glsl */ `
  uniform sampler2D uRiviera;
  uniform sampler2D uBoardwalk;
  uniform float uFieldsReady;
  uniform float uRain;
  uniform float uFlash;

  vec3 cloudFields(vec3 ray, vec3 sunDir, float golden, float lod) {
    vec2 r = normalize(ray.xz + .00001);
    vec2 s = normalize(sunDir.xz + .00001);
    float u = atan(r.x*s.y - r.y*s.x, dot(r,s)) * .15915494;
    float h = asin(clamp(ray.y, 0., 1.)) * .63661977;
    float altitude = clamp(asin(clamp(sunDir.y, 0., 1.)) * .63661977, .035, .95);
    // Warp elevation, retaining both the horizon and zenith.
    vec2 vh = mix(vec2(.533, .053) * (h/altitude),
                  1. - vec2(.467, .947) * ((1.-h)/(1.-altitude)), step(altitude,h));
    vec3 day = textureLod(uRiviera, vec2(u + .595, vh.x), lod).rgb;
    vec3 sunset = textureLod(uBoardwalk, vec2(u + .613, vh.y), lod).rgb;
    float dayLuma = dot(day, vec3(.2126, .7152, .0722));
    float cloud = smoothstep(.22, .65, dayLuma);
    day = mix(day * vec3(.32, 1.08, 1.96), day * 2.3, cloud);
    vec3 evening = sunset * mix(vec3(2.80, 1.2, .6), vec3(.81, .81, 1.02), smoothstep(.01, .30, h));
    if (uRain > .001) {
      vec3 overcast = mix(vec3(.023,.045,.074), vec3(.44,.55,.63), dayLuma) * (1. + uFlash*.7);
      return mix(mix(day, evening, golden), overcast, uRain);
    }
    return mix(day, evening, golden);
  }
`;

export const skyVertexShader = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = position;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const skyFragmentShader = /* glsl */ `
  ${skyFields}
  uniform float uTime;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uMoonVis;
  uniform float uStarIntensity;
  uniform float uSunsetWarmth;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

  float fbmClouds(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.06 + vec2(11.3, 27.9);
      a *= 0.48;
    }
    return v;
  }

  float starLayer(vec2 uv, float scale, float threshold, float timeSeed, out vec3 starTint) {
    vec2 p = uv * scale;
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float rnd = hash(id + timeSeed);
    starTint = mix(vec3(0.74, 0.88, 1.0), vec3(1.0, 0.91, 0.78), fract(rnd * 73.13));
    if (rnd < threshold) return 0.0;
    vec2 off = (vec2(hash(id + 13.7 + timeSeed), hash(id + 29.1 + timeSeed)) - 0.5) * 0.62;
    float d = length(f - off);
    float size = mix(0.052, 0.118, (rnd - threshold) / (1.0 - threshold));
    float pinpoint = 1.0 - smoothstep(size * 0.16, size, d);
    float twinkle = 0.62 + 0.38 * sin(uTime * (1.8 + rnd * 3.9) + rnd * 62.8318);
    float mag = mix(0.35, 1.45, pow((rnd - threshold) / (1.0 - threshold), 1.35));
    return pinpoint * twinkle * mag;
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 sunN = normalize(uSunDir);
    float sunDot = max(dot(dir, sunN), 0.0);
    vec3 flatDir = normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-5, 0.0, 0.0));
    vec3 flatSun = normalize(vec3(sunN.x, 0.0, sunN.z) + vec3(1e-5, 0.0, 0.0));
    float sunAzimuth = max(dot(flatDir, flatSun), 0.0);
    float dayMask = (1.0 - smoothstep(0.20, 0.85, uMoonVis)) * (1.0 - uRain);

    // Physically inspired Rayleigh zenith-to-horizon scatter with subtle azure/golden mid-band
    vec3 midSky = mix(uHorizon, uZenith, 0.46);
    midSky += vec3(0.11, 0.032, 0.072) * uSunsetWarmth;
    midSky += vec3(0.015, 0.045, 0.065) * dayMask * (1.0 - uSunsetWarmth);
    vec3 col = mix(uHorizon, midSky, smoothstep(0.0, 0.23, h));
    col = mix(col, uZenith, pow(smoothstep(0.09, 1.0, h), 0.70));

    float dusk = smoothstep(.14, .90, uMoonVis);
    vec3 clouds = cloudFields(dir, sunN, uSunsetWarmth, .42);
    vec3 litSky = mix(clouds, col * .38 + clouds * vec3(.012,.027,.062), dusk);
    float atmosphere = smoothstep(.003, .096, h) * uFieldsReady;
    col = mix(col, litSky, atmosphere);

    // Atmospheric horizon Mie scattering & golden-coral belt (stays seamlessly synced with ocean/terrain horizon)
    vec3 warmScatter = mix(uSunColor, vec3(1.0, 0.44, 0.16), uSunsetWarmth)
                     * (0.035 + 0.16 * pow(sunAzimuth, 2.0) + 0.28 * uSunsetWarmth * pow(sunAzimuth, 1.45))
                     * dayMask;
    float horizonGlow = pow(1.0 - h, 4.2);
    col += warmScatter * horizonGlow;

    // Rose-magenta twilight belt & anti-solar Belt of Venus glow during golden hour
    float twilightArch = smoothstep(0.0, 0.19, h) * exp(-h * 4.9);
    col += vec3(0.74, 0.19, 0.27) * twilightArch * 0.28 * uSunsetWarmth * (0.42 + 0.58 * sunAzimuth);
    float antiSolar = max(dot(flatDir, -flatSun), 0.0);
    col += vec3(0.22, 0.14, 0.34) * pow(antiSolar, 2.2) * twilightArch * 0.22 * uSunsetWarmth;

    // Multi-lobe Solar Mie Corona + Crisp Radiant Sun Disc
    float sunAbove = smoothstep(-0.05, 0.06, sunN.y) * (1.-uRain);
    float sunDiscMask = sunAbove * (1.0 - smoothstep(0.08, 0.58, uMoonVis));
    float sunMieMask = sunAbove * (1.0 - smoothstep(0.25, 0.88, uMoonVis));
    col += mix(uSunColor, vec3(1.0, 0.62, 0.24), uSunsetWarmth * 0.68) * pow(sunDot, 4.5) * 0.24 * sunMieMask;
    col += mix(uSunColor, vec3(1.0, 0.74, 0.38), 0.48) * pow(sunDot, 28.0) * 0.50 * sunDiscMask;
    col += mix(uSunColor, vec3(1.0, 0.90, 0.70), 0.52) * pow(sunDot, 150.0) * 1.05 * sunDiscMask;
    col += mix(uSunColor, vec3(1.0, 0.98, 0.92), 0.68) * smoothstep(0.99956, 0.9998, sunDot) * 2.65 * sunDiscMask;

    // Photorealistic Full Moon + Atmospheric Lunar Halo
    vec3 moonDir = normalize(vec3(-0.955, 0.23, -0.19));
    float moonDot = max(dot(dir, moonDir), 0.0);
    float moonDisc = 0.0;
    if (uMoonVis > 0.005) {
      col += vec3(0.16, 0.38, 0.76) * pow(moonDot, 14.0) * 0.42 * uMoonVis;
      col += vec3(0.62, 0.80, 1.0) * pow(moonDot, 130.0) * 1.02 * uMoonVis;

      moonDisc = smoothstep(0.9992, 0.99942, moonDot);
      if (moonDisc > 0.001) {
        vec3 moonRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
        vec3 moonUp = cross(moonDir, moonRight);
        vec2 moonUv = vec2(dot(dir, moonRight), dot(dir, moonUp)) / 0.037;
        float r2 = dot(moonUv, moonUv);
        float limb = sqrt(max(0.0, 1.0 - min(r2, 1.0)));
        float mare = noise(moonUv * 3.1 + vec2(1.4, 2.7)) * 0.62 + noise(moonUv * 7.2 + vec2(5.1, 0.9)) * 0.38;
        float crater = noise(moonUv * 17.5 + vec2(3.2, 7.1));
        float lunarDetail = mix(0.66, 1.08, smoothstep(0.30, 0.72, mare)) * (0.92 + 0.12 * crater);
        vec3 moonCol = vec3(0.92, 0.95, 1.0) * lunarDetail * mix(0.76, 1.42, limb);
        col = mix(col, moonCol, moonDisc * uMoonVis);
      }
    }

    // Crisp Twinkling Dual-Layer Starfield (cube-projected to avoid zenith pinching)
    if (uStarIntensity > 0.005 && dir.y > 0.03) {
      vec3 ad = abs(dir);
      vec2 starProj = ad.y > max(ad.x, ad.z)
        ? dir.xz / ad.y
        : (ad.x > ad.z ? dir.zy / ad.x : dir.xy / ad.z);
      vec3 tintA;
      vec3 tintB;
      float sA = starLayer(starProj, 92.0, 0.946, 0.0, tintA);
      float sB = starLayer(starProj + vec2(0.37, 0.61), 156.0, 0.954, 71.3, tintB);
      float elevMask = smoothstep(0.03, 0.24, dir.y);
      float sunGlareMask = 1.0 - clamp(pow(sunDot, 4.0) * 1.6 * sunDiscMask, 0.0, 1.0);
      float moonMask = 1.0 - moonDisc * uMoonVis;
      vec3 starCol = (tintA * sA + tintB * sB * 0.85) * uStarIntensity * elevMask * sunGlareMask * moonMask;
      col += starCol;
    }

    // A travelling, dark underside to the rain front.
    if (uRain > 0.005 && dir.y > 0.0) {
      vec2 drift = dir.xz / (h + .24) + vec2(.028, -.018) * uTime;
      float billow = fbmClouds(drift * 2.7);
      float band = smoothstep(.015, .28, h);
      vec3 storm = mix(uHorizon, mix(uZenith, uHorizon, billow * billow), band);
      col = mix(col, storm, uRain * .88);
    }

    // Nocturnal Milky Way Galactic Band
    if (uStarIntensity > 0.15 && dir.y > 0.06) {
      float galaxyPlane = abs(dot(dir, normalize(vec3(0.42, 0.68, -0.59))));
      float galaxyBand = exp(-pow(galaxyPlane / 0.22, 2.0));
      float dustNoise = noise(dir.xz * 4.2 + vec2(1.7, 3.1)) * 0.65 + noise(dir.xz * 11.5) * 0.35;
      vec3 nebulaTint = mix(vec3(0.12, 0.25, 0.56), vec3(0.44, 0.20, 0.58), dustNoise);
      col += nebulaTint * galaxyBand * smoothstep(0.28, 0.78, dustNoise) * uStarIntensity * 0.20 * smoothstep(0.06, 0.32, dir.y);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const waterVertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFoamCrest;

  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec2 p = wp.xz;
    float swellAtten = 1.0 - smoothstep(450.0, 2200.0, length(p));
    // Match worldMath.getWaveHeight at the hull and along the shore. Dampen
    // only the short waves outside the camera's fine grid to prevent aliasing.
    float chopAtten = 1.0 - smoothstep(36.0, 124.0, distance(cameraPosition.xz, p));
    float a = 0.11*p.x + 1.25*uTime;
    float b = 0.22*dot(p,vec2(.7,.7)) + 1.8*uTime;
    float c = 0.41*dot(p,vec2(-.4,.9)) + 2.3*uTime;
    float d = 0.68*dot(p,vec2(.85,-.52)) + 3.1*uTime;
    float e = 1.15*dot(p,vec2(-.6,-.8)) + 3.9*uTime;
    vCrest = (.42*sin(a) + .24*sin(b) + (.14*sin(c) + .065*sin(d) + .032*sin(e))*chopAtten) * swellAtten;
    wp.y += vCrest;
    vec2 slope = vec2(.0462,0.)*cos(a) + vec2(.03696)*cos(b) +
         (vec2(-.02296,.05166)*cos(c) + vec2(.03757,-.02298)*cos(d) + vec2(-.02208,-.02944)*cos(e)) * chopAtten;
    slope *= swellAtten;
    vFoamCrest = max(0., vCrest * 1.16);
    vNormal = normalize(vec3(-slope.x, 1.0, -slope.y));
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const waterFragmentShader = /* glsl */ `
  ${skyFields}
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uFoam;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uHorizonCol;
  uniform vec3 uSkyZenith;
  uniform float uMoonVis;
  uniform float uSunsetWarmth;
  uniform vec3 uCameraPos;
  ${beamGLSL}
  uniform vec4 uBoatWake;
  uniform vec3 uHull;
  uniform sampler2D uFoamTrail;
  uniform sampler2D uSandBed;
  float dockDistance(vec2 p, vec2 center, vec2 halfSize) {
    vec2 d=abs(p-center)-halfSize;
    return length(max(d,0.))+min(max(d.x,d.y),0.);
  }
  uniform sampler2D uRipples;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vCrest;
  varying float vFoamCrest;

  float waterHash(vec2 p) {
    vec3 h = fract(vec3(p.xyx) * 0.1031);
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }

  float waterNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x),
      mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Track a lamp's silver path on the water. Resolve the cross-ray distance
  // separately so waves break up a long reflection at shallow view angles.
  float lampPath(vec2 delta, vec2 toward, float elevation, float height, vec2 ripple) {
    float d=dot(delta,toward);
    float side=dot(delta,vec2(-toward.y,toward.x));
    float width=.32+.083*max(d,0.);
    float offset=side/width+ripple.x*2.7;
    float v=(height-d*elevation)/(.62+.24*max(d,0.))+ripple.y*1.7;
    float falloff=1./(1.+offset*offset+v*v);
    return falloff*falloff*smoothstep(-.4,.4,d)*(1.-smoothstep(8.,24.,d));
  }

  // Dual-layer procedural cellular caustic pattern for sunlit sandy shallows
  float causticPattern(vec2 uv, float t) {
    vec2 p1 = uv * 0.38 + vec2(t * 0.14, -t * 0.11);
    vec2 p2 = uv * 0.56 + vec2(-t * 0.17, t * 0.13);
    float n1 = waterNoise(p1);
    float n2 = waterNoise(p2 + n1 * 1.45);
    float ridge1 = 1.0 - abs(sin(p1.x * 2.8 + n2 * 4.0) * cos(p1.y * 2.6 - n1 * 3.6));
    float ridge2 = 1.0 - abs(cos((p2.x - p2.y) * 2.4 + n1 * 3.4));
    return pow(clamp(ridge1 * 0.60 + ridge2 * 0.48, 0.0, 1.0), 4.8);
  }

  ${atollSurfaceGLSL}

  float atollShore(vec2 delta, float radius, float phase) {
    float angle = atan(delta.x, delta.y);
    return length(delta) / (radius * (1.0 + 0.075 * sin(angle * 3.0 + phase) + 0.044 * cos(angle * 5.0)));
  }

  void main() {
    vec2 p = vWorldPos.xz;
    // The chase camera can move after the ocean simulation tick.
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float cameraDistance = distance(vWorldPos, cameraPosition);
    // Smooth distance attenuation prevents distant wave aliasing / zebra striping toward the horizon
    float detail = 1.0 - smoothstep(28.0, 420.0, cameraDistance);
    float microDetail = 1.0 - smoothstep(16.0, 165.0, cameraDistance);
    float normalFlatten = 1.0 - smoothstep(140.0, 680.0, cameraDistance);

    // Mipmapped periodic slopes in tangent space. Three independent velocities
    // retain fine capillary waves up close and cheap, stable highlights far away.
    vec3 swell = texture2D(uRipples, p / 46.0 + uTime * vec2(.022,-.009)).rgb;
    vec3 chop = texture2D(uRipples, p.yx / 14.8 + uTime * vec2(-.025,-.016)).rgb;
    vec3 cap = texture2D(uRipples, p / 5.6 + uTime * vec2(.037,.016)).rgb;
    float wind = swell.b;
    float windFine = chop.b;
    float windMicro = cap.b;
    vec2 ripple = (swell.rg - .5)*.24 + (chop.gr - .5)*.21 + (cap.rg - .5)*.13*microDetail;
    vec3 baseNormal = normalize(mix(vec3(0.,1.,0.), vNormal, .30 + .70 * normalFlatten));
    vec3 n = normalize(baseNormal + vec3(ripple.x, 0., ripple.y) * detail * (1. + uRain * .62));

    // Exact Expanded Main Island + Island II + Venice Canal Bathymetry Match
    float dist = length(p);
    vec2 siteUV = vec2(p.x / 105.0, (p.y + 469.0) / 116.0);
    float siteAngle = atan(siteUV.x, siteUV.y);
    float site = length(siteUV) / (1.0 + sin(siteAngle * 3.0) * 0.067 + sin(siteAngle * 5.0 + 0.6) * 0.035);

    bool canal = abs(p.y + 95.0) < 24.0 && p.x > 65.0 && p.x < 365.0;

    float angle = atan(p.x, p.y);
    float absSin = abs(sin(angle));
    float airport = (angle + 0.82) / 0.45;
    float rawR = 228.0 + 52.0 * pow(absSin, 1.85)
      + 16.0 * exp(-pow(abs((angle - 1.62) / 0.52), 2.0))
      + 15.0 * exp(-pow(abs((angle - 2.34) / 0.44), 2.0))
      + 18.0 * exp(-pow(abs((angle - 0.78) / 0.44), 2.0))
      + 18.0 * exp(-pow(abs((angle + 1.88) / 0.52), 2.0))
      + 14.0 * exp(-pow(abs((angle + 2.42) / 0.42), 2.0))
      + 50.0 * exp(-airport * airport);
    float roadRadius = rawR - 23.0 * pow(max(0.0, -cos(angle)), 14.0);
    float northFac = pow(max(0.0, -cos(angle)), 10.0);
    float beach = (50.0 + 18.0 * pow(max(0.0, cos(angle)), 6.0)
      + 9.0 * cos(angle * 3.0 - 0.3)
      - 5.5 * sin(angle * 5.0 + 0.4)
      + 5.0 * cos(angle * 2.0)) * (1.0 - 0.34 * northFac);

    float shore = dist - roadRadius - beach;
    float solis = atollShore(p - vec2(${COASTAL_ATOLLS.solis.x}.0, ${COASTAL_ATOLLS.solis.z}.0), ${COASTAL_ATOLLS.solis.radius}.0, ${COASTAL_ATOLLS.solis.phase});
    float azurea = atollShore(p - vec2(${COASTAL_ATOLLS.azurea.x}.0, ${COASTAL_ATOLLS.azurea.z}.0), ${COASTAL_ATOLLS.azurea.radius}.0, ${COASTAL_ATOLLS.azurea.phase});
    float satellite = min(solis, azurea);
    float deep = canal ? 0.12 : min(min(smoothstep(-7.0, 62.0, shore), smoothstep(0.84, 1.32, site)), smoothstep(0.89, 1.32, satellite));
    float shallowShelf = 1.0 - smoothstep(-4.0, 34.0, shore);
    float islandTwoShallow = 1.0 - smoothstep(0.84, 1.18, site);
    float coastalShallow = canal ? 0.85 : max(max(shallowShelf, islandTwoShallow), 1.0 - smoothstep(0.90, 1.27, satellite));

    vec3 sunN = normalize(uSunDir);
    float daySun = 1.0 - smoothstep(0.15, 0.85, uMoonVis);

    // Clamped 3-Stop Beer-Lambert Turquoise-to-Sapphire Depth Ramp (zero purple/magenta artifacts)
    vec3 crystalAqua = clamp(mix(uShallow * 1.24 + vec3(0.0, 0.10, 0.11), uShallow * 1.08, uMoonVis), vec3(0.0), vec3(0.55, 0.88, 0.92));
    vec3 midTurquoise = mix(uShallow, uDeep, 0.38);
    vec3 water = mix(crystalAqua, midTurquoise, smoothstep(0.0, 0.44, deep));
    water = mix(water, uDeep, smoothstep(0.28, 1.0, pow(deep, 0.86)));
    water += (wind - 0.5) * vec3(0.008, 0.030, 0.036) * (1.0 - deep) * mix(0.30, 1.0, daySun);

    // Reuse the terrain detail map to reveal a refracted seabed. Integrate
    // transmitted light only on the near shelf, leaving deep water inexpensive.
    float dockShade=0.;
    float pilingFoam=0.;
    if (abs(p.x-103.)<28. && abs(p.y-311.)<39.) {
      float dock=min(dockDistance(p,vec2(110.,305.),vec2(2.8,27.)),
                     dockDistance(p,vec2(94.7,311.),vec2(12.5,2.5)));
      dock=min(dock,dockDistance(p,vec2(96.,321.75),vec2(2.,8.25)));
      dock=min(dock,dockDistance(p,vec2(84.,320.),vec2(1.25,6.5)));
      dock=min(dock,dockDistance(p,vec2(116.3,314.),vec2(3.5,5.)));
      dockShade=1.-smoothstep(-.6,2.8,dock);
      pilingFoam=(1.-smoothstep(.02,.42,abs(dock-.12)))*smoothstep(.45,.82,windFine);
    }
    float lagoon=1.-smoothstep(16.,64.,length(p-vec2(110.,314.)));
    float shelf=max(coastalShallow,.85*lagoon)*detail;
    if (shelf>.01) {
      vec2 bed=p+n.xz*(1.6+deep*2.)-viewDir.xz*(.8+deep);
      vec3 sand=texture2D(uSandBed,bed*.15).rgb;
      float shoal=texture2D(uSandBed,bed*.024).g;
      float grass=smoothstep(.48,.67,shoal+.26*(sand.g-.5));
      vec3 bottom=mix(vec3(.13,.61,.48),vec3(.016,.23,.20),grass)*(.57+.83*sand.r);
      float lightWeb=causticPattern(bed,uTime);
      bottom+=vec3(.25,.46,.32)*lightWeb*(1.-grass*.75);
      water=mix(water,bottom,shelf*daySun*(.19+.48*max(0.,viewDir.y)));
      water+=vec3(.0,.095,.1)*lagoon*daySun;
    }
    // Physical Subsurface Scattering (SSS) glowing through thin backlit emerald-turquoise wave crests
    float backLit = pow(max(0.0, dot(viewDir, -vec3(sunN.x, -sunN.y * 0.38, sunN.z))), 2.2);
    float crestHeight = smoothstep(-0.04, 0.52, vCrest) * normalFlatten;
    float sss = (0.28 + 0.72 * backLit) * crestHeight * (1.0 - max(dot(viewDir, n), 0.0));
    vec3 sssTint = mix(vec3(0.03, 0.58, 0.56), vec3(0.95, 0.48, 0.18), uSunsetWarmth * 0.62);
    water += sssTint * sss * (0.34 + 0.28 * (1.0 - deep)) * (0.20 + 0.80 * daySun);

    vec3 flatView = normalize(vec3(-viewDir.x, 0.0, -viewDir.z) + vec3(1e-5, 0.0, 0.0));
    vec3 flatSun = normalize(vec3(sunN.x, 0.0, sunN.z) + vec3(1e-5, 0.0, 0.0));
    float sunAzimuth = max(dot(flatView, flatSun), 0.0);
    vec3 warmScatter = mix(uSunColor, vec3(1.0, 0.44, 0.16), uSunsetWarmth)
                     * (0.035 + 0.15 * pow(sunAzimuth, 2.0) + 0.26 * uSunsetWarmth * pow(sunAzimuth, 1.45))
                     * (1.0 - smoothstep(0.28, 0.92, uMoonVis));
    vec3 horizon = uHorizonCol + warmScatter;

    // Physically Pleasing Schlick Fresnel + Sky & Soft Cloud Reflection
    float facing = max(dot(viewDir, n), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
    vec3 reflected = reflect(-viewDir, n);
    vec3 reflectedSky = mix(horizon, uSkyZenith, smoothstep(-0.04, 0.72, reflected.y));
    if (uFieldsReady > .01 && uMoonVis < .98) {
      vec3 reflectedFields = cloudFields(reflected, sunN, uSunsetWarmth, 2.6);
      reflectedSky = mix(reflectedSky, reflectedFields, smoothstep(0.,.15,reflected.y) * uFieldsReady * (1.-uMoonVis));
    }
    float reflCloud = waterNoise(reflected.xz / (max(reflected.y, 0.14) + 0.24) * 2.1 + vec2(uTime * 0.008, 0.0));
    vec3 cloudReflCol = mix(vec3(0.94, 0.97, 1.0), vec3(1.0, 0.64, 0.36), uSunsetWarmth) * (1.0 - uMoonVis * 0.72);
    reflectedSky = mix(reflectedSky, cloudReflCol, smoothstep(0.56, 0.80, reflCloud) * 0.20 * smoothstep(0.05, 0.45, reflected.y));

    // Multi-Lobe GGX Microfacet Solar Specular Path + Crisp Dancing Diamond Glints
    vec3 halfSun = normalize(viewDir + sunN);
    float ndh = max(dot(n, halfSun), 0.0);
    // Widen glints where several chop normals share a pixel.
    vec3 slopeX = dFdx(n), slopeY = dFdy(n);
    float variance = min(.038, .18 * (dot(slopeX,slopeX) + dot(slopeY,slopeY)));
    float rough = sqrt(pow(mix(0.18, 0.048, detail),2.) + variance);
    float a2 = rough * rough * rough * rough;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float ggxSpec = a2 / max(3.14159 * denom * denom, 1e-4);
    float solarPath = pow(max(dot(reflected, sunN), 0.0), 22.0);
    float tightGlint = pow(ndh, 340.0 / (1. + 64. * variance)) * 1.45 * detail / (1. + 64. * variance);
    float sparkleMask = smoothstep(0.64, 0.94, windMicro);
    float diamondSparkle = smoothstep(0.9960, 0.9995, ndh) * (2.0 + 2.4 * sparkleMask) * microDetail / (1. + 120. * variance);

    // Bridge & Pier Soft Ocean Shadows
    vec2 crossing = p + sunN.xz * 13.0;
    float bridgeShadow = (1.0 - smoothstep(14.0, 23.0, abs(crossing.x))) *
      smoothstep(-399.0, -372.0, crossing.y) * (1.0 - smoothstep(-250.0, -224.0, crossing.y));
    float pierShadow = (1.0 - smoothstep(46.0, 54.0, abs(crossing.x))) *
      smoothstep(-692.0, -678.0, crossing.y) * (1.0 - smoothstep(-524.0, -508.0, crossing.y));

    // Prefer blue-green transmission through the shelf. The dock water is
    // deeper than the surrounding shoals, even close to the pontoons.
    water *= mix(vec3(.52,.78,.89),vec3(.23,.52,.68),lagoon);
    water = mix(water, water * vec3(.5,.47,.52), uRain);
    vec3 col = mix(
      water * (1.0 - max(bridgeShadow, pierShadow * 0.85) * mix(0.18, 0.36, daySun)),
      reflectedSky,
      .026 + fresnel * .70
    );
    col += uSunColor * (solarPath * 0.15 + min(ggxSpec, 2.8) * 0.023 * (0.42 + wind * 0.78) + tightGlint + diamondSparkle)
      * (0.14 + 0.86 * daySun);

    // Neon Ferris Wheel & Coaster water reflections — strictly twilight/sunset/midnight so daytime shallows stay pure turquoise!
    float nightPierFactor = smoothstep(0.18, 0.85, uMoonVis) * 0.26 + smoothstep(0.35, 0.95, uSunsetWarmth) * 0.08;
    if (nightPierFactor > 0.005 && p.y < -485.0 && p.y > -735.0 && abs(p.x) < 115.0) {
      float pierProximity = (1.0 - smoothstep(44.0, 110.0, abs(p.x))) *
        smoothstep(-735.0, -675.0, p.y) * (1.0 - smoothstep(-515.0, -485.0, p.y));
      float wheelShimmer = pow(max(0.0, sin(p.x * 0.45 + n.x * 11.0 + uTime * 2.2)), 3.0);
      float coasterShimmer = pow(max(0.0, cos(p.y * 0.38 + n.z * 11.0 - uTime * 2.8)), 3.0);
      vec3 neonWaterGlow = vec3(0.92, 0.30, 0.60) * wheelShimmer + vec3(0.20, 0.76, 1.0) * coasterShimmer;
      col += neonWaterGlow * pierProximity * nightPierFactor;
    }

    // Moonlit Silver Reflection Path on Waves during Twilight & Midnight
    if (uMoonVis > 0.05) {
      vec3 moonDir = normalize(vec3(-0.955, 0.23, -0.19));
      float lunarPath = pow(max(dot(reflected, moonDir), 0.0), 26.0);
      float lunarGlitter = pow(max(dot(n, normalize(viewDir + moonDir)), 0.0), mix(44.0, 180.0, detail));
      col += vec3(0.70, 0.86, 1.0) * (lunarPath * 0.30 + lunarGlitter * (0.28 + wind * 0.62)) * uMoonVis;
    }

    // Animated Multi-Band Breaking Shoreline Surf Foam + Subtle Whitecaps + Boat V-Wake
    float tideSwash = 3.0 * sin(uTime * 0.55 + wind * 3.0);
    float shoreDist = shore + tideSwash;
    float headlandBand = abs(shoreDist) / 15.0;
    float islandTwoBand = abs(site - 0.965) / 0.15;
    float tideLine = min(headlandBand, islandTwoBand);
    float breakCoord = headlandBand < islandTwoBand ? shore * 0.58 : site * 52.0;
    float surfWaveA = sin(breakCoord + wind * 4.8 + 1.80 * uTime);
    float surfWaveB = sin(breakCoord * 1.62 - windFine * 3.4 + 2.45 * uTime);
    float foamWeb = smoothstep(.34, .70, windFine * .58 + windMicro * .42);
    float spindrift = smoothstep(.18,.74,windMicro + (wind - .5)*.5);
    float primaryBreaker = (1.0 - smoothstep(0.18, 1.05, tideLine)) * smoothstep(0.48, 0.92, surfWaveA) * (0.58 + 0.42 * foamWeb);
    float secondarySwash = (1.0 - smoothstep(0.05, 0.50, tideLine)) * smoothstep(0.38, 0.88, surfWaveB) * (0.48 + 0.52 * foamWeb) * 0.64;
    float waterEdgeKiss = (1.0 - smoothstep(0.0, 1.35, abs(shore + 1.2 * sin(uTime * 0.9 + wind * 4.0))))
      * (0.45 + 0.55 * foamWeb) * 0.52;
    if (satellite < 1.25) {
      vec3 profile = solis < azurea ? ${solisSurface} : ${azureaSurface};
      // Convert height difference to metres along the slope, including the interior reef shoreline.
      float wetDistance = (vWorldPos.y - profile.x) / max(0.08, length(profile.yz));
      float wash = sin(uTime * 1.6 + wind * 4.7) * 0.48 + (windFine - 0.5) * 0.54;
      float satelliteBand = wetDistance + wash;
      float edge = 1.0 - smoothstep(0.18, 0.98, abs(satelliteBand - 0.56));
      float crest = (1.0 - smoothstep(0.18, 0.92, abs(satelliteBand - 2.2))) * (0.22 + 0.78 * foamWeb);
      float ebb = (1.0 - smoothstep(0.32, 1.33, abs(satelliteBand - 4.5 - 0.74 * sin(uTime + wind * 6.0))))
        * smoothstep(0.31, 0.75, windFine + windMicro * 0.25);
      waterEdgeKiss += edge * (0.38 + 0.56 * foamWeb) + crest * 0.54 + ebb * 0.34;
    }
    float shoreFoam = clamp(primaryBreaker + secondarySwash + waterEdgeKiss, 0.0, 0.9);
    if (canal) shoreFoam *= 0.22;

    float whitecap = smoothstep(0.56, 0.88, vFoamCrest + (wind - 0.48) * 0.34) * (0.42 + 0.58 * foamWeb) * detail * 0.24;

    whitecap *= 1. + 1.8 * uRain;
    float wakeFoam = 0.0;
    float wakeSpeed = abs(uBoatWake.w);
    vec2 rel = p - uBoatWake.xy;
    float range2 = dot(rel,rel);
    if (uHull.z > .5 && range2 < 1024.) {
      vec2 fwd = vec2(sin(uBoatWake.z), cos(uBoatWake.z));
      float along = dot(rel, fwd);
      float side = abs(dot(rel, vec2(fwd.y,-fwd.x)) + (windFine-.5)*.22);
      float beam = uHull.x, len = uHull.y;
      // Soft contact under the keel, broken up by surface ripples.
      vec2 hull = vec2(side,along)/(uHull.xy+vec2(.25,.12));
      col *= 1.-.55*(1.-smoothstep(.26,1.78,dot(hull,hull)));
      if (wakeSpeed > 1.2) {
        float aft = -along*sign(uBoatWake.w);
        float stern = aft-.76*len;
        float wash = smoothstep(-.52,.1,stern);
        float width = beam*(.48+.52*smoothstep(-len,0.,aft)) + max(0.,stern)*.30;
        // Break the crest into rolling scallops as the wash spreads.
        float churn = waterNoise(vec2(stern*2.1-uTime*4.8,side*3.4)+chop.rg);
        float widening = smoothstep(0.,5.,stern);
        float ridge = abs(side-width+(windFine-.5)*.38+(churn-.5)*(.15+.61*widening));
        float bow = 1.-smoothstep(.03,.22+.22*beam+.07*max(stern,0.),ridge);
        float jet = 1.-smoothstep(.12,.74*beam+.14*max(stern,0.),side);
        float fade = smoothstep(-len,-.36*len,aft)*(1.-smoothstep(1.,9.,stern));
        float power = smoothstep(1.2,21.,wakeSpeed)*fade;
        float bubbles = smoothstep(.31,.69,churn*.42+windMicro*.36+windFine*.22);
        float froth = .14+.74*bubbles+.26*foamWeb;
        float aerated = (1.-smoothstep(.17,width+.33,side))*wash*power;
        vec3 suspended = mix(vec3(.018,.19,.21),uFoam,.15+.43*bubbles);
        col=mix(col,suspended,(.24+.42*bubbles)*aerated);
        col += vec3(.015,.17,.16)*wash*jet*power*daySun;
        wakeFoam = (bow*.88+jet*wash*mix(.79,.32,widening))*power*froth;
      }
    }

    vec2 wakeUV=(p-uBoatWake.xy+(chop.xy-.5)*1.65)/128.+.5;
    if (all(lessThan(abs(wakeUV-.5),vec2(.498)))) {
      float history=texture2D(uFoamTrail,wakeUV).a;
      wakeFoam=max(wakeFoam,history*(.12+foamWeb*.69+.31*spindrift));
    }
    // Broken reflections from the two jet ski pontoons and their support piles.
    if (p.y>295. && p.y<399. && p.x>57. && p.x<132.) {
      vec2 surface=p+(chop.xy-.5)*.75;
      float dockExcess=max(abs(surface.x-110.)-2.76,abs(surface.y-311.)-21.);
      float edge=abs(dockExcess);
      float pier=min(abs(surface.x-72.),abs(surface.x-114.4));
      float shade=(1.-smoothstep(4.,8.,pier))*smoothstep(343.,350.,p.y)*(1.-smoothstep(389.,396.,p.y));
      col*=1.-.32*shade-.24*(1.-smoothstep(0.,2.,dockExcess));
      col+=vec3(.03,.13,.12)*daySun*(1.-smoothstep(.3,4.,edge))*foamWeb;
      pilingFoam+=.54*(1.-smoothstep(.06,.44,edge))*(.4+foamWeb);

    }
    if (uMoonVis>.1 && p.x>50. && p.x<145. && p.y>264. && p.y<418.) {
      float horizontal=max(.08,length(viewDir.xz));
      vec2 toward=viewDir.xz/horizontal;
      float elevation=max(.06,viewDir.y/horizontal);
      vec2 jitter=chop.rg-.5;
      float glitter=.12+1.45*smoothstep(.32,.78,windFine*.6+windMicro*.4);
      vec3 lights=vec3(0.);
      if(p.y<351.) {
        // Nearest lit piling on each edge of the main jetty. Two sockets
        // are omitted where the cross dock interrupts the rope railing.
        float row=clamp(floor((p.y-toward.y*min(12.,2.29/elevation)-278.2)/10.72+.5),0.,5.);
        // No light at row three where the walkway crosses.
        float z=278.2+row*10.72;
        float h=2.29-vWorldPos.y;
        float posts=(row==3.?0.:1.)*(lampPath(p-vec2(107.33,z),toward,elevation,h,jitter)
                  +lampPath(p-vec2(112.67,z),toward,elevation,h,jitter))
                  +lampPath(p-vec2(119.67,318.8),toward,elevation,h,jitter);
        lights+=vec3(1.,.53,.18)*posts*1.45;
        lights+=vec3(.09,.71,.78)*lampPath(p-vec2(115.75,317.59),toward,elevation,4.04-vWorldPos.y,jitter);
      }
      if(p.y>328.) {
        bool race=p.x>93.;
        vec2 entry=race?vec2(114.4,346.):vec2(72.,349.);
        float edge=race?5.77:5.27;
        float h= .89-vWorldPos.y;
        float marks=lampPath(p-entry-vec2(edge,0.),toward,elevation,h,jitter)
                   +lampPath(p-entry+vec2(edge,0.),toward,elevation,h,jitter);
        vec2 crest=entry+vec2(0.,44.);
        float top=(race?5.5:7.45)-vWorldPos.y;
        marks+=lampPath(p-crest-vec2(edge,0.),toward,elevation,top,jitter)
              +lampPath(p-crest+vec2(edge,0.),toward,elevation,top,jitter);
        lights+=(race?vec3(1.,.48,.065):vec3(.07,.87,1.))*marks*1.7;
      }
      col+=lights*glitter*smoothstep(.1,.85,uMoonVis)*smoothstep(.12,.55,horizontal);
    }

    if(range2<441. && uHull.z>.5) col+=vec3(.082,.33,.45)*skiBeam(p+ripple*1.6)*(.42+.58*windFine);
    col*=1.-dockShade*.59;
    col = mix(col, uFoam, clamp(pilingFoam*.57+shoreFoam * (.43 + spindrift * .53) + whitecap + wakeFoam, .0, .93));

    float haze = smoothstep(mix(200.,32.,uRain), mix(1230.,265.,uRain), cameraDistance);
    if (!gl_FrontFacing) {
      col = mix(vec3(.008,.18,.21), uHorizonCol, smoothstep(.44,1.,abs(viewDir.y)) * .63);
      // At grazing angles the coarse grid exposes distant wave backs.
      // Preserve the submerged view but fade those facets into the same sky.
      haze = max(haze,smoothstep(38.,165.,cameraDistance))*smoothstep(-.4,.1,cameraPosition.y-vWorldPos.y+vCrest);
    }
    col = mix(col, horizon, haze);
    float distantFade = 1.0 - smoothstep(1680.0, 3100.0, cameraDistance);
    gl_FragColor = vec4(col, distantFade * mix(0.91, 0.99, max(deep, max(haze, fresnel))));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const sphereVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const sphereFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform int uMode;
  varying vec2 vUv;
  varying vec3 vNormal;

  void main() {
    vec2 grid = vec2(280.0, 140.0);
    vec2 ipos = floor(vUv * grid);
    vec2 fpos = fract(vUv * grid);
    float dotMask = (1.0 - smoothstep(0.28, 0.45, distance(fpos, vec2(0.5))));

    vec3 col = vec3(0.05, 0.12, 0.24);
    if (uMode == 0) {
      float wave = sin(ipos.x * 0.14 - uTime * 2.4) * cos(ipos.y * 0.18 + uTime * 1.2);
      col = mix(vec3(0.06, 0.28, 0.58), vec3(0.22, 0.78, 0.98), wave * 0.5 + 0.5);
    } else if (uMode == 1) {
      float pulse = sin(ipos.x * 0.26 + uTime * 8.0) * 0.5 + 0.5;
      col = mix(vec3(0.55, 0.08, 0.12), vec3(1.0, 0.38, 0.14), pulse);
    } else if (uMode == 2) {
      float scan = step(0.80, fract(ipos.y * 0.12 - uTime * 2.2));
      col = mix(vec3(0.05, 0.06, 0.12), vec3(0.65, 0.42, 1.0), scan);
    } else {
      float rain = sin(ipos.x * 0.20 + uTime * 7.5) * 0.5 + 0.5;
      col = mix(vec3(0.08, 0.85, 0.48), vec3(1.0, 0.84, 0.18), rain);
    }
    float rim = 0.7 + 0.3 * max(vNormal.y, 0.0);
    gl_FragColor = vec4(col * (0.35 + 0.75 * dotMask) * rim, 1.0);
  }
`;

export const beamVertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const beamFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    float verticalFade = pow(1.0 - vUv.y, 1.5);
    float pulse = 0.85 + 0.15 * sin(uTime * 3.0);
    gl_FragColor = vec4(uColor, verticalFade * 0.36 * pulse);
  }
`;

export const terrainVertexShader = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vec4 mvPosition = viewMatrix * worldPosition;
    vec3 transformedNormal = normalize(normalMatrix * normal);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    #include <shadowmap_vertex>
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const terrainFragmentShader = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform sampler2D uGroundDetail;
  uniform vec3 uSunDir;
  uniform vec3 uHorizonCol;
  uniform vec3 uSunLightCol;
  uniform vec3 uAmbientCol;
  uniform vec3 uSunColor;
  uniform float uSunsetWarmth;
  uniform float uMoonVis;
  uniform vec3 uCameraPos;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying vec2 vUv;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  ${atollSurfaceGLSL}

  vec3 noiseSlope(vec2 p) {
    vec2 cell = floor(p);
    vec2 t = fract(p);
    vec2 w = t * t * (3.0 - 2.0 * t);
    vec2 dw = 6.0 * t * (1.0 - t);
    float a = hash(cell);
    float b = hash(cell + vec2(1.0, 0.0));
    float c = hash(cell + vec2(0.0, 1.0));
    float d = hash(cell + vec2(1.0, 1.0));
    return vec3(mix(mix(a, b, w.x), mix(c, d, w.x), w.y),
      dw.x * mix(b - a, d - c, w.y),
      dw.y * mix(c - a, d - b, w.x));
  }

  vec3 sandDetail(vec2 p) {
    vec3 sum = vec3(0.0);
    float amp = 0.5;
    mat2 rotateScale = mat2(0.83, 0.56, -0.56, 0.83) * 2.03;
    mat2 basis = mat2(1.0);
    for (int i = 0; i < 4; i++) {
      vec3 layer = noiseSlope(p);
      sum += amp * vec3(layer.x, dot(basis[0], layer.yz), dot(basis[1], layer.yz));
      basis = rotateScale * basis;
      p = rotateScale * p + vec2(21.6, 29.2);
      amp *= 0.48;
    }
    return sum;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    vec3 n = normalize(vNormal);
    vec3 sunDir = normalize(uSunDir);
    vec3 viewDir = normalize(uCameraPos - vWorldPos);
    vec3 halfVec = normalize(viewDir + sunDir);

    // One packed sample per fragment. The mip chain filters minute shell,
    // blade and aggregate variations as the camera pulls back.
    vec3 scans = texture2D(uGroundDetail, p * 0.18).rgb - vec3(0.5);
    float sandGrain = scans.r * 0.56;
    float grassGrain = scans.g * 0.43;
    float asphaltGrain = scans.b * 0.39;

    // Full Metropolis Street Grid Mask (Avenues, Cross Boulevards, Sidewalks, Canal & Runway)
    bool inCanalCut = abs(p.y + 95.0) < 21.0 && p.x > 72.0 && p.x < 365.0;
    bool onGrandCentral = abs(p.x) < 18.0 && p.y > -225.0 && p.y < 195.0;
    bool onNorthCross = abs(p.y + 120.0) < 10.0 && abs(p.x) < 145.0;
    bool onMidtownCross = abs(p.y) < 11.0 && abs(p.x) < 155.0;
    bool onSouthCross = abs(p.y - 80.0) < 10.0 && abs(p.x) < 155.0;
    bool onCrossBlvd = (onNorthCross || onMidtownCross || onSouthCross) && !inCanalCut;
    bool onRunway = p.x > -210.0 && p.x < -45.0 && p.y > 135.0 && p.y < 175.0;
    bool onRoad = onGrandCentral || onCrossBlvd || onRunway;

    bool onGrandSidewalk = abs(p.x) >= 18.0 && abs(p.x) < 24.0 && p.y > -225.0 && p.y < 195.0;
    bool onNorthSidewalk = abs(p.y + 120.0) >= 10.0 && abs(p.y + 120.0) < 14.0 && abs(p.x) < 145.0;
    bool onMidtownSidewalk = abs(p.y) >= 11.0 && abs(p.y) < 15.0 && abs(p.x) < 155.0;
    bool onSouthSidewalk = abs(p.y - 80.0) >= 10.0 && abs(p.y - 80.0) < 14.0 && abs(p.x) < 155.0;
    bool onSidewalk = !onRoad && !inCanalCut && (onGrandSidewalk || onNorthSidewalk || onMidtownSidewalk || onSouthSidewalk);

    vec3 albedo = vec3(0.25);
    float specStrength = 0.0;
    float specPower = 24.0;
    float grassSheenMask = 0.0;
    float windGustVal = 0.0;

    bool satelliteSand = length(p - vec2(430.0, 340.0)) < 105.0 || length(p - vec2(-430.0, -290.0)) < 93.0;
    if (satelliteSand) {
      bool onSolis = p.x > 0.0;
      vec3 profile = onSolis ? ${solisSurface} : ${azureaSurface};
      float h = profile.x;
      float slope = length(profile.yz);
      float detail = 1.0 - smoothstep(27.0, 170.0, distance(uCameraPos, vWorldPos));
      vec3 dunes = sandDetail(p * 0.27);
      vec3 grain = sandDetail(p * 1.42);
      vec2 rippleAxis = onSolis ? vec2(2.2, 1.61) : vec2(-1.95, 2.04);
      float phase = dot(p, rippleAxis) + dunes.x * 7.2;
      float ripple = sin(phase);
      vec2 rippleSlope = cos(phase) * (rippleAxis + dunes.yz * (7.2 * 0.27));
      vec2 relief = dunes.yz * (0.073 * 0.27) + rippleSlope * (0.025 * detail) + grain.yz * (0.012 * 1.42 * detail);
      float vegetationNoise = fbm(p * 0.086);
      float wet = (1.0 - smoothstep(0.07, 0.95, h + sin(uTime * 1.75 + dunes.x * 6.0) * 0.11));
      float scrub = smoothstep(1.96, 3.8, h + (vegetationNoise - 0.48) * 2.1);
      float rock = smoothstep(0.23, 0.39, slope + (vegetationNoise - 0.47) * 0.09) * smoothstep(1.35, 2.9, h);
      float strata = sin(h * 8.0 + dunes.x * 3.1 + p.x * 0.055 + p.y * 0.035);
      vec2 stoneSlope = grain.yz * (0.05 * 1.42) + cos(h * 8.0 + dunes.x * 3.1 + p.x * 0.055 + p.y * 0.035)
        * (profile.yz * 8.0 + dunes.yz * (3.1 * 0.27) + vec2(0.055, 0.035)) * 0.016;
      vec2 gradient = profile.yz + mix(relief * mix(1.0, 0.28, wet), stoneSlope * detail, rock);
      n = normalize(vec3(-gradient.x, 1.0, -gradient.y));

      vec3 dry = vec3(0.93, 0.83, 0.66) + (dunes.x - 0.45) * 0.16 + (ripple * 0.019 + (grain.x - 0.45) * 0.115) * detail;
      vec3 wash = vec3(0.64, 0.53, 0.38) + (grain.x - 0.46) * 0.055;
      vec3 grass = mix(vec3(0.25, 0.37, 0.16), vec3(0.56, 0.61, 0.31), smoothstep(0.19, 0.78, vegetationNoise));
      grass += (grain.x - 0.45) * 0.12;
      vec3 limestone = mix(vec3(0.47, 0.46, 0.39), vec3(0.79, 0.75, 0.62), smoothstep(-0.75, 0.82, strata * 0.62 + vegetationNoise * 0.5));
      albedo = mix(mix(mix(dry, wash, wet) + sandGrain, grass + grassGrain, scrub), limestone, rock);
      specStrength = mix(mix(0.085, 0.64, wet), 0.09, max(scrub, rock));
      specPower = mix(21.0, 83.0, wet);
      grassSheenMask = scrub * (1.0 - rock);
      windGustVal = 0.5 + 0.5 * sin(dot(p, vec2(0.16, 0.11)) - uTime * 2.1 + vegetationNoise * 4.0);
    } else if (p.y < -330.0) {
      float grain = fbm(p * 1.8);
      float macroN = fbm(p * 0.05);
      float bladeN1 = noise(p * 18.0);
      float bladeN2 = noise(p * 55.0);
      float windPhase = dot(p, vec2(0.16, 0.11)) - uTime * 2.35 + macroN * 3.8;
      float windWave = sin(windPhase) * 0.5 + 0.5;
      windGustVal = windWave;

      float sandRipple = sin(p.x * 2.0 + p.y * 1.5 + grain * 2.8) * 0.5 + 0.5;
      vec3 wetIslandSand = vec3(0.60, 0.48, 0.32);
      vec3 dryIslandSand = vec3(0.89, 0.77, 0.56) + (sandRipple - 0.5) * 0.025;
      vec3 beach = mix(wetIslandSand, dryIslandSand, smoothstep(0.25, 1.35, vWorldPos.y));
      vec3 parkGrass = mix(vec3(0.09, 0.27, 0.07), vec3(0.19, 0.41, 0.13), smoothstep(0.2, 0.8, macroN));
      parkGrass = mix(parkGrass, vec3(0.32, 0.50, 0.17), windWave * 0.30);
      parkGrass *= 0.86 + 0.24 * bladeN1;
      float grassBlend = smoothstep(1.35, 2.35, vWorldPos.y);
      albedo = mix(beach + sandGrain, parkGrass + grassGrain, grassBlend);
      grassSheenMask = grassBlend;
      specStrength = mix(0.44 * (1.0 - smoothstep(0.25, 1.05, vWorldPos.y)), 0.10, grassBlend);
      specPower = mix(64.0, 18.0, grassBlend);
      n = normalize(n + vec3((bladeN2 - 0.5) * 0.22 + windWave * 0.07, 0.0, (bladeN1 - 0.5) * 0.22) * grassBlend);

      // Paved Promenade Boulevard from North Bay Bridge (z = -402) to Wonder Ocean Pier Entrance (z = -520)
      float roadDist = abs(p.x);
      if (p.y < -395.0 && p.y > -530.0 && roadDist < 9.5) {
        // Sun-weathered slate-charcoal asphalt (sRGB ~0.27 -> linear ~0.056, never pitch black!)
        vec3 promenadeAsphalt = vec3(0.255, 0.272, 0.302) + asphaltGrain + (grain - 0.5) * 0.04;
        if (abs(roadDist - 0.25) < 0.12) promenadeAsphalt = vec3(0.96, 0.74, 0.16);
        else if (abs(roadDist - 8.6) < 0.16) promenadeAsphalt = vec3(0.92, 0.94, 0.96);
        float roadMask = 1.0 - smoothstep(8.9, 9.5, roadDist);
        albedo = mix(albedo, promenadeAsphalt, roadMask);
        grassSheenMask *= 1.0 - roadMask;
        specStrength = mix(specStrength, 0.18, roadMask);
      }
    } else if (onRoad) {
      // Sun-weathered slate-charcoal asphalt base with fine mineral micro-grain (matches road textures cleanly)
      float aggCoarse = noise(p * 8.5);
      float aggFine = noise(p * 32.0);
      float aggMicro = scans.b + 0.5;
      vec3 asphaltBase = vec3(0.248, 0.265, 0.294);
      asphaltBase += (aggFine - 0.5) * 0.028 + (aggMicro - 0.5) * 0.032 + (aggCoarse - 0.5) * 0.020;

      // Subtle tar repair seams
      float tarSeam = smoothstep(0.485, 0.5, abs(sin(p.y * 0.19 + noise(p * 0.6) * 2.2))) *
                      smoothstep(0.62, 0.78, noise(p * 0.35));
      asphaltBase = mix(asphaltBase, vec3(0.155, 0.168, 0.188), tarSeam * 0.65);

      // Subtle wheel-track wear lanes
      float wearTrack1 = exp(-pow(abs((abs(p.x) - 4.5) / 2.0), 2.0));
      float wearTrack2 = exp(-pow(abs((abs(p.x) - 12.5) / 2.0), 2.0));
      float tireWear = clamp(wearTrack1 + wearTrack2, 0.0, 1.0) * (onGrandCentral ? 1.0 : 0.35);
      asphaltBase = mix(asphaltBase, vec3(0.215, 0.230, 0.256), tireWear * 0.42);

      n = normalize(n + vec3((aggMicro - 0.5) * 0.055, 0.0, (aggFine - 0.5) * 0.055));
      albedo = asphaltBase + asphaltGrain;
      specStrength = 0.12 + tireWear * 0.18 + aggMicro * 0.05;
      specPower = mix(28.0, 44.0, tireWear * 0.6);

      float paintNoise = 0.88 + 0.12 * aggFine;
      vec3 yellowPaint = vec3(0.96, 0.73, 0.14) * paintNoise;
      vec3 whitePaint = vec3(0.93, 0.95, 0.97) * paintNoise;

      bool inIntersectionBox = onGrandCentral && onCrossBlvd;

      bool inGrandZebra =
        abs(abs(p.y) - 13.5) < 2.2 ||
        abs(abs(p.y + 120.0) - 12.2) < 2.2 ||
        abs(abs(p.y - 80.0) - 12.2) < 2.2 ||
        abs(p.y + 60.0) < 2.2 ||
        abs(p.y - 40.0) < 2.2;

      bool inCrossZebra = onCrossBlvd && abs(abs(p.x) - 20.2) < 2.2;

      if (onGrandCentral && p.y > -220.0 && p.y < 190.0) {
        if (abs(abs(p.x) - 0.32) < 0.14 && !inGrandZebra && !inIntersectionBox) {
          albedo = yellowPaint;
          specStrength = 0.36;
        }
        if (abs(abs(p.x) - 9.0) < 0.13 && fract(p.y * 0.12) < 0.45 && !inGrandZebra && !inIntersectionBox) {
          albedo = whitePaint;
          specStrength = 0.36;
        }
        if (abs(abs(p.x) - 16.8) < 0.16 && !inIntersectionBox) {
          albedo = whitePaint;
          specStrength = 0.34;
        }
        if (inGrandZebra && abs(p.x) < 16.5) {
          float zebra = step(0.45, fract(p.x * 0.65));
          albedo = mix(albedo, whitePaint, zebra * 0.92);
          specStrength = mix(specStrength, 0.35, zebra);
        }
      }

      if (onCrossBlvd && !onGrandCentral) {
        float centerZ = onNorthCross ? -120.0 : (onMidtownCross ? 0.0 : 80.0);
        float halfW = onMidtownCross ? 11.0 : 10.0;
        float dz = abs(p.y - centerZ);

        if (abs(dz - 0.28) < 0.12 && !inCrossZebra) {
          albedo = yellowPaint;
          specStrength = 0.36;
        } else if (abs(dz - 5.0) < 0.12 && fract(p.x * 0.12) < 0.45 && !inCrossZebra) {
          albedo = whitePaint;
          specStrength = 0.36;
        } else if (abs(dz - (halfW - 1.1)) < 0.15) {
          albedo = whitePaint;
          specStrength = 0.34;
        }

        if (inCrossZebra && dz < halfW - 1.2) {
          float zebra = step(0.45, fract(p.y * 0.65));
          albedo = mix(albedo, whitePaint, zebra * 0.92);
          specStrength = mix(specStrength, 0.35, zebra);
        }
      }

      if (onRunway) {
        float rwCenterZ = 155.0;
        if (abs(p.y - rwCenterZ) < 0.35 && fract(p.x * 0.08) < 0.55) {
          albedo = vec3(0.92, 0.94, 0.96);
        }
        if (abs(abs(p.y - rwCenterZ) - 19.2) < 0.22) {
          albedo = vec3(0.92, 0.94, 0.96);
        }
        if ((abs(p.x + 202.0) < 4.5 || abs(p.x + 53.0) < 4.5) && abs(p.y - rwCenterZ) < 11.5) {
          float keyMask = step(0.45, fract(p.y * 0.6));
          albedo = mix(albedo, vec3(0.93, 0.95, 0.97), keyMask);
        }
      }

      if (onGrandCentral && !onCrossBlvd && abs(abs(p.x) - 18.0) < 0.45) {
        float gutterAO = smoothstep(0.0, 0.45, abs(abs(p.x) - 18.0));
        albedo *= 0.52 + 0.48 * gutterAO;
      }
    } else if (onSidewalk) {
      float ax = abs(p.x);
      bool isCurbEdge =
        (onGrandSidewalk && ax < 18.6) ||
        (onNorthSidewalk && abs(p.y + 120.0) < 10.6) ||
        (onMidtownSidewalk && abs(p.y) < 11.6) ||
        (onSouthSidewalk && abs(p.y - 80.0) < 10.6);

      if (isCurbEdge) {
        vec3 graniteCurb = vec3(0.77, 0.74, 0.70) + (noise(p * 24.0) - 0.5) * 0.05;
        albedo = graniteCurb * 0.82;
        specStrength = 0.15;
      } else {
        // Warm Honed Travertine Promenade Pavers with crisp mortar joints
        vec2 tileUV = p * 0.82;
        vec2 tileId = floor(tileUV);
        vec2 tileF = fract(tileUV);
        float tileVar = hash(tileId) * 0.065 - 0.032;
        float stoneGrain = asphaltGrain;
        vec3 paver = vec3(0.84, 0.81, 0.76) + tileVar + stoneGrain;

        float jointX = smoothstep(0.0, 0.042, tileF.x) * smoothstep(0.0, 0.042, 1.0 - tileF.x);
        float jointY = smoothstep(0.0, 0.042, tileF.y) * smoothstep(0.0, 0.042, 1.0 - tileF.y);
        float mortarMask = jointX * jointY;
        albedo = mix(vec3(0.52, 0.49, 0.45), paver, mortarMask);
        specStrength = 0.18;
        specPower = 36.0;
      }
    } else {
      // Urban City Blocks, Terraced Resort Meadows & Golden Riviera Beaches
      float h = vWorldPos.y;
      float slope = 1.0 - n.y;
      float macroN = fbm(p * 0.036);
      float medN = fbm(p * 0.16);
      float bladeN1 = noise(p * 15.0);
      float bladeN2 = noise(p * 52.0);
      float bladeN3 = 0.5 + scans.g;
      float microBlades = bladeN1 * 0.52 + bladeN2 * 0.32 + bladeN3 * 0.16;

      float windPhase = dot(p, vec2(0.16, 0.11)) - uTime * 2.35 + macroN * 3.8;
      float windWave = sin(windPhase) * 0.5 + 0.5;
      float windRipple = sin(windPhase * 2.4 + bladeN1 * 2.0) * 0.5 + 0.5;
      windGustVal = windWave * 0.65 + windRipple * 0.35;

      bool inMetropolisBlocks = abs(p.x) < 140.0 && abs(p.y) < 168.0 && !inCanalCut && h > 2.2;

      if (inMetropolisBlocks) {
        vec2 blockUV = p * 0.45;
        vec2 blockId = floor(blockUV);
        vec2 blockF = fract(blockUV);
        float jX = smoothstep(0.0, 0.04, blockF.x) * smoothstep(0.0, 0.04, 1.0 - blockF.x);
        float jY = smoothstep(0.0, 0.04, blockF.y) * smoothstep(0.0, 0.04, 1.0 - blockF.y);
        float tileJoint = jX * jY;
        float tileTone = hash(blockId) * 0.055 - 0.025;
        vec3 plazaStone = mix(vec3(0.45, 0.46, 0.48), vec3(0.72, 0.72, 0.71) + tileTone + asphaltGrain, tileJoint);

        vec3 cityTurfA = vec3(0.145, 0.235, 0.095);
        vec3 cityTurfB = vec3(0.24, 0.334, 0.155);
        vec3 sunTipTurf = vec3(0.42, 0.455, 0.195);
        float mowStripe = 0.5 + 0.5 * sin((p.x + p.y) * 1.12 + medN * 0.38);
        vec3 manicuredTurf = mix(cityTurfA, cityTurfB, mowStripe * 0.38 + smoothstep(0.25, 0.75, macroN) * 0.62);
        manicuredTurf = mix(manicuredTurf, sunTipTurf, (windGustVal * 0.45 + smoothstep(0.45, 0.85, medN) * 0.55) * 0.34);
        float rootAO = smoothstep(0.12, 0.42, microBlades);
        manicuredTurf *= 0.82 + 0.32 * rootAO;

        float nearAve = max(
          1.0 - smoothstep(24.0, 42.0, abs(p.x)),
          max(
            1.0 - smoothstep(14.0, 28.0, abs(p.y)),
            1.0 - smoothstep(14.0, 28.0, min(abs(p.y + 120.0), abs(p.y - 80.0)))
          )
        );
        float plazaMask = clamp(nearAve + smoothstep(0.45, 0.68, macroN) * 0.65, 0.0, 1.0);
        float turfMask = 1.0 - plazaMask;
        albedo = mix(manicuredTurf + grassGrain, plazaStone, plazaMask);
        specStrength = mix(0.12, 0.17, plazaMask);
        specPower = mix(16.0, 34.0, plazaMask);
        grassSheenMask = turfMask;
        n = normalize(n + vec3((bladeN2 - 0.5) * 0.18 + windWave * 0.06, 0.0, (bladeN1 - 0.5) * 0.18 + windRipple * 0.05) * turfMask);
      } else {
        // Glossy Wave-Washed Wet Shoreline Sand (h < 0.92)
        float washPulse = 0.08 * sin(uTime * 0.85 + macroN * 4.0);
        vec3 wetSand = vec3(0.59, 0.46, 0.30) + (bladeN2 - 0.5) * 0.028;

        // Warm Wind-Rippled Golden Riviera Beach Sand with Quartz Glints
        float ripple = sin(p.x * 2.2 + p.y * 1.45 + noise(p * 0.35) * 3.4) * 0.5 + 0.5;
        float sandSparkle = smoothstep(0.21, 0.44, scans.r) * 0.06;
        wetSand += sandGrain;
        vec3 drySand = vec3(0.91, 0.79, 0.58) + (ripple - 0.5) * 0.028 + (bladeN1 - 0.5) * 0.024 + sandSparkle + sandGrain;

        // Lush Multi-Tone Coastal Meadow & Resort Parkland (emerald fescue, sage, sunlit clover)
        vec3 meadowFescue = vec3(0.135, 0.213, 0.085);
        vec3 oliveSage = vec3(0.238, 0.326, 0.145);
        vec3 goldenTips = vec3(0.412, 0.436, 0.196);
        vec3 darkLoam = vec3(0.08, 0.11, 0.05);

        vec3 grassCol = mix(meadowFescue, oliveSage, smoothstep(0.20, 0.80, macroN));
        float sunCuredMask = smoothstep(0.46, 0.84, medN * 0.66 + windGustVal * 0.34);
        grassCol = mix(grassCol, goldenTips, sunCuredMask * 0.44);
        float creviceMask = 1.0 - smoothstep(0.14, 0.42, microBlades);
        grassCol = mix(grassCol, darkLoam, creviceMask * 0.40);
        grassCol *= 0.86 + 0.26 * microBlades;
        grassCol += grassGrain;

        // Sedimentary Coastal Limestone Headland Rock (steep bluffs)
        float strata = sin(vWorldPos.y * 4.5 + noise(p * 0.28) * 2.2) * 0.5 + 0.5;
        vec3 cliffRock = vec3(0.50, 0.46, 0.41) + (strata - 0.5) * 0.10 + (bladeN1 - 0.5) * 0.05;
        cliffRock = mix(cliffRock, vec3(0.33, 0.31, 0.27), smoothstep(0.62, 0.88, noise(p * 1.4)) * 0.45);

        float noisyH = h + (medN - 0.5) * 0.28;
        float rippleSlope = (ripple - 0.5) * 0.026 * (1.0 - smoothstep(1.2, 2.2, noisyH));
        n = normalize(n + vec3(rippleSlope + (bladeN2 - 0.5) * 0.016, 0.0, rippleSlope * 0.68));
        if (noisyH < 0.88 + washPulse) {
          float wetToDry = smoothstep(0.26, 0.88 + washPulse, noisyH);
          albedo = mix(wetSand, drySand, wetToDry);
          specStrength = mix(0.30, 0.08, wetToDry);
          specPower = mix(78.0, 32.0, wetToDry);
        } else if (noisyH < 2.18) {
          float sandToGrass = smoothstep(1.58, 2.16, noisyH);
          albedo = mix(drySand, grassCol, sandToGrass);
          specStrength = mix(0.06, 0.10, sandToGrass);
          specPower = 18.0;
          grassSheenMask = sandToGrass;
          n = normalize(n + vec3((bladeN2 - 0.5) * 0.20 + windWave * 0.07, 0.0, (bladeN1 - 0.5) * 0.20 + windRipple * 0.06) * sandToGrass);
        } else {
          albedo = grassCol;
          specStrength = 0.10;
          specPower = 16.0;
          grassSheenMask = 1.0;
          n = normalize(n + vec3((bladeN2 - 0.5) * 0.25 + windWave * 0.085, 0.0, (bladeN1 - 0.5) * 0.25 + windRipple * 0.075));
        }

        float cliffMask = clamp(
          smoothstep(0.11, 0.22, slope) * smoothstep(1.5, 2.4, h) + smoothstep(7.5, 9.2, h + (macroN - 0.5) * 0.8),
          0.0,
          1.0
        );
        if (cliffMask > 0.001) {
          albedo = mix(albedo, cliffRock, cliffMask);
          specStrength = mix(specStrength, 0.10, cliffMask);
          grassSheenMask *= 1.0 - cliffMask;
        }
      }
    }

    // Convert procedural sRGB albedo into linear color space for accurate theme lighting & ACES tone mapping
    albedo = pow(max(albedo, vec3(0.0)), vec3(2.2));

    float shadow = mix(satelliteSand ? 0.64 : 0.46, 1.0, getShadowMask());
    // Smooth wrap-softened directional sunlight + sky hemisphere so slopes never look blocky/faceted
    float ndl = max(dot(n, sunDir), 0.0);
    float wrapDiff = max(0.0, (dot(n, sunDir) + 0.38) / 1.38);
    vec3 groundBounce = uAmbientCol * vec3(0.52, 0.48, 0.44) + vec3(0.012, 0.016, 0.020);
    vec3 skyAmb = mix(groundBounce, uAmbientCol, 0.5 + 0.5 * n.y);
    vec3 sunLight = uSunLightCol * (ndl * 0.62 + wrapDiff * 0.38) * shadow;

    // Subtle cool counter-sun azure rim fill on shaded slopes for AAA depth separation
    vec3 rimDir = normalize(vec3(-sunDir.x, 0.35, -sunDir.z));
    float rimFill = max(dot(n, rimDir), 0.0) * (1.0 - ndl * 0.65);
    vec3 rimCol = mix(vec3(0.10, 0.22, 0.36), vec3(0.24, 0.14, 0.28), uSunsetWarmth) * rimFill * 0.22;

    float ndh = max(dot(n, halfVec), 0.0);
    float spec = pow(ndh, specPower) * specStrength * shadow;
    vec3 specCol = uSunLightCol * spec * 0.78;

    // Kajiya-Kay Anisotropic Grazing Velvet Sheen & Chlorophyll Subsurface Backscatter on Grass
    vec3 grassSSS = vec3(0.0);
    if (grassSheenMask > 0.01) {
      float grazing = pow(1.0 - max(dot(n, viewDir), 0.0), 2.5);
      float sunForward = pow(max(0.0, dot(-viewDir, vec3(sunDir.x, -0.25, sunDir.z))), 2.2);
      vec3 chlorophyll = vec3(0.32, 0.385, 0.125) * (0.45 + 0.55 * windGustVal);
      grassSSS = chlorophyll * uSunLightCol * (grazing * 0.34 + sunForward * 0.46) * shadow * grassSheenMask;
    }

    vec3 finalCol = albedo * (skyAmb + sunLight + rimCol) + specCol + grassSSS;

    vec3 flatView = normalize(vec3(-viewDir.x, 0.0, -viewDir.z) + vec3(1e-5, 0.0, 0.0));
    vec3 flatSun = normalize(vec3(sunDir.x, 0.0, sunDir.z) + vec3(1e-5, 0.0, 0.0));
    float sunAzimuth = max(dot(flatView, flatSun), 0.0);
    vec3 warmScatter = mix(uSunColor, vec3(1.0, 0.44, 0.16), uSunsetWarmth)
                     * (0.035 + 0.16 * pow(sunAzimuth, 2.0) + 0.28 * uSunsetWarmth * pow(sunAzimuth, 1.45))
                     * (1.0 - smoothstep(0.28, 0.92, uMoonVis));
    vec3 horizon = uHorizonCol + warmScatter;

    float camDist = length(vWorldPos - uCameraPos);
    float distHaze = smoothstep(460.0, 1620.0, camDist);
    finalCol = mix(finalCol, horizon, distHaze * 0.86);
    gl_FragColor = vec4(finalCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
