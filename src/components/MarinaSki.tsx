import { spraySeeds } from './WakeTrail';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { simState } from '../game/store';
import { lightManta } from '../game/marineLighting';
import { JET_SKI } from '../game/marina';

type Point = [number, number, number];
// Color-batch the fixed fittings of each craft and pontoon into one draw call.
export class MarinaBatch {
  pieces: THREE.BufferGeometry[] = [];
  add(shape: THREE.BufferGeometry, color: string, at: Point, angle: Point = [0,0,0]) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute('uv');
    g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...angle)));
    g.translate(...at);
    const colors = new Float32Array(g.attributes.position.count * 3);
    const c = new THREE.Color(color);
    for (let i=0; i<colors.length; i+=3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(g);
  }
  box(c: string, p: Point, dimensions: Point, rotation?: Point) {
    this.add(new THREE.BoxGeometry(...dimensions), c, p, rotation);
  }
  rod(c: string, p: Point, radius: number, height: number, angle?: Point, top = radius) {
    this.add(new THREE.CylinderGeometry(top, radius, height, 12), c, p, angle);
  }
  pipe(c: string, points: Point[], r: number) {
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))), points.length * 3, r, 6), c, [0,0,0]);
  }
  finish() {
    const geometry = mergeGeometries(this.pieces);
    this.pieces = [];
    return geometry;
  }
}

