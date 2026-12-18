import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { simState } from '../game/store';

// One camera-facing sheet. Project the vehicle's local wake into view space
// so the column trails behind the engine even during camera orbits.
const vertexShader = `
varying vec2 v;
uniform float drift;
void main() {
  v = uv;
  vec4 p = modelViewMatrix * vec4(0.,0.,0.,1.);
  p.xyz -= modelViewMatrix[2].xyz * drift * uv.y * uv.y;
  p.xy += vec2(position.x,uv.y) * length(modelViewMatrix[0].xyz);
  gl_Position = projectionMatrix * p;
}`;

const fragmentShader = `
varying vec2 v;
uniform float clockTime, wear, burn, marine;
float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
  q += dot(q, q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
}
void main(){
  float y=v.y;
  float x=v.x-.5;
  vec2 p=vec2(x*5.,y*7.-clockTime*2.1);
  float eddy=noise(p*.61)-.5;
  x+=eddy*(.06+.31*y);
  float n=noise(p+eddy)*.57+noise(p*2.4+eddy)*.29+noise(p*5.3)*.14;
  float radius=.075+y*.32;
  float cloud=1.-smoothstep(.05,1.,abs(x)/radius + (.5-n)*1.3);
  float alpha=cloud*smoothstep(0.,.075,y)*(1.-smoothstep(.22,1.,y))
             *smoothstep(0.,.14,wear)*(.36+wear*.57)*(.48+n);
  vec3 smoke=mix(vec3(.39,.43,.46),vec3(.019,.022,.028),smoothstep(.02,.64,wear));
  smoke=mix(smoke,vec3(.46,.55,.61),marine*.68)*(.45+n);
  float tip=noise(vec2(x*24.,y*8.-clockTime*6.));
  float heat=1.-abs(x)*7.5-y*3.5+(tip-.5)*.86+(n-.5)*.45;
  float flame=smoothstep(.02,.37,heat)*burn*smoothstep(0.,.035,y);
  vec3 fire=mix(vec3(1.65,.055,.003),vec3(3.,1.82,.32),smoothstep(.15,.88,heat));
  gl_FragColor=vec4(mix(smoke,fire,flame),max(alpha,flame));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Exhaust height, distance aft and plume scale at the engine compartment.
const exhaust = [
  [1.22,3.78,2.8], [4.85,4.6,4], [.78,4.8,1.9],
  [.86,4.4,1.9], [1.02,3.95,2.15], [.62,2.22,1.95],
  [.32,1.19,.72], [.58,3.08,1.35], [.76,4.2,1.62],
] as const;

export function EnginePlume({ boat=false }: { boat?: boolean }) {
  const ref=useRef<T.Mesh<T.PlaneGeometry,T.ShaderMaterial>>(null);
  const uniforms=useMemo(()=>({
    clockTime:{value:0}, drift:{value:0}, wear:{value:0},
    burn:{value:0}, marine:{value:Number(boat)},
  }),[boat]);
  useFrame(({clock})=>{
    const mesh=ref.current;
    if (!mesh) return;
    const hp=(boat?simState.boatDamage:simState.carDamage).hp;
    mesh.visible=!simState.startMenuOpen && hp<65;
    if(!mesh.visible) return;
    const wear=1-hp/65;
    const live = mesh.material.uniforms;
    live.clockTime.value=clock.elapsedTime;
    live.wear.value=wear;
    live.burn.value=boat?0:T.MathUtils.smoothstep(32-hp,0,12);
    live.drift.value=T.MathUtils.clamp((boat?simState.boatSpeed:simState.carSpeed)*.1,-1,2.5);
    let size=1.85;
    if(boat) {
      const [height,aft,scale]=exhaust[simState.activeBoatIdx] ?? exhaust[0];
      mesh.position.set(0,height,-aft);
      size=scale;
    }
    mesh.scale.setScalar(size*(.62+wear*.55));
  });
  return <mesh ref={ref} position={[0,.77,1.38]} visible={false}>
    <planeGeometry args={[1.25,1,1,6]}/>
    <shaderMaterial transparent depthWrite={false} {...{uniforms,vertexShader,fragmentShader}}/>
  </mesh>;
}
