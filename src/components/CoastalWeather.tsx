import { liveUniforms } from '../game/liveUniforms';
import { aimSkiLamp } from '../game/marineLighting';
import { nightGlow, driving, headlights } from '../game/actorLighting';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { advanceWeather, weather } from '../game/coastalWeather';
import { nightLevel, TrafficLights } from '../game/nightLighting';
import { resolveActiveThemeId } from '../game/lobbyThemes';
import { JET_SKI } from '../game/marina';
import { simState } from '../game/store';

const traffic = new TrafficLights();

const streetLighting = {
  uFleet:{value:traffic.poses}, uSize:{value:traffic.dimensions}, uCount:{value:0},
  uAfterDark:nightGlow, uDriving:driving, uCar:headlights
};
const pavementWater = { value: 0 };

// Vary the thickness of surface water in world space, including across UV seams.
export const wetPavement: THREE.MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  Object.assign(shader.uniforms,streetLighting);
  shader.uniforms.uWetPavement = pavementWater;
  shader.vertexShader = 'varying vec2 vPavement;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vPavement = (modelMatrix * vec4(transformed, 1.)).xz;
  `);
  shader.fragmentShader = 'uniform vec4 uCar, uFleet[4], uSize[4]; uniform int uCount; uniform float uDriving, uAfterDark, uWetPavement; varying vec2 vPavement;\n' +
    shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
    #include <roughnessmap_fragment>
    if (uWetPavement > .002) {
      float puddle = sin(vPavement.x * 1.8 + sin(vPavement.y * 2.)) *
                     cos(vPavement.y * .86 - sin(vPavement.x * 1.2));
      float wet = clamp(uWetPavement * (.84 + .31 * puddle), 0., 1.);
      roughnessFactor = mix(roughnessFactor, .105, wet);
      diffuseColor.rgb *= 1. - .39 * wet;
    }
  `).replace('#include <emissivemap_fragment>', `
    #include <emissivemap_fragment>
    if (uAfterDark>.005) {
      vec2 p=vPavement;
      float sx=abs(p.x);
      float laneZ=round((p.y+180.)/28.)*28.-180.;
      vec3 light=vec3(0.);
      if (laneZ>=-180. && laneZ<=168. && abs(laneZ+120.)>=16. && abs(laneZ)>=17. && abs(laneZ-80.)>=16.) {
        vec2 local=vec2(sx-15.8,p.y-laneZ)/vec2(6.3,7.5);
        float pool=exp(-dot(local,local));
        light+=vec3(1.,.72,.45)*pool*.6;
      }
      // The two opposing marquee colours are reflected toward the camera.
      for(int i=0;i<2;i++){
        vec2 source=i==0?vec2(-24.,-54.):vec2(24.,-77.);
        vec3 color=i==0?vec3(1.,.08,.36):vec3(.035,.7,1.);
        vec2 delta=(source-p)/vec2(7.,13.);
        light+=color*.73*exp(-dot(delta,delta));
        vec2 ray=source-cameraPosition.xz;
        float along=clamp(dot(p-cameraPosition.xz,ray)/max(dot(ray,ray),1.),0.,1.);
        float off=distance(cameraPosition.xz+along*ray,p);
        float streak=exp(-off*off*.17)*smoothstep(.25,.83,along);
        light+=color*streak*(.22+1.6*uWetPavement);
      }
      if(sx<23. && abs(p.y)<210.) {
        for(int i=0;i<4;i++){
          if(i>=uCount) break;
          vec4 car=uFleet[i], spec=uSize[i];
          vec2 rel=p-car.xy;
          float along=dot(rel,car.zw);
          float side=abs(dot(rel,vec2(car.w,-car.z)));
          if(side>6. || along>18. || along< -8.) continue;
          float d=along-spec.x;
          float spread=(side-spec.y)/(.48+.16*max(d,0.));
          float cone=smoothstep(.1,1.8,d)*(1.-smoothstep(4.,14.,d));
          float rear=along+spec.x;
          vec2 tail=vec2((side-spec.y)/.8,(rear+.75)/1.6);
          vec3 white=vec3(.73,.86,1.)*cone*exp(-spread*spread)*1.85;
          vec3 red=vec3(1.,.017,.008)*exp(-dot(tail,tail))*(.65+1.65*spec.w);
          light+=(white+red)*spec.z*(1.+.65*uWetPavement);
        }
      }
      if(uDriving>.5){
        vec2 rel=p-uCar.xy;
        float forward=dot(rel,uCar.zw);
        float across=abs(dot(rel,vec2(uCar.w,-uCar.z)));
        float cone=smoothstep(1.65,3.6,forward)*(1.-smoothstep(7.,21.,forward));
        float beam=(across-.72)/max(.6,.62+.17*forward);
        light+=vec3(.64,.81,1.)*1.48*cone*exp(-beam*beam);
        vec2 rear=vec2(across-.68,forward+2.65)/vec2(1.16,1.9);
        light+=vec3(1.,.01,.006)*exp(-dot(rear,rear))*.8;
      }
      totalEmissiveRadiance+=uAfterDark*light*(.035+diffuseColor.rgb*.92);
    }
  `);
};

