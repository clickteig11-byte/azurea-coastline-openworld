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
  releaseFingers(hand,0);
  if(pick) {
    hand.position.set(0,side===1?-.19:.09,0).applyEuler(pickRotation)
      .multiply(pick.scale).applyQuaternion(pick.quaternion).add(pick.position);
    hand.quaternion.copy(pick.quaternion);
    hand.rotateZ(pickRotation.z);
  } else {
    hand.position.set(0,side===1?rearY:frontY,side===1?-rearZ:-frontZ+travel);
    hand.rotation.set(side===1?0:-Math.PI/2,0,0);
    // Follow the carbine's angled grip. Its centre sits ahead of the
    // generic wrist anchor, otherwise the curled fingers cross the stock.
    if(side===1 && index===0){
      hand.rotation.x=-.29;
      hand.position.y-=.019;
      hand.position.z-=.035;
    }
    // The scattergun handle sweeps back from the receiver to the heel.
    if(side===1 && index===1){
      hand.rotation.x=-.41;
      hand.position.set(0,.058,.133);
    }
    // Release the fore-end, reach below the receiver, then regrip.
    if(side===-1 && index===0 && phase>0) {
      // The view weapon is rotated by pi around Y relative to the gloves.
      const grip=receiverReach(phase);
      const arc=4*grip*(1-grip);
      releaseFingers(hand,arc);
      const travel=magazineOffset(direction,phase);
      hand.position.set(-.11*arc-travel.x,
        T.MathUtils.lerp(frontY,.072,grip)-.098*arc+travel.y,
        T.MathUtils.lerp(-frontZ,.044,grip)-travel.z);
      hand.rotation.x=-Math.PI/2*(1-grip);
    } else if(side===-1 && phase>0) {
      const reload=Math.sin(Math.PI*phase)**2;
      const arc = Math.sin(Math.PI*reload);
      releaseFingers(hand,arc);
      hand.position.x = -.038*reload - .085*arc;
      hand.position.y += (rearY-.058-frontY)*reload - .12*arc;
      hand.position.z += (frontZ-rearZ-.105)*reload;
      hand.rotation.x += 1.35*reload;
    }
  }
  hand.scale.setScalar(pick ? .81 : side===1 && index===1 ? .82 : 1);
  sleeve.position.set(.043*side,-.015,.034).multiplyScalar(hand.scale.x).applyQuaternion(hand.quaternion).add(hand.position);
  // Bend the support elbow down and out. Follow part of the pump stroke
  // so the forearm does not telescope back through the camera.
  if(side===-1 && !pick) direction.set(-.50-.035*travel,-.37,.225+travel*.82);
  else direction.set(side*.4,-.27,.74);
  direction.sub(sleeve.position);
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
  releaseFingers(hand,1-reach);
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

// The sport kits have no sleeves. Keep the fabric and armor on covered outfits.
export function bareViewArms(archetype:string) {
  return ['CHLOE_REED_BASE','CHLOE_REED_CLUB','LOLA_QUINN_BASE','TRIPO_NIKE_BLONDE',
    'TRIPO_NIKE_BRUNETTE','TRIPO_RIVIERA_GOLD_GIRL'].includes(archetype);
}

// Y is normalized between the wrist anchor and the existing elbow target.
// Offset the muscle belly toward the thumb and flatten the wrist.
export function makeForearm(){
  const rings=[
    [.003,-.041,.65],[.029,-.02,.78],[.036,.005,.85],[.037,.034,.87],
    [.037,.06,.78],[.036,.067,.70],[.038,.075,.89],[.039,.11,.96],
    [.044,.18,1],[.05,.27,.98],[.056,.36,.97],[.061,.48,.95],
    [.062,.57,.9],[.057,.72,.88],[.054,1,.85],
  ];
  const g=new T.LatheGeometry(rings.map(([r,h])=>new T.Vector2(r,h)),28);
  const p=g.attributes.position,colors=new T.BufferAttribute(new Float32Array(p.count*3),3);
  for(let i=0;i<p.count;i++){
    const [,h,v]=rings[i%rings.length];
    const bulge=Math.sin(Math.PI*Math.min(1,Math.max(0,h)*1.7));
    p.setX(i,p.getX(i)*(.78+.15*bulge));
    p.setZ(i,p.getZ(i)+.008*bulge);
    colors.setXYZ(i,v,v*.95,v*.925);
  }
  g.computeVertexNormals();
  return g.setAttribute('color',colors);
}