// Hull stations in keel coordinates [forward, half beam, keel height, gunwale height].
export function manta(paint: string, playable=false) {
  const boat = new MarinaBatch();
  const dark = '#122238', rubber = '#1e252a', silver = '#ccdce1';
  function skin(color:string, stations:[number,number,number,number][]) {
    const section = [[0,0],[.72,.27],[1,.72],[.94,.95],[.48,1],[0,1],[-.48,1],[-.94,.95],[-1,.72],[-.72,.27]];
    const pos:number[] = [], index:number[] = [];
    const n = section.length;
    stations.forEach(([z,w,b,t], i) => {
      section.forEach(([u,v],j) => {
        pos.push(u*w, b+v*(t-b),z);
        const a = n*i + j, d = n*i + (j+1)%n;
        if (i>0) index.push(a-n,d-n,a, a,d-n,d);
      });
    });
    const last = stations.length*n-n;
    for(let j=2;j<n;j++) index.push(0,j,j-1,last,last+j-1,last+j);
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setIndex(index);
    g.computeVertexNormals();
    boat.add(g,color,[0,0,0]);
  }
  skin(dark,[[-1.61,.45,-.23,.18],[-1.37,.56,-.36,.21],[.2,.61,-.43,.23],[.94,.56,-.28,.28],[1.5,.32,.06,.39],[1.72,.035,.32,.43]]);
  skin(paint,[[-1.56,.46,.13,.23],[-1.26,.56,.07,.27],[.15,.59,.03,.29],[.7,.59,.08,.49],[1.1,.50,.14,.60],[1.56,.28,.32,.54],[1.76,.02,.39,.48]]);
  skin(paint,[[-1.22,.19,.13,.42],[-.98,.32,.12,.63],[-.48,.27,.11,.52],[.18,.25,.13,.49],[.60,.45,.17,.64],[.96,.45,.26,.69],[1.41,.16,.33,.48]]);
  skin(rubber,[[-1.22,.17,.4,.54],[-1,.27,.53,.72],[-.58,.28,.43,.65],[-.36,.23,.39,.58],[.17,.20,.4,.6],[.34,.17,.39,.68]]);
  skin(dark,[[.23,.19,.40,.53],[.50,.34,.49,.92],[.81,.33,.47,.85],[1.15,.22,.48,.62]]);
  skin('#304863',[[.62,.31,.68,1.01],[.79,.30,.63,.94],[.99,.21,.6,.76]]);
  for(const s of [-1,1]) {
    boat.pipe(rubber,[[.42*s,.15,-1.6],[.565*s,.13,-1.32],[.6*s,.13,.28],[.54*s,.22,1],[.31*s,.36,1.5],[0,.41,1.76]],.04);
    // Edge beading, stepped grip sleeves, brake levers and seat seams.
    boat.pipe('#eef7f4',[[s*.48,.196,-1.45],[s*.558,.217,-1.24],[s*.597,.23,.13],[s*.598,.303,.66],[s*.52,.49,1.03]],.014);
    boat.pipe('#183856',[[s*.576,.18,-1.2],[s*.612,.205,.16],[s*.59,.283,.696]],.025);
    boat.pipe(silver,[[s*.243,.996,.38],[s*.28,.946,.448],[s*.384,.94,.445]],.009);
    for(let n=0;n<7;n++) boat.rod('#393e42',[s*(.28+n*.019),.997,.38],.037,.006,[0,0,Math.PI/2]);
    boat.pipe('#927353',[[s*.228,.611,-.96],[s*.267,.56,-.62],[s*.224,.535,-.35],[s*.186,.55,.14]],.008);
    boat.box(rubber,[s*.423,.27,-.38],[.224,.04,1.46]);
    for(let i=0;i<12;i++) boat.box('#38434b',[s*.42,.294,-1.05+i*.115],[.19,.012,.014]);
    boat.pipe(silver,[[s*.22,.56,-.85],[s*.34,.62,-1.08],[s*.28,.42,-1.28]],.025);
    boat.pipe(dark,[[.44*s,.43,1.19],[.49*s,.42,1.03],[.56*s,.35,.79],[.5*s,.32,.57]],.047);
    boat.rod(rubber,[.335*s,.997,.38],.035,.17,[0,0,Math.PI/2]);
    boat.rod(paint,[.43*s,.997,.38],.036,.025,[0,0,Math.PI/2]);
  }
  boat.pipe(silver,[[-.35,1,.38],[-.19,.98,.4],[0,.865,.5],[.19,.98,.4],[.35,1,.38]],.022);
  for(let n=0;n<6;n++) boat.box('#efffff',[(n-2.5)*.026,1.011,.416],[.014,.008,.025+n*.006],[.44,0,0]);
  boat.box(dark,[0,.944,.46],[.26,.13,.18],[.44,0,0]);
  boat.box('#50d9d7',[0,.997,.422],[.20,.017,.106],[.44,0,0]);
  boat.rod('#334756',[0,-.056,-1.62],.13,.25,[Math.PI/2,0,0]);
  boat.rod('#0a151c',[0,-.056,-1.75],.095,.03,[Math.PI/2,0,0]);
  // Ribbed swim platform, rear handhold and intake trim follow the hull sections.
  boat.box(rubber,[0,.239,-1.388],[.82,.046,.30]);
  for(let i=-5;i<=5;i++)boat.box('#455159',[i*.068,.266,-1.39],[.041,.009,.218]);
  boat.pipe(silver,[[-.24,.53,-1.02],[-.27,.55,-1.21],[0,.54,-1.29],[.27,.55,-1.21],[.24,.53,-1.02]],.022);
  for(const side of [-1,1]){
    boat.pipe(dark,[[side*.59,.25,.32],[side*.57,.37,.74],[side*.49,.46,1.06],[side*.325,.47,1.44]],.031);
    boat.pipe('#f8fbfc',[[side*.588,.29,.4],[side*.566,.401,.74],[side*.49,.495,1.06]],.009);
    for(let i=0;i<4;i++)
      boat.box(rubber,[side*(.43-.025*i),.526+.012*i,.78+.064*i],[.065,.024,.034],[.05,0,side*-.45]);
  }
  // Keep the lenses in the same draw as the painted hull. Only the
  // playable craft receives an emission mask, never the replay ghost.
  const firstLens=boat.pieces.length;
  for(const s of [-1,1]){
    boat.pipe('#d5f7ff',[[.39*s,.48,1.28],[.465*s,.47,1.13],[.519*s,.43,.95]],.019);
    boat.box('#ff3926',[.35*s,.19,-1.596],[.19,.052,.025]);
  }
  const enamel=new THREE.Color(paint);
  boat.pieces.forEach((g,i)=>{
    const mask=new Uint8Array(g.attributes.position.count);
    if(i>=firstLens)mask.fill(1);
    if(playable)g.setAttribute('lens',new THREE.BufferAttribute(mask,1));
    const color=g.attributes.color;
    const painted=Math.abs(color.getX(0)-enamel.r)+Math.abs(color.getY(0)-enamel.g)+Math.abs(color.getZ(0)-enamel.b)<.0001;
    const trim=color.getX(0)>.48 && color.getY(0)>.48;
    const rubberPart=color.getX(0)<.06 && color.getZ(0)<.065;
    const finish=new Uint8Array(color.count*2);
    for(let j=0;j<finish.length;j+=2){
      finish[j]=painted?107:trim?70:rubberPart?210:65;
      finish[j+1]=painted?15:trim?188:rubberPart?4:56;
    }
    g.setAttribute('finish',new THREE.BufferAttribute(finish,2,true));
  });
  return boat.finish();
}

