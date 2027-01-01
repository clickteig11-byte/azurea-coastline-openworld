import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const graphite=0x1c242d, rubber=0x0d1319, alloy=0x9baab5;
// Batch fixed trim into the panel and moving pieces into the wheel.
function batch(){
  const parts:T.BufferGeometry[]=[];
  function put(g:T.BufferGeometry,c:number,x:number,y:number,z:number,roll=0,tilt=0){
    const part=g.index ? g.toNonIndexed() : g;
    if(part!==g)g.dispose();
    part.rotateX(tilt).rotateZ(roll).translate(x,y,z);
    const col=new T.Color(c),count=part.attributes.position.count;
    const rgb=new T.Float32BufferAttribute(new Float32Array(3*count),3);
    for(let i=0;i<count;i++)rgb.setXYZ(i,col.r,col.g,col.b);
    part.setAttribute('color',rgb);
    parts.push(part);
  }
  function box(c:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0,roll=0){
    put(r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),c,x,y,z,roll);
  }
  function finish(){
    const g=mergeGeometries(parts);
    parts.forEach(p=>p.dispose());
    return g;
  }
  return {put,box,finish};
}

export function panel(marine:boolean){
  const {put,box,finish}=batch();
  const top=marine?0x405459:graphite, trim=marine?0xc49357:alloy;
  box(top,0,-.463,-.91,2.1,.29,.49,.052);
  box(marine?0xebe1ca:0x313d48,0,-.454,-.67,1.9,.18,.09,.02);
  box(trim,0,-.375,-.623,1.86,.006,.008);
  box(rubber,0,-.317,-.748,.491,.193,.152,.045);
  box(0x465564,0,-.31,-.669,.424,.146,.024,.012);
  box(rubber,0,-.31,-.656,.411,.14,.012,.006);
  for(const side of [-1,1]){
    const x=side*.63;
    box(rubber,side*.425,-.319,-.676,.207,.15,.055,.018);
    box(trim,side*.425,-.389,-.646,.18,.004,.006);
    box(rubber,x,-.345,-.657,.192,.079,.051,.016);
    for(let i=-2;i<=2;i++)box(0x53616a,x,-.345+i*.012,-.63,.17,.004,.009);
    box(trim,x,-.345,-.622,.045,.009,.009,.003);
    // Raised fenders leave an open sight line over the centre of the nose.
    put(new RoundedBoxGeometry(.29,.115,1.02,2,.055),marine?0xeee5d1:0x76272a,side*.68,-.392,-1.24,0,-.045);
  }
  box(marine?0xdfddce:0x561d25,0,-.397,-1.24,1.33,.097,1.02,.041);
  return finish();
}

// Split one instrument atlas across three surfaces clear of the moving rim.
export function screens(){
  const planes=[-1,0,1].map(side=>{
    const p=new T.PlaneGeometry(side ? .137 : .156,.12);
    const uv=p.attributes.uv;
    const from=side<0 ? 0 : side>0 ? 440 : 200;
    for(let i=0;i<uv.count;i++)uv.setX(i,(from+uv.getX(i)*(side ? 200 : 240))/640);
    return p.translate(.425*side,side ? -.311 : -.31,-.646);
  });
  const geometry=mergeGeometries(planes);
  planes.forEach(p=>p.dispose());
  return geometry;
}

// A compact binnacle leaves both sides of the bow open for spotting buoys.
export function skiConsole(){
  const {box,put,finish}=batch();
  // A rounded bow under the cluster ties the grips to the hull.
  put(new T.SphereGeometry(1,36,18).scale(.373,.175,.595),0x064853,0,-.51,-.86,0,-.07);
  for(const side of [-1,1]){
    put(new T.SphereGeometry(1,24,12).scale(.109,.087,.445),0x1196a4,side*.252,-.439,-.862,side*.32,-.09);
    box(0xe16a29,side*.27,-.362,-.744,.047,.014,.237,.006,side*.32);
  }
  box(graphite,0,-.34,-.785,.32,.15,.25,.044);
  box(rubber,0,-.282,-.712,.428,.162,.095,.035);
  box(0x516774,0,-.28,-.67,.398,.137,.028,.014);
  box(rubber,0,-.28,-.655,.382,.123,.013,.006);
  for(const side of [-1,1]){
    const roll=side*-.54;
    put(new RoundedBoxGeometry(.146,.095,.42,2,.036),0x087581,side*.222,-.371,-.848,roll,-.18);
    box(0x10aab1,side*.238,-.31,-.686,.112,.189,.091,.028,side*.46);
    box(rubber,side*.254,-.307,-.636,.054,.134,.013,.006,side*.46);
    for(let i=-1;i<=1;i++){
      box(0x69818c,side*(.254-.012*i),-.307+.024*i,-.628,.039,.006,.006,0,side*.46);
    }
    box(0xff662b,.154*side,-.208,-.692,.086,.01,.032,.004);
    put(new T.CylinderGeometry(.006,.006,.004,8),alloy,side*.189,-.33,-.646,0,Math.PI/2);
  }
  return finish();
}

