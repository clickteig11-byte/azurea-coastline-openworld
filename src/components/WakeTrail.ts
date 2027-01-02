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
  const trail:{x:number;z:number;dx:number;dz:number;time:number;speed:number;beam:number;link:boolean}[]=[];
  let last=-1, continuous=false;
  function update(t:number,x:number,z:number,yaw:number,speed:number,beam:number,length:number){
    const moving=Math.abs(speed)>1.4;
    if(!moving) continuous=false;
    if(t-last<.06) return;
    last=t;
    const prev=trail[0];
    const dx=Math.cos(yaw), dz=-Math.sin(yaw);
    // Emit at the stern, including when backing up. Never bridge a jump or retry.
    const offset=.76*length*Math.sign(speed);
    const sx=x+dz*offset, sz=z-dx*offset;
    if(prev && (prev.beam!==beam || Math.hypot(sx-prev.x,sz-prev.z)>12)) trail.length=0;
    if(moving) trail.unshift({x:sx,z:sz,dx,dz,time:t,beam,link:continuous,speed:Math.min(1,Math.abs(speed)/17)});
    continuous=moving;
    if(!trail.length && !prev)return;
    ctx.clearRect(0,0,256,256);
    while(trail.length && t-trail[trail.length-1].time>3.2)trail.pop();
    ctx.lineCap='round';
    ctx.strokeStyle='#fff';
    for(const side of [-1,0,1]){
      let px=128,pz=128;
      for(let i=0;i<trail.length;i++){
        const a=trail[i],age=t-a.time;
        const radius=side*(a.beam+age*(1.5+4.4*a.speed));
        const u=128+2*(a.x-x+radius*a.dx),v=128+2*(a.z-z+radius*a.dz);
        if(i && trail[i-1].link && trail[i-1].time-a.time<.3){
          ctx.globalAlpha=(1-age/3.2)**1.6*a.speed*(side?.65:.32);
          ctx.lineWidth=(side?1.1:1.55)*Math.sqrt(a.beam)+age*2.3;
          ctx.beginPath();ctx.moveTo(px,pz);ctx.lineTo(u,v);ctx.stroke();
        }
        px=u;pz=v;
      }
    }
    texture.needsUpdate=true;
  }
  return {texture,update};
}

// Each third vertex is mist. Stagger both kinds across the whole flight
// cycle so neither side flashes when the particles wrap.
export function spraySeeds(){
  const seeds=new Float32Array(3*720);
  let seed=217;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<720;i++){
    seeds[3*i]=(i%2?1:-1)*(.12+.88*random());
    seeds[3*i+1]=random();
    seeds[3*i+2]=(Math.floor(i/6)+random())/120;
  }
  return seeds;
}