export const MarinaSki = memo(function MarinaSki({paint='#ffb00d',playable=false}:{paint?:string;playable?:boolean}) {
  const hull=useMemo(()=>manta(paint,playable),[paint,playable]);
  const material=useRef<THREE.MeshStandardMaterial>(null);
  useFrame(()=>{
    if (!playable || !material.current) return;
    const wear=1-simState.boatDamage.hp/100;
    material.current.color.setRGB(1-.51*wear,1-.71*wear,1-.78*wear);
    material.current.roughness=.34+.56*wear;
  });
  return <mesh name="Manta RS" geometry={hull} castShadow receiveShadow>
    <meshStandardMaterial ref={material} {...(playable?{onBeforeCompile:lightManta}:{})} vertexColors metalness={.23} roughness={.34} />
  </mesh>;
});

export function MarinaSpindrift() {
  const spray=useRef<THREE.Points>(null);
  const droplet=useMemo(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;
    const ctx=canvas.getContext('2d')!;
    const fade=ctx.createRadialGradient(16,16,0,16,16,16);
    fade.addColorStop(0,'#fff');
    fade.addColorStop(.38,'rgba(255,255,255,.74)');
    fade.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=fade;
    ctx.fillRect(0,0,32,32);
    return new THREE.CanvasTexture(canvas);
  },[]);
  useEffect(()=>()=>droplet.dispose(),[droplet]);
  // Each droplet has a fixed seed. Evaluate the flight on the GPU so spray
  // needs no per-frame buffer uploads and dissolves before hitting the sea.
  const geometry=useMemo(()=>{
    const g=new THREE.BufferGeometry();
    const seeds=spraySeeds();
    g.setAttribute('position',new THREE.BufferAttribute(seeds,3));
    return g;
  },[]);
  const flight=useMemo(()=>({value:new THREE.Vector4()}),[]);
  useFrame(({clock})=>{
    const cloud=spray.current!;
    const intensity=Math.min(1,Math.abs(simState.boatSpeed)/28);
    cloud.visible=!simState.startMenuOpen && simState.mode==='BOAT' && intensity>.12 && !simState.boatOnRamp && simState.boatAirVelocity===0 && simState.boatPos.y<simState.tideOffset+1;
    if(cloud.visible)flight.value.set(clock.elapsedTime%1024,intensity,
      simState.activeBoatIdx===JET_SKI?.6:1.1,Math.sign(simState.boatSpeed));
  });
  return <points geometry={geometry} ref={spray} frustumCulled={false}>
    <pointsMaterial color="#e2fcff" transparent map={droplet} opacity={.74} size={.092} depthWrite={false}
      onBeforeCompile={shader=>{
        shader.uniforms.uFlight=flight;
        shader.vertexShader='uniform vec4 uFlight; varying float vMist;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          float age=fract(uFlight.x*2.25+position.z);
          float speed=uFlight.y, fan=abs(position.x);
          float mist=float(gl_VertexID % 3 == 0);
          float rise=age*(1.-age)*speed;
          vec3 transformed=vec3(
            sign(position.x)*(uFlight.z+age*speed*(2.25*fan+.32)),
            rise*(.82+2.6*position.y)-.04,
            -uFlight.w*(.18+age*(2.3+speed*(2.+3.1*fan))));
          vMist=smoothstep(.045,.27,age)*(1.-smoothstep(.45,.96,age))*speed*mix(.78,.135,mist);
        `).replace('gl_PointSize = size;', 'gl_PointSize = size * mix(.18 + .39 * fan, 2.2 + 1.3 * fan, mist);');
        shader.fragmentShader='varying float vMist;\n'+shader.fragmentShader.replace('#include <map_particle_fragment>',`
          #include <map_particle_fragment>
          diffuseColor.a*=vMist;
        `);
      }}/>
  </points>;
}

// Elliptical layers keep the webbing flush around the foam even at the sides.
function buoyancyAid(){
  const vest=new MarinaBatch(), navy='#122533', orange='#ff5528', tape='#f2f5de';
  function shell(color:string, rings:number[][]){
    const points:number[]=[],indices:number[]=[];
    const n=24;
    rings.forEach(([y,w,d],i)=>{
      for(let j=0;j<n;j++){
        const a=j*2*Math.PI/n;
        // Extra volume only on the chest side, above the lower belt.
        const forward=Math.cos(a);
        const padding=.064*THREE.MathUtils.smoothstep(y,.15,.31);
        points.push(w*Math.sin(a),y,(d+(forward>0?padding:0))*forward);
        const p=i*n+j,q=i*n+(j+1)%n;
        if(i)indices.push(p-n,q-n,p,p,q-n,q);
      }
    });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    vest.add(g,color,[0,0,0]);
  }
  shell(orange,[[.09,.127,.10],[.104,.175,.143],[.19,.17,.143],[.31,.188,.166],[.361,.174,.159],[.389,.138,.109]]);
  shell(navy,[[.095,.169,.14],[.114,.179,.147]]);
  for(const [y,w,d] of [[.164,.177,.15],[.254,.186,.162]]){
    shell(navy,[[y-.016,w-.002,d-.002],[y+.016,w+.002,d+.003]]);
    const face=d+.064*THREE.MathUtils.smoothstep(y,.15,.31);
    vest.box('#303944',[0,y,face],[.075,.041,.018]);
    vest.box('#95a5a8',[0,y,face+.011],[.036,.02,.006]);
  }
  vest.pipe(navy,[[0,.115,.144],[0,.175,.147],[0,.26,.206],[0,.31,.23],[0,.359,.224]],.011);
  for(const s of [-1,1]){
    vest.pipe(orange,[[s*.102,.314,-.102],[s*.105,.417,-.075],[s*.117,.448,.002],
      [s*.111,.426,.096],[s*.105,.353,.165]],.047);
    vest.box(tape,[s*.104,.389,-.13],[.054,.073,.01],[.35,0,0]);
    vest.box(tape,[s*.11,.394,.186],[.05,.068,.01],[-.34,0,0]);
    vest.box(tape,[s*.186,.307,0],[.009,.05,.075]);
    vest.box(navy,[s*.047,.311,-.161],[.092,.043,.008],[0,-s*.21,0]);
    vest.box(tape,[s*.047,.31,-.166],[.076,.012,.005],[0,-s*.21,0]);
  }
  return vest.finish();
}

export const SkiVest=memo(function SkiVest(){
  const foam=useMemo(buoyancyAid,[]);
  return <mesh geometry={foam} castShadow receiveShadow>
    <meshStandardMaterial vertexColors roughness={.82} side={THREE.DoubleSide}/>
  </mesh>;
});