// Local Y follows the handle. Sweep a tapered finger around it, with a
// second pose for the open hand between releasing and taking a new grip.
export function makeViewHand(side:-1|1){
  function shape(open:number){
    const parts:T.BufferGeometry[]=[];
    function add(g:T.BufferGeometry,v:number){
      const count=g.attributes.position.count;
      const colors=new T.BufferAttribute(new Float32Array(count*3),3);
      for(let i=0;i<count;i++)colors.setXYZ(i,v,v*.93,v*.91);
      parts.push(g.setAttribute('color',colors));
    }
    // Shape the heel of the hand toward the wrist and broaden the knuckle
    // line. A flattened cross section keeps the fingers seated on the grip.
    const palm=new T.SphereGeometry(1,24,18);
    const surface=palm.attributes.position;
    for(let i=0;i<surface.count;i++){
      const y=surface.getY(i);
      const heel=T.MathUtils.smoothstep(-y,.08,.96);
      const width=Math.pow(Math.max(.0001,1-y*y),-.19);
      const x=surface.getX(i)*width*(.020+.010*heel);
      const z=surface.getZ(i)*width*(.043-.006*heel);
      surface.setXYZ(i,side*(.045+.006*heel)+x,.061*y-.011,z+.004+heel*(side===1 ? .056 : .022));
    }
    palm.computeVertexNormals();
    add(palm,.96);
    function digit(points:number[][],radius:number){
      const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(side*x,y,z)));
      const g=new T.TubeGeometry(path,20,radius,10,false);
      const p=g.attributes.position, center=new T.Vector3(),point=new T.Vector3();
      for(let i=0;i<=20;i++){
        path.getPointAt(i/20,center);
        // A wider middle joint, narrower distal joint and a rounded pad.
        const width=(1-.26*i/20+.085*Math.cos((i-7)*.83))*(i===20?.025:i===19?.68:1);
        for(let j=0;j<=10;j++){
          const idx=i*11+j;
          point.fromBufferAttribute(p,idx).sub(center).multiplyScalar(width).add(center);
          p.setXYZ(idx,point.x,point.y,point.z);
        }
      }
      g.computeVertexNormals();
      add(g,.93);
      const tint=g.attributes.color;
      for(let i=0;i<21;i++){
        const crease=i===9 || i===15;
        const warmth=i>15 || i===7;
        for(let j=0;j<=10;j++){
          const v=crease ? .80 : .95;
          tint.setXYZ(i*11+j,v,v*(warmth ? .84 : .93),v*(warmth ? .81 : .91));
        }
      }
    }
    for(let i=0;i<4;i++){
      const y=.033-i*.022,l=[.94,1,.91,.76][i],spread=y*open*.37;
      // The index finger reaches forward separately from the three
      // fingers around the handle. It straightens as the hand opens.
      if(side===1 && i===0){
        digit([[.047,y,-.005],[.044,y,-.038],[.035,y-.003,-.065],
          [.019+.02*open,y-.007,-.077-.015*open],[.001+.034*open,y-.011,-.072-.04*open]],.011);
        continue;
      }
      if(side===-1){
        // Stagger tips along the stock. The little finger curls early and
        // the index extends forward, then spreads as the grip releases.
        const lean=[.005,.001,-.002,-.004][i]+spread;
        const curl=[.029,.035,.031,.018][i];
        digit([[.044,y,-.004],[.043,y,-.029*l],
          [.023+.021*open,y+lean*.36,-.047*l-.012*open],
          [-.009+.044*open,y+lean,-.045*l-.044*open],
          [-curl+.052*open,y+lean*.82,-.022*l-.088*open]], [.0108,.0115,.0105,.009][i]);
        continue;
      }
      digit([[.047,y,-.005],[.046,y,-.034],[.023+.02*open,y+spread,-.051*l-.013*open],
        [-.011+.047*open,y+spread,-.048*l-.045*open],[-.032+.051*open,y+spread,-.023*l-.09*open]],i===3?.0092:.0112);
    }
    digit([[.051,.006,.024],[.034,.022,.046],[.006,.035,.052+open*.013],
      [-.022,.041,.038+open*.035],[-.031,.046,.008+open*.044]],.015);
    const merged=mergeGeometries(parts);
    parts.forEach(p=>p.dispose());
    return merged;
  }
  const hand=shape(0),released=shape(1);
  hand.morphAttributes.position=[released.attributes.position];
  hand.morphAttributes.normal=[released.attributes.normal];
  return hand;
}

export function releaseFingers(hand:T.Object3D,amount:number){
  const weights=(hand as T.Mesh).morphTargetInfluences;
  if(weights?.length)weights[0]=T.MathUtils.clamp(amount,0,1);
}
