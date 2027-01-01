import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const axis=new T.Vector3(),across=new T.Vector3(),face=new T.Vector3(),frame=new T.Matrix4();

// Use the wrist-to-elbow axis, but keep a fixed physical size as the arm bends.
export function seatGauge(gauge:T.Object3D,arm:T.Object3D){
  axis.set(0,1,0).applyQuaternion(arm.quaternion);
  gauge.position.copy(arm.position).addScaledVector(axis,.106);
  across.set(-axis.y,axis.x,0);
  if(across.lengthSq()<1e-6) across.set(1,0,0);
  across.normalize();
  axis.negate();
  face.crossVectors(across,axis);
  gauge.quaternion.setFromRotationMatrix(frame.makeBasis(across,axis,face));
}

export function makeGaugeBody(){
  const parts:T.BufferGeometry[]=[];
  function add(g:T.BufferGeometry,tint:number){
    const c=new T.Color(tint),n=g.attributes.position.count;
    const colors=new T.Float32BufferAttribute(new Float32Array(n*3),3);
    for(let i=0;i<n;i++) colors.setXYZ(i,c.r,c.g,c.b);
    parts.push(g.setAttribute('color',colors));
  }
  const rings=[[.041,-.027],[.045,-.026],[.045,-.022],[.044,-.021],[.048,.021],[.049,.022],[.049,.026],[.044,.027]];
  add(new T.LatheGeometry(rings.map(([r,y])=>new T.Vector2(r,y)),32),0x17262f);
  for(const sign of [-1,1]){
    add(new T.TorusGeometry(.046+sign*.002,.001,6,32).rotateX(Math.PI/2).translate(0,sign*.021,0),0x607581);
    add(new T.BoxGeometry(.013,.009,.009).translate(.035,sign*.015,.052),sign===1?0xff823b:0x78939e);
  }
  add(new T.CylinderGeometry(.039,.035,.021,48).rotateX(Math.PI/2).translate(0,0,.046),0x303d48);
  add(new T.TorusGeometry(.036,.0026,8,48).translate(0,0,.057),0x8c9ca6);
  const body=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());
  return body;
}

export function createGauge(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const body=makeGaugeBody();
  let last=-1,capacity=-1,busy=false;
  function update(rounds:number,total:number,reloading:boolean){
    if(rounds===last && total===capacity && reloading===busy) return;
    last=rounds;capacity=total;busy=reloading;
    ctx.fillStyle='#06111a';
    ctx.fillRect(0,0,128,128);
    const color=busy ? '#ffba67' : rounds<=total*.25 ? '#ff6645' : '#57f4dc';
    ctx.lineWidth=10;
    ctx.lineCap='round';
    for(const full of [true,false]){
      ctx.beginPath();
      const fraction=full ? 1 : T.MathUtils.clamp(rounds/Math.max(1,total),0,1);
      ctx.arc(64,64,54,.75*Math.PI,(.75+1.5*fraction)*Math.PI);
      ctx.strokeStyle=full ? '#29404b' : color;
      ctx.stroke();
    }
    ctx.fillStyle=busy || !rounds ? color : '#ffffff';
    ctx.textAlign='center';
    ctx.font='bold '+(rounds>=100 ? 44 : rounds>=10 ? 62 : 76)+'px sans-serif';
    ctx.fillText(busy ? '↻' : String(rounds),64,rounds>=10 ? 84 : 89);
    texture.needsUpdate=true;
  }
  return {body,texture,update,dispose(){body.dispose();texture.dispose();}};
}
