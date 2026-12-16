// A seeded backdrop for the title scene. Draw once at device resolution, then
// sample it in the water shader. All coordinates here are in poster space.
import { CanvasTexture, LinearFilter } from 'three';

export function harborSkyline() {
  const canvas = document.createElement('canvas');
  const w = canvas.width = 2160, h = canvas.height = 1200, horizon = 786;
  const c = canvas.getContext('2d')!;
  let seed = 341;
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  function rect(x:number,y:number,a:number,b:number, color:string) {
    c.fillStyle=color;
    c.fillRect(x,y,a,b);
  }
  function stroke(x:number,y:number,u:number,v:number,color:string,size=1) {
    c.strokeStyle=color; c.lineWidth=size;
    c.beginPath(); c.moveTo(x,y); c.lineTo(u,v); c.stroke();
  }
  const sky = c.createLinearGradient(0,0,0,horizon);
  ['#39256b','#984781','#fd697f','#ff986e','#ffde94'].forEach((v,i)=>sky.addColorStop(i/4,v));
  c.fillStyle=sky; c.fillRect(0,0,w,h);
  const xSun = 1170, ySun=516;
  const glow=c.createRadialGradient(xSun,ySun,120,xSun,ySun,625);
  glow.addColorStop(0,'#ffcb76'); glow.addColorStop(.4,'#ff945482'); glow.addColorStop(1,'#ff3a6e00');
  c.fillStyle=glow; c.fillRect(0,0,w,h);
  for(let i=0;i<130;i++){
    const x=rand()*w, y=100+rand()*500, r=rand()*160;
    c.fillStyle=rand()<.6?'#ffddad12':'#ff9e9815';
    c.beginPath(); c.ellipse(x,y,r,rand()*10,-.06,0,Math.PI*2); c.fill();
  }
  c.save(); c.beginPath(); c.arc(xSun,ySun,174,0,Math.PI*2); c.clip();
  rect(900,320,530,186,'#fff8bf');
  for(let i=0;i<11;i++) rect(900,506+i*18,530,17-i,'#fff5ac');
  c.restore();
  for(let i=0;i<50;i++){
    const x=rand()*w,y=rand()*255;
    rect(x,y,2,2,'#fff5ed88');
  }
  // Dilute the far shore and leave a channel through the sun.
  for(let l=0;l<3;l++) {
    for(let x=-30;x<w;) {
      const width=18+rand()*(32+24*l);
      const factor=Math.min(1,Math.abs(x-xSun)/410);
      const height=(62+rand()**2*295+rand()*l*52)*(0.08+factor)*(1-.12*l);
      const y=horizon-height;
      const color=['#cd6879','#843e6c','#392453'][l];
      rect(x,y,width,height,color);
      rect(x+4,y-7,width*.64,8,color);
      if(rand()<.52) rect(x+width*.3,y-29,2,25,color);
      rect(x,y,4,height,'#ffb28670');
      rect(x+width*.7,y,width*.31,height,'#250e4440');
      if(l>0) {
        for(let j=8;j<height-8;j+=9)
          for(let k=6;k<width-4;k+=7)
            if(rand()>.46) rect(x+k,y+j,4,3,rand()>.68?'#ffcd84c9':'#ffa0ae45');
        if(rand()>.62) rect(x,y,width,2,'#ffd2a6');
      }
      x+=width+rand()*l*36;
    }
  }
  // Suspension bridge on the mouth of the bay.
  const bridge='#572457';
  for(const x of [948,1262]){
    for(const dx of [-7,7]) rect(x+dx,597,6,186,bridge);
    for(const dy of [0,20,68,128]) rect(x-7,600+dy,17,5,bridge);
    rect(x-6,593,4,4,'#fff690');
  }
  for(let j=0;j<3;j++){
    for(let k=0;k<314;k++){
      const x=634+j*314+k;
      const y=600+93*(1-((k-157)/157)**2);
      rect(x,y,2,4,bridge);
      if(k%14===0) rect(x,y,1.7,722-y,bridge);
    }
  }
  rect(645,718,925,10,bridge);
  for(let x=648;x<1570;x+=14) rect(x,717,3,3,'#ffdda1');
  for(let i=0;i<230;i++) rect(rand()*w,778-rand()*8,rand()*12,2+rand()*3,'#fff2bb');
  rect(0,horizon,w,10,'#442557');

  // Hand-shaped pinnate fronds, with progressively smaller split leaflets.
  function palm(x:number,y:number,size:number,tilt:number) {
    c.save();c.translate(x,y);c.scale(size,size);c.rotate(tilt);
    const ink='#160f32';
    c.fillStyle=ink;
    c.beginPath();c.moveTo(-8,-4);c.quadraticCurveTo(-40,205,-12,580);
    c.lineTo(38,580);c.quadraticCurveTo(-23,192,9,0);c.fill();
    for(let n=0;n<12;n++){
      c.save(); c.scale(n%2?-1:1,1); c.rotate(-1.04+Math.floor(n/2)*.43+rand()*.25);
      const len=125+rand()*145, bend=60+rand()*82;
      for(let j=0;j<56;j++){
        const t=j/56,u=(j+1)/56,xx=len*t, yy=bend*t*t;
        stroke(xx,yy,len*u,bend*u*u,ink,6-5*t);
        const drop=(.55+rand()*.6)*66*Math.sin(Math.PI*t)**.6;
        c.beginPath(); c.moveTo(xx, yy-3);
        c.quadraticCurveTo(xx+24,yy+drop*.4,xx+drop*.52,yy+drop);
        c.lineTo(xx+8,yy+5); c.lineTo(xx+24, yy-drop*.36); c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  palm(90,298,1.5,.27); palm(264,510,.82,.17);
  palm(2080,132,1.7,-.28); palm(1905,396,.97,-.19);
  const tex = new CanvasTexture(canvas);
  tex.minFilter=LinearFilter;
  tex.generateMipmaps=false;
  return tex;
}

export const harborFragment = `
uniform sampler2D city;
uniform float t, aspect;
varying vec2 uv0;
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
void main(){
  vec2 p = uv0;
  p.x=(p.x-.5)*min(1.,aspect/1.8)+.5;
  vec3 col=texture2D(city,p).rgb;
  float d=.345-p.y;
  if (d>0.) {
    float line=floor(d*680.);
    float sw=hash(vec2(line,1.));
    vec2 r=vec2(p.x,.345+d*1.18);
    float wave=sin(p.x*69.+line*24.+t*1.8)+sin(line*16.+p.x*196.-t);
    r+=vec2((sw-.5)*.042+wave*.008,wave*.006+sw*.018)*(.2+6.*d);
    col=mix(texture2D(city,r).rgb,vec3(.1,.055,.24),.3+d*1.8);
    float sparkle=pow(max(0.,1.-abs(r.x-.542)*6.),2.)*smoothstep(.65,.98,sw+.16*wave);
    col+=vec3(1.,.58,.22)*sparkle;
  }
  col+=(hash(gl_FragCoord.xy)-.5)*.043;
  gl_FragColor=vec4(col,1.);
}`;
