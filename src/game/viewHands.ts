import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { weaponGrips, magazineOffset, receiverReach } from './grip';

// One textured-by-vertex-colour mesh per hand. Local Y runs along the grip.
export function makeGlove(side: -1 | 1) {
  const parts: T.BufferGeometry[] = [];
  function pad(x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0) {
    const g=new T.SphereGeometry(1,12,8);
    g.scale(w,h,d).rotateY(angle*side).translate(side*x,y,z);
    const tint=new T.Color(color);
    const colors=new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
    parts.push(g.setAttribute('color',colors));
  }
  const leather=0x262c30, trim=0x161c21, armor=0x464f52;
  pad(.037,0,.01,.033,.061,.051,leather);
  pad(.061,0,.012,.014,.047,.034,trim);
  pad(.07,0,.012,.009,.038,.026,armor);
  for(let i=0;i<4;i++){
    const y=.037-i*.024, z=i===3?.008:0;
    pad(.04,y,z-.031,.021,.014,.033,leather,-.32);
    pad(.054,y,z-.032,.012,.012,.016,armor);
    pad(.008,y,z-.049,.03,.012,.014,trim,.12);
    pad(-.017,y,z-.034,.013,.011,.022,leather,.46);
  }
  pad(.009,.027,.04,.042,.019,.017,leather,-.15);
  pad(-.022,.036,.025,.016,.016,.025,trim,.35);
  const geometry=mergeGeometries(parts);
  parts.forEach(g=>g.dispose());
  return geometry;
}

const up=new T.Vector3(0,1,0), direction=new T.Vector3();
const pickRotation=new T.Euler(0,0,-.12);

export function fitViewArm(hand:T.Object3D, sleeve:T.Object3D, side:-1|1, index:number, pick:T.Object3D|null, phase=0, travel=0) {
  const [rearZ,rearY,frontZ,frontY]=weaponGrips[index]??weaponGrips[0];
  if(pick) {
    hand.position.set(0,side===1?-.19:.09,0).applyEuler(pickRotation)
      .multiply(pick.scale).applyQuaternion(pick.quaternion).add(pick.position);
    hand.quaternion.copy(pick.quaternion);
    hand.rotateZ(pickRotation.z);
  } else {
    hand.position.set(0,side===1?rearY:frontY,side===1?-rearZ:-frontZ+travel);
    hand.rotation.set(side===1?0:-Math.PI/2,0,0);
    // Release the fore-end, reach below the receiver, then regrip.
    if(side===-1 && index===0 && phase>0) {
      // The view weapon is rotated by pi around Y relative to the gloves.
      const grip=receiverReach(phase);
      const arc=4*grip*(1-grip);
      const travel=magazineOffset(direction,phase);
      hand.position.set(-.11*arc-travel.x,
        T.MathUtils.lerp(frontY,.072,grip)-.098*arc+travel.y,
        T.MathUtils.lerp(-frontZ,.044,grip)-travel.z);
      hand.rotation.x=-Math.PI/2*(1-grip);
    } else if(side===-1 && phase>0) {
      const reload=Math.sin(Math.PI*phase)**2;
      const arc = Math.sin(Math.PI*reload);
      hand.position.x = -.038*reload - .085*arc;
      hand.position.y += (rearY-.058-frontY)*reload - .12*arc;
      hand.position.z += (frontZ-rearZ-.105)*reload;
      hand.rotation.x += 1.35*reload;
    }
  }
  hand.scale.setScalar(pick ? .81 : 1);
  sleeve.position.set(.043*side,-.015,.034).applyQuaternion(hand.quaternion).add(hand.position);
  direction.set(side*.4,-.27,.74).sub(sleeve.position);
  sleeve.scale.set(1,direction.length(),1);
  sleeve.quaternion.setFromUnitVectors(up,direction.normalize());
}

// Keep the highest point of each model under the reticle across zoom levels.
export function viewDrop(height:number,aim:number) {
  return height*.72 + T.MathUtils.lerp(.075,.029,aim);
}

// Fold the cloth around the forearm, baking crease shading into the sleeve.
export function makeSleeve() {
  const rings = [
    [.045,0,.5],[.05,.067,.36],[.055,.078,.74],[.054,.095,.67],
    [.05,.104,.32],[.057,.122,.65],[.058,.15,.8],[.056,.17,.55],
    [.052,.19,.4],[.06,.218,.8],[.062,.26,.7],[.058,.29,.45],
    [.064,.33,.74],[.067,.39,.68],[.064,.42,.47],[.073,.49,.77],[.079,1,.72],
  ];
  const geo = new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),20);
  const p = geo.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(p.count*3),3);
  for(let i=0;i<p.count;i++) {
    const [,y,shade] = rings[i%rings.length];
    const angle = Math.atan2(p.getX(i),p.getZ(i));
    if(y>.07 && y<.5) p.setY(i,y+.014*Math.sin(angle+y*14));
    const v = shade*(.95+.05*Math.cos(angle*7));
    colors.setXYZ(i,v,v,v);
  }
  geo.computeVertexNormals();
  return geo.setAttribute('color',colors);
}

// The view model faces down -Z while the world rod points along +Z.
// Keep the wrist anchors in metres so both hands follow the real shaft.
export function fitRodArm(hand:T.Object3D, sleeve:T.Object3D, side:-1|1,
  pitch:number, scale:number, grip:number) {
  const along = (side === 1 ? -.055 : .115) / scale;
  const reach = T.MathUtils.smoothstep(grip,.68,1);
  hand.position.set(side*.18*(1-reach), along*Math.cos(pitch)-.36*(1-reach),
    -along*Math.sin(pitch)+.15*(1-reach));
  hand.rotation.set(-pitch,0,0);
  hand.scale.setScalar(1 / scale);
  sleeve.position.set(.045*side,-.018,.034).multiplyScalar(1 / scale)
    .applyQuaternion(hand.quaternion).add(hand.position);
  direction.set(side*.48,-.34,.74).sub(sleeve.position);
  sleeve.scale.set(.83 / scale,direction.length(),.83 / scale);
  sleeve.quaternion.setFromUnitVectors(up,direction.normalize());
}