export function handlebars(){
  const {box,put,finish}=batch();
  box(graphite,0,-.147,0,.063,.22,.063,.02);
  box(rubber,0,-.051,0,.216,.033,.034,.012);
  box(0xf98732,0,-.051,.018,.093,.014,.005);
  for(const side of [-1,1]){
    box(graphite,side*.14,-.014,0,.123,.031,.032,.009,side*.77);
    put(new T.CylinderGeometry(.018,.018,.115,24),rubber,side*.238,.024,0,Math.PI/2);
    box(alloy,side*.174,.024,0,.01,.044,.044);
    box(0xe86524,side*.191,.033,.019,.016,.018,.009,.003);
  }
  return finish();
}

export function wheel(marine:boolean){
  const {box,put,finish}=batch();
  const accent=marine?0xe0aa66:0xff5d34;
  put(new T.TorusGeometry(.166,.017,12,72),rubber,0,0,0);
  put(new T.TorusGeometry(.152,.002,6,64),0x63707a,0,0,.008);
  for(const side of [-1,1]){
    box(graphite,side*.095,0,0,.126,.041,.023,.01,.11*side);
    box(alloy,side*.091,-.013,.011,.098,.005,.006,0,.11*side);
    for(let i=0;i<3;i++)box(0x68747a,side*(.073+.014*i),.006,.014,.009,.008,.004);
  }
  box(graphite,0,-.10,0,.035,.123,.02,.009);
  box(graphite,0,0,.005,.131,.104,.039,.019);
  box(alloy,0,.008,.027,.032,.025,.006,.003);
  box(accent,0,.166,0,.012,.035,.036,.005);
  return finish();
}

// Palm and curled fingers share the rim's local frame.
export function drivingGrip(side:number){
  const {put,box,finish}=batch();
  function pad(x:number,y:number,z:number,w:number,h:number,d:number,c:number,roll=0){
    put(new T.SphereGeometry(1,14,10).scale(w,h,d),c,x*side,y,z,roll*side);
  }
  pad(.018,-.008,.014,.036,.053,.028,graphite,-.23);
  pad(.023,-.013,.034,.026,.037,.012,0x536270,-.26);
  // Reinforced knuckle pad and reflective piping sit above the glove shell.
  for(let i=0;i<3;i++){
    pad(.027-i*.003,.009-i*.012,.043,.018,.005,.004,0x1c2834,-.26);
  }
  box(0xc6d8da,side*.026,-.032,.042,.035,.004,.005,0,side*.34);
  for(let i=0;i<4;i++){
    const y=.032-i*.021;
    pad(.015,y,-.006,.022,.011,.024,rubber);
    pad(-.005,y,-.019,.022,.010,.011,graphite);
    pad(.023,y,.019,.018,.009,.012,0x4b535c);
  }
  pad(-.014,.014,.023,.017,.036,.016,0x29323a,.72);
  box(rubber,side*.033,-.047,.021,.076,.032,.064,.011,side*.44);
  box(0xff753b,side*.033,-.047,.054,.049,.008,.004,0,side*.44);
  return finish();
}

export function steerDriver(turn:number,target:number,dt:number){
  return T.MathUtils.damp(turn,T.MathUtils.clamp(target,-.93,.93),13,dt);
}

export function dial(){
  const canvas=document.createElement('canvas');
  canvas.width=640;canvas.height=192;
  const ctx=canvas.getContext('2d')!;
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  let previous='';
  function update(speed:number,hp:number,marine:boolean,boostSeconds=0){
    const km=Math.round(Math.abs(speed)*3.6),health=Math.round(hp);
    const gear=speed<-.1?'R':speed>.1?'D':'N';
    const boost=marine ? Math.ceil(20*T.MathUtils.clamp(boostSeconds/2.7,0,1)) : 0;
    const key=km+gear+health+marine+boost;
    if(key===previous)return;
    previous=key;
    ctx.fillStyle='#08131c';ctx.fillRect(0,0,640,192);
    ctx.textAlign='center';
    if(boost){
      ctx.fillStyle='#ffab44';
      ctx.fillRect(214,8,212*boost/20,15);
    }
    ctx.fillStyle='#f0ffff';ctx.font='bold 124px sans-serif';ctx.fillText(String(km),320,136);
    ctx.fillStyle='#a8c5cb';ctx.font='bold 29px sans-serif';ctx.fillText(boost?'BOOST':'KM/H',320,174);
    for(const [x,value,label,color] of [[97,km/(marine?144:255),gear,'#54dfec'],[543,health/100,String(health),health<35?'#ff723e':'#72ebbb']] as const){
      ctx.lineWidth=12;
      for(const full of [true,false]){
        ctx.strokeStyle=full?'#293a47':color;
        ctx.beginPath();ctx.arc(x,103,69,.75*Math.PI,(.75+1.5*(full?1:T.MathUtils.clamp(value,0,1)))*Math.PI);ctx.stroke();
      }
      ctx.font='bold 59px sans-serif';ctx.fillStyle=color;ctx.fillText(label,x,120);
      ctx.font='bold 29px sans-serif';ctx.fillText(x===97?'DRIVE':marine?'HULL':'HP',x,168);
    }
    map.needsUpdate=true;
  }
  return {map,update};
}