// A periodic cloud of rain advected in world space. Both ends of a drop wrap
// together, so movement and camera cuts never draw lines across the screen.
// World-anchored volume. Wrap only beyond the soft boundary so a camera
// turn reveals the same eddies without CPU sorting or particle uploads.
function CoastalAir(){
  const cloud=useRef<THREE.Points>(null);
  const field=useMemo(()=>{
    const positions=new Float32Array(1800*3);
    let seed=7931;
    for(let i=0;i<positions.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      positions[i]=24*seed/4294967296;
    }
    return {positions,uniforms:{time:{value:0},night:nightGlow,fade:{value:0},scale:{value:1}}};
  },[]);
  useFrame(({clock,gl})=>{
    const points=cloud.current!;
    const quality=simState.controlSettings.graphics;
    points.visible=quality!=='Performance' && weather.rain<.95 && !simState.startMenuOpen;
    if(!points.visible)return;
    points.geometry.setDrawRange(0,quality==='Balanced'?1000:1800);
    field.uniforms.time.value=clock.elapsedTime;
    field.uniforms.scale.value=gl.domElement.height/720;
    field.uniforms.fade.value=(1-weather.rain)**2;
  });
  return <points ref={cloud} frustumCulled={false} renderOrder={8}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[field.positions,3]}/></bufferGeometry>
    <shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} onUpdate={liveUniforms(field.uniforms)}
      vertexShader={`
        uniform float time,night,fade,scale;
        varying vec4 dust;
        void main(){
          float seed=position.x*2.3+position.z;
          float t=time*(.38+.025*position.y)+seed;
          vec3 drift=vec3(.49,-.047,.19)*time+vec3(sin(t),.42*sin(1.7*t),cos(.82*t))*.43;
          vec3 rel=mod(position+drift-cameraPosition+12.,24.)-12.;
          vec3 world=cameraPosition+rel;
          float d=length(rel);
          float weight=smoothstep(.55,1.9,d)*(1.-smoothstep(6.,11.9,d));
          weight*=smoothstep(.12,1.,world.y)*(1.-smoothstep(13.,30.,world.y));
          float fleck=fract(seed*8.74);
          float glint=.24+.76*pow(.5+.5*sin(t*2.2),4.);
          vec3 tint=mix(vec3(1.,.84,.55),vec3(.46,.8,1.),min(night,1.)*fleck);
          dust=vec4(tint,weight*fade*glint*(.24+.52*fleck));
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
          gl_PointSize=clamp(scale*(7.+14.*fleck)/max(1.,d),1.5,9.);
        }`}
      fragmentShader={`
        varying vec4 dust;
        void main(){
          vec2 q=gl_PointCoord*2.-1.;
          float a=max(0.,1.-dot(q,q));
          gl_FragColor=vec4(dust.rgb,dust.a*a*a);
          #include <colorspace_fragment>
        }`}/>
  </points>;
}

export function CoastalWeather() {
  const drops = useRef<THREE.LineSegments>(null);
  const rain = useMemo(() => {
    const positions = new Float32Array(2400 * 6);
    for (let i = 0; i < positions.length; i += 6) {
      for (let j = 0; j < 3; j++) positions[i+j] = positions[i+j+3] = Math.random() * 36;
    }
    return {
      positions,
      uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uTide: { value: 0 } },
    };
  }, []);
  useFrame(({ clock,camera }, delta) => {
    simState.lobbyTheme = advanceWeather(delta, simState.startMenuOpen, simState.lobbyTheme, simState.worldTimeTheme);
    pavementWater.value = weather.wetness;
    const theme=resolveActiveThemeId(simState.startMenuOpen,simState.lobbyTheme,simState.worldTimeTheme);
    const u=streetLighting;
    u.uAfterDark.value=THREE.MathUtils.damp(u.uAfterDark.value,nightLevel(theme,weather.nextTime,weather.blend),6,delta);
    aimSkiLamp(simState.boatPos.x,simState.boatPos.z,simState.boatYaw,nightGlow.value,simState.boatDamage.hp,
      !simState.startMenuOpen && simState.mode==='BOAT' && simState.activeBoatIdx===JET_SKI &&
      !simState.boatDamage.wrecked,simState.boatOnRamp?0:simState.boatPos.y-simState.tideOffset);
    u.uCount.value=0;
    if(nightGlow.value>.005 && simState.controlSettings.graphics!=='Performance'){
      traffic.update(simState.trafficPositions,camera.position.x,camera.position.z);
      u.uCount.value=traffic.count;
    }
    u.uDriving.value=simState.mode==='CAR' && !simState.vehicleWrecked && simState.carPos.y<6 ? 1:0;
    u.uCar.value.set(simState.carPos.x,simState.carPos.z,Math.sin(simState.carYaw),Math.cos(simState.carYaw));
    if (!drops.current) return;
    drops.current.visible = weather.rain > 0.03;
    if (!drops.current.visible) return;
    const count = simState.controlSettings.graphics === 'Performance' ? 920 : 2400;
    drops.current.geometry.setDrawRange(0, 2 * Math.floor(count * weather.rain));
    rain.uniforms.uTime.value = clock.elapsedTime;
    rain.uniforms.uStrength.value = weather.rain;
    rain.uniforms.uTide.value = simState.tideOffset;
  }, -10);
  return <><CoastalAir/><lineSegments ref={drops} frustumCulled={false} renderOrder={10}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[rain.positions, 3]} />
    </bufferGeometry>
    <shaderMaterial transparent depthWrite={false} onUpdate={liveUniforms(rain.uniforms)}
      vertexShader={`
        uniform float uTime, uStrength, uTide;
        varying float vAlpha;
        void main() {
          float end = float(gl_VertexID % 2);
          vec3 wind = vec3(3.8, -19.8, -2.25);
          vec3 p = mod(position + wind * uTime - cameraPosition + 18., 36.) - 18.;
          vec3 world = p + cameraPosition + wind * end * (.011 + .014 * uStrength);
          vAlpha = smoothstep(.45, 2.4, length(p)) * (1. - smoothstep(8., 18., length(p)))
                 * mix(.035, .36, end) * smoothstep(uTide, uTide + .6, world.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
        }`}
      fragmentShader={`
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(.65, .83, 1., vAlpha);
          #include <colorspace_fragment>
        }`} />
  </lineSegments></>;
}
