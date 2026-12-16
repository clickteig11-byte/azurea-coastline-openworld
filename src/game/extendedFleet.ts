import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fleet, type Electric } from './electricFleet';

export const roadEVs = (['Model 3','Model S','Model Y','Model X','Cybertruck'] as Electric[]).map((model,i)=>({
  idx:5+i,model,label:'Tesla '+model,codeName:'TESLA '+model.toUpperCase(),paint:fleet[model].color,
  spec:['Electric · Sport sedan','Electric · Grand touring','Electric · Crossover','Electric · SUV','Electric · Pickup'][i],
}));
export const launches = [
  {idx:7,label:'Coral Rescue RIB',codeName:'CORAL RESCUE RIB',id:'coral',turn:2.56,thrust:.86},
  {idx:8,label:'Solstice Catamaran',codeName:'SOLSTICE POWER CATAMARAN',id:'solstice',turn:1.36,thrust:.56},
];

// Build once per vessel. Merge fixed hardware into a single vertex-coloured draw.
export function launchModel(cat:boolean) {
  const group=new THREE.Group(), parts:THREE.BufferGeometry[]=[];
  const white=0xf5f0df, dark=0x122436, trim=cat?0x12b9b7:0xff561b, steel=0xb6c5ca;
  function part(g:THREE.BufferGeometry,color:number,x:number,y:number,z:number){
    const geo=g.index?g.toNonIndexed():g;
    const rgb=new THREE.Color(color), n=geo.attributes.position.count;
    const data=new Float32Array(n*3);
    for(let i=0;i<n;i++)rgb.toArray(data,i*3);
    geo.deleteAttribute('uv');
    geo.setAttribute('color',new THREE.BufferAttribute(data,3));
    parts.push(geo.translate(x,y,z));
  }
  function box(x:number,y:number,z:number,w:number,h:number,l:number,c:number,r=.025){
    part(new RoundedBoxGeometry(w,h,l,1,r),c,x,y,z);
  }
  const beam=cat?1.54:1.04, length=cat?4.5:3.1;
  for(const side of [-1,1]){
    const x=side*beam;
    if(cat){
      // Narrow waterline with twin flared, upswept bows.
      const hull=new THREE.CylinderGeometry(1,1,1,16,20).rotateX(Math.PI/2);
      const pos=hull.attributes.position;
      for(let i=0;i<pos.count;i++){
        const t=pos.getZ(i)+.5, bow=Math.max(0,(t-.65)/.35);
        pos.setXYZ(i,pos.getX(i)*.45*(1-.93*bow*bow),pos.getY(i)*.57+.26*bow*bow,(t-.5)*9);
      }
      hull.computeVertexNormals();part(hull,white,x,0,0);
      box(x,.26,-.91,.94,.09,6.8,trim);
    }else{
      const tube=new THREE.CatmullRomCurve3([new THREE.Vector3(x,0,-3.2),new THREE.Vector3(x,0,1.4),new THREE.Vector3(x*.76,.14,2.38),new THREE.Vector3(0,.29,2.89)]);
      part(new THREE.TubeGeometry(tube,30,.31,16),trim,0,0,0);
      part(new THREE.TubeGeometry(tube,30,.045,6),dark,side*.285,.055,0);
      for(const z of [-2.95,-1.8,.3,1.4]) part(new THREE.CylinderGeometry(.322,.322,.12,16).rotateX(Math.PI/2),dark,x,0,z);
      part(new THREE.SphereGeometry(.305,16,8),dark,x,0,-3.2);
    }
    box(x,cat?.58:.26,-.22,.056,.05,length*1.49,steel);
    for(const z of [-1.65,1.5])box(side*(cat?1.17:.72),1.38,z,.066,2.06,.066,steel);
    box(x*.67,.32,-length,.46,.92,.55,dark,.13);
    box(x*.67,.55,-length,.48,.08,.56,trim);
    box(x*.67,-.35,-length,.15,.6,.21,steel);
    box(side*.69,2.48,.9,.14,.095,.16,side<0?0xf33442:0x34df9b);
  }
  box(0,cat?.34:-.08,-.28,beam*2+.02,cat?.4:.35,length*1.66,cat?white:dark,.12);
  const deck=cat?.56:.11;
  for(let i=-6;i<=6;i++)box(i*beam*.142,deck,-.28,beam*.135,.04,length*1.58,cat?0xb17a4f:0x52616a,.008);
  for(const z of [-1.8,-.45]){
    box(0,deck+.31,z,beam*1.49,.38,.58,white,.12);
    box(0,deck+.64,z-.25,beam*1.49,.55,.19,white,.09);
    box(0,deck+.66,z-.14,beam*1.35,.09,.03,trim);
  }
  box(0,deck+.47,.74,1.16,.94,.7,white,.1);
  box(0,deck+.97,.74,1.21,.1,.71,dark);
  box(0,deck+1.28,1,1.43,.56,.075,0x254a58);
  part(new THREE.TorusGeometry(.18,.022,6,20).rotateX(-.6),dark,0,deck+.91,.28);
  box(0,2.38,-.08,beam*1.84,.11,3.75,cat?white:dark);
  box(0,2.46,-.08,beam*1.62,.05,3.43,cat?dark:trim);
  box(0,2.82,-1,.034,.82,.034,steel);
  part(new THREE.CylinderGeometry(.19,.19,.15,16),white,0,3.21,-1);
  const mesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.39,metalness:.2}));
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return group;
}
