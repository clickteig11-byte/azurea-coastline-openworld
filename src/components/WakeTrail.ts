import { CanvasTexture, LinearFilter } from 'three';

// World-space foam field. Deposit a short line every 60 ms, expanding two
// divergent crests as the samples age. No second render of the city required.
export function createWake() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d')!;
  const texture=new CanvasTexture(canvas);
  texture.flipY=false;
  texture.generateMipmaps=false;
  texture.minFilter=LinearFilter;
  const trail:{x:number;z:number;dx:number;dz:number;time:number;speed:number}[]=[];
  let last=-1;
  function update(t:number,x:number,z:number,yaw:number,speed:number){
    if(t-last<.06) return;
    last=t;
    const prev=trail[0];
    if(prev && Math.hypot(x-prev.x,z-prev.z)>12)trail.length=0;
    if(Math.abs(speed)>1.4) trail.unshift({x,z,dx:Math.cos(yaw),dz:-Math.sin(yaw),time:t,speed:Math.min(1,Math.abs(speed)/17)});
    if(!trail.length && !prev)return;
    ctx.clearRect(0,0,256,256);
    while(trail.length && t-trail[trail.length-1].time>3.2)trail.pop();
    ctx.lineCap='round';
    ctx.strokeStyle='#fff';
    for(const side of [-1,0,1]){
      let px=128,pz=128;
      for(let i=0;i<trail.length;i++){
        const a=trail[i],age=t-a.time;
        const radius=side*(.74+age*(1.4+3.8*a.speed));
        const u=128+2*(a.x-x+radius*a.dx),v=128+2*(a.z-z+radius*a.dz);
        if(i && trail[i-1].time-a.time<.3){
          ctx.globalAlpha=(1-age/3.2)**1.6*a.speed*(side?.85:.54);
          ctx.lineWidth=(side?2.3:3.7)+age*3.1;
          ctx.beginPath();ctx.moveTo(px,pz);ctx.lineTo(u,v);ctx.stroke();
        }
        px=u;pz=v;
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,update};
}
