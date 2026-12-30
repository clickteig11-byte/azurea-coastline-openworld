import * as THREE from 'three';
import type { MarinaBatch } from './MarinaSki';
import { KIOSK } from '../game/marina';

const ivory='#fff1cf', blue='#0a4754', orange='#e76235', brass='#c69958';
const {x,z}=KIOSK;

// Build into the existing opaque and light batches. The cloth clears the
// walkway and the board rack sits against the west wall inside the trim.
export function outfitPier(kit:MarinaBatch,light:MarinaBatch){
  const span=5.04, stripes=15, w=span/stripes;
  kit.box(blue,[x,3.68,z+2.41],[span+.12,.11,.18]);
  for(let i=0;i<stripes;i++){
    const px=x-span/2+(i+.5)*w;
    const fabric=i%2?ivory:'#cd4a2e';
    kit.box(fabric,[px,3.561,z+3.04],[w,.038,1.40],[.206,0,0]);
    kit.box(fabric,[px,3.353,z+3.72],[w,.14,.045]);
    const scallop=new THREE.Shape();
    scallop.moveTo(-w/2,0);
    scallop.quadraticCurveTo(0,-.145,w/2,0);
    scallop.closePath();
    kit.add(new THREE.ShapeGeometry(scallop,6),fabric,[px,3.285,z+3.743]);
    if(i%2===0){
      kit.rod(blue,[px,3.414,z+3.53],.03,.092);
      light.add(new THREE.SphereGeometry(.046,8,6),'#ffd997',[px,3.353,z+3.53]);
    }
  }
  for(const sign of [-1,1]){
    const px=x+sign*2.37;
    kit.pipe(blue,[[px,3.04,z+2.2],[px,3.31,z+3.12],[px,3.39,z+3.71]],.031);
    kit.rod(brass,[px,3.058,z+2.277],.056,.11,[Math.PI/2,0,0]);
    kit.box(ivory,[x+sign*1.96,4.05,z+2.57],[.08,.78,.62]);
    // Striped fenders hung from the counter rail.
    const fx=x+sign*2.56;
    kit.pipe('#d5b784',[[px,2.44,z+1.84],[fx,2.39,z+1.74],[fx,2.12,z+1.74]],.015);
    kit.rod(ivory,[fx,1.865,z+1.74],.102,.44);
    for(const h of [1.65,2.08]){
      kit.add(new THREE.SphereGeometry(.103,10,6),blue,[fx,h,z+1.74]);
      kit.rod(orange,[fx,h+(h<2?.092:-.092),z+1.74],.105,.045);
    }
  }
  // Cap the triangular opening under the folded roof.
  for(let i=0;i<12;i++){
    const width=4.74-i*.38;
    kit.box(i%2?'#125965':'#176673',[x,4.378+i*.067,z+2.2],[width,.063,.10]);
  }
  kit.box(brass,[x,2.409,z+2.556],[5.14,.022,.025]);
  for(let i=0;i<3;i++){
    const pz=z-.02-i*.67;
    const tint=[orange,ivory,'#efae37'][i];
    const board=new THREE.SphereGeometry(1,14,18);
    board.scale(.059,1.14,.284);
    kit.add(board,tint,[x-2.48,2.57,pz],[-.08,0,0]);
    kit.box(blue,[x-2.54,2.57,pz],[.012,2.14,.024],[-.08,0,0]);
    for(const dy of [.35,.45]){
      kit.box(blue,[x-2.54,2.57+dy,pz-dy*.08],[.016,.039,.485],[-.08,0,0]);
    }
  }
  for(const h of [1.85,2.82]){
    kit.box('#71432d',[x-2.57,h,z-.68],[.088,.083,2.18]);
    for(const s of [-1,1])kit.box(brass,[x-2.43,h,z-.68+s*1.06],[.36,.088,.072]);
  }
}

export function pierSign(front:boolean){
  const canvas=document.createElement('canvas');
  canvas.width=1536;canvas.height=336;
  const c=canvas.getContext('2d')!;
  const gradient=c.createLinearGradient(0,0,0,336);
  gradient.addColorStop(0,'#0f5360');gradient.addColorStop(1,'#052939');
  c.fillStyle=gradient;c.fillRect(0,0,1536,336);
  c.strokeStyle='#ecc785'; c.lineWidth=7;c.strokeRect(10,10,1516,316);
  c.lineWidth=2;c.strokeRect(22,22,1492,292);
  c.fillStyle='#ffefcb';c.textAlign='center';c.textBaseline='middle';
  c.font='900 154px sans-serif';c.fillText('MARINA BAY',886,134,1110);
  c.fillStyle='#ffce88';c.font='bold 49px sans-serif';
  c.fillText(front?'JET SKI RENTALS     /     PIER 01':'PIER 01     /     MARINA RENTALS',886,251);
  c.translate(174,168);
  c.lineWidth=5;c.beginPath();c.arc(0,0,113,0,Math.PI*2);c.stroke();
  c.fillStyle='#ffefcb';
  for(const side of [-1,1]){
    c.beginPath();c.moveTo(0,-87);c.lineTo(side*14,-14);c.lineTo(side*80,0);
    c.lineTo(side*14,14);c.lineTo(0,87);c.closePath();c.fill();c.fillStyle='#ef7244';
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  return map;
}
