import { crushBodywork, resetBodywork } from './bodywork';
import * as THREE from 'three';

export const fleet = {
  Cybercab: { length: 4.46, width: 1.93, height: 1.43, axle: 1.43, radius: .36, color: '#eba435' },
  Cybertruck: { length: 5.68, width: 2.22, height: 1.8, axle: 1.82, radius: .47, color: '#bfc3cc' },
  'Model 3': { length: 4.72, width: 1.85, height: 1.44, axle: 1.44, radius: .35, color: '#cb2532' },
  'Model Y': { length: 4.79, width: 1.94, height: 1.63, axle: 1.45, radius: .39, color: '#f3f5ff' },
  'Model S': { length: 4.98, width: 1.98, height: 1.42, axle: 1.48, radius: .36, color: '#304575' },
  'Model X': { length: 5.05, width: 2, height: 1.68, axle: 1.49, radius: .39, color: '#697787' },
};
export type Electric = keyof typeof fleet;
type Point = [number, number, number];
// Each shell is a series of transverse sections. Use a single vertex-colour
// buffer for bodywork, panoramic glass, lamp trim, pillars, inlets and skirts.
class Shell {
  vertices: number[] = [];
  colors: number[] = [];
  face(a: Point, b: Point, c: Point, d: Point, paint: string) {
    const rgb = new THREE.Color(paint);
    for (const p of [a,b,c,a,c,d]) {
      this.vertices.push(...p);
      this.colors.push(rgb.r, rgb.g, rgb.b);
    }
  }
  mesh() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, vertexColors: true, metalness: .36, roughness: .29,
    }));
  }
}
const black = '#151a23', chrome = '#b8c5d4', glass = '#243b50';
export function electricVehicle(name: Electric, detailed=false) {
  const {length, width, height, axle, radius, color} = fleet[name];
  const truck = name === 'Cybertruck', cab = name === 'Cybercab';
  const car = new THREE.Group();
  car.name = name;
  const shell = new Shell(), windows=new Shell(), head=new Shell(), tail=new Shell();
  const h = length / 2, base = truck ? .32 : .175;
  const w = width / 2;
  // z ratio (rear to front), shoulder elevation, roof elevation, silhouette width.
  const profile = cab
    ? [[-1,.48,.48,.77],[-.962,.61,.61,.92],[-.8,.64,.64,.985],[-.51,.68,.86,1],[-.18,.67,1,.98],[.04,.65,.998,.98],[.24,.61,.92,.99],[.53,.57,.59,1],[.75,.54,.55,.99],[.95,.44,.44,.88],[1,.34,.34,.74]]
    : truck
    ? [[-1,.68,.68,.96],[-.85,.70,.70,1],[-.44,.77,.78,1],[-.1,.81,.95,1],[.07,.82,1,1],[.74,.64,.65,1],[1,.56,.56,.98]]
    : [[-1,.57,.57,.82],[-.955,.655,.655,.95],[-.75,.693,.70,1],[-.45,.67,.907,1],[-.21,.643,.99,.99],[0,.63,1,.98],[.19,.62,.96,.98],[.54,.586,.59,1],[.79,.55,.557,.98],[.96,.48,.48,.87],[1,.4,.4,.78]];
  const stations = new Set(profile.map(p => p[0] * h));
  for (const side of [-1,1]) {
    const arch = radius + .045;
    for (let i = 0; i <= 14; i++) stations.add(side * axle + arch * Math.cos(i * Math.PI / 14));
    stations.add(side * axle + arch + .022);
    stations.add(side * axle - arch - .022);
  }
  if (detailed) for(let i=-24;i<=24;i++)stations.add(h*i/24);
  function section(z: number) {
    const t = z / h;
    const i = Math.max(1, profile.findIndex(p => p[0] >= t - .00001));
    const a = profile[i-1], b = profile[i];
    const mix = (j: number) => THREE.MathUtils.lerp(a[j], b[j], (t-a[0]) / (b[0]-a[0]));
    const shoulder = mix(1) * height;
    const top = mix(2) * height;
    const x = mix(3) * w;
    const opening = (radius+.045)**2 - (Math.abs(z) - axle)**2;
    const lower = opening < -1e-6 ? base : radius + Math.sqrt(Math.max(0, opening));
    const upper = Math.max(shoulder, lower + .015);
    const roof = Math.max(top, upper + .012);
    const glassWidth = x * (.97 - Math.max(0, roof - upper) * .34);
    const point = (n: number, y: number): Point => [n, y, z];
    const line = [
      point(.93*x,lower), point(x,lower+.038), point(x,upper*.77+lower*.23),
      point(.985*x,upper-.028), point(.955*x,upper), point(glassWidth,roof-.015),
      point(glassWidth*.88,roof), point(0,roof+.008),
    ];
    return [...line,...line.slice(0,7).reverse().map(([x,y,z]): Point => [-x,y,z])];
  }
  const slices = [...stations].sort((a,b) => a-b).map(section);
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i-1], b = slices[i];
    const z = (a[0][2] + b[0][2]) / (2*h);
    const canopy = z > (truck ? -.44 : -.75) && z < (truck ? .74 : .54);
    const panel = [black, color, color, color, canopy ? glass : color, color, canopy ? '#172838' : color];
    for (let j = 0; j < a.length-1; j++) {
      const paint=panel[Math.min(j,13-j)];
      const part=detailed && (paint===glass || paint==='#172838') ? windows : shell;
      part.face(a[j],b[j],b[j+1],a[j+1],paint);
    }
    shell.face(a[0],b[0],b[14],a[14],black);
  }
  for (const end of [slices[0],slices[slices.length-1]]) {
    for (let i=0; i<7; i++) shell.face(end[i], end[i+1], end[13-i], end[14-i], i < 1 ? black : color);
  }
  // Wraparound light signatures, rocker inserts and black lower diffuser.
  for (const side of [-1,1]) {
    const z = side * (h + .009);
    const fx = (side > 0 ? .75 : .8) * w;
    const y = (side > 0 ? .4 : .57)*height;
    const strip = (x: number, y: number, depth: number, tint: string) => shell.face(
      [-x,y,z],[x,y,z],[x,y+depth,z],[-x,y+depth,z],tint);
    strip(fx,y-.1,.083,black);
    if (detailed) {
      const lamps=side<0?tail:head;
      const u=fx*.96, d=z+side*.004;
      lamps.face([-u,y-.073,d],[u,y-.073,d],[u,y-.039,d],[-u,y-.039,d],side<0?'#ff343f':'#efffff');
    } else strip(fx*.96,y-.073,.034,side < 0 ? '#ff343f' : '#efffff');
    strip(fx*.83,base+.046,.073,black);
    if (side < 0) strip(.205,base+.115,.107,'#c4cdd2');
    const x = side*(w+.008);
    shell.face([x,base,-.87],[x,base,.87],[x,base+.042,.87],[x,base+.042,-.87],black);
    if (!cab) {
      const pillar = section(-.065*h);
      const [,a,b] = pillar.slice(3,6);
      const dx = side * .012;
      shell.face([a[0]*side+dx,a[1],a[2]], [b[0]*side+dx,b[1],b[2]],
        [b[0]*side+dx,b[1],b[2]+.07], [a[0]*side+dx,a[1],a[2]+.07],black);
      for (const offset of [-.77,.12]) shell.face([x,.566*height,offset],[x,.58*height,offset],
        [x,.58*height,offset+.17],[x,.566*height,offset+.17],chrome);
    }
  }
  if (detailed) {
    // Match the glass edges and shut lines to the actual body cross-sections.
    for (const sign of [-1,1]) {
      const sidePoint=(z:number,i:number):Point=>{
        const [x,y]=section(z)[i];
        return [sign*(x+.006),y,z];
      };
      for (const z of [-.42*h,-.065*h,.4*h]) {
        for(let i=1;i<4;i++) shell.face(sidePoint(z,i),sidePoint(z+.009,i),
          sidePoint(z+.009,i+1),sidePoint(z,i+1),'#361f2a');
      }
      for (let i=1;i<slices.length;i++) {
        const a=slices[i-1][0][2], b=slices[i][0][2];
        if(a<-.68*h || b>.54*h)continue;
        const edge=(z:number,dy:number):Point=>{
          const [x,y]=sidePoint(z,4);
          return [x,y+dy,z];
        };
        shell.face(edge(a,-.016),edge(a,0),edge(b,0),edge(b,-.016),chrome);
      }
      const x=sign*w, y=height*.635, z=.31*h;
      shell.face([x*.93,y-.03,z],[x*1.16,y+.03,z],[x*1.16,y+.06,z],[x*.93,y+.025,z],black);
      const l=x*1.065, r=x*1.26;
      shell.face([l,y+.01,z-.06],[r,y+.033,z-.06],[r,y+.112,z-.06],[l,y+.132,z-.06],glass);
      shell.face([l,y+.01,z-.06],[r,y+.033,z-.06],[r,y+.075,z+.061],[l,y+.05,z+.077],black);
      shell.face([l,y+.132,z-.06],[r,y+.112,z-.06],[r,y+.075,z+.061],[l,y+.05,z+.077],color);
      shell.face([r,y+.033,z-.06],[r,y+.112,z-.06],[r,y+.075,z+.061],[r,y+.075,z+.061],black);
      // Swept shoulder lights and separate rear brake circuits.
      const lamp=(u:number,v:number,d:number):Point=>[sign*w*u,v*height,h*d];
      if(!truck){
        head.face(lamp(.45,.474,.969),lamp(.77,.466,.969),lamp(.91,.527,.863),lamp(.72,.51,.901),'#efffff');
        tail.face(lamp(.42,.6,-.991),lamp(.88,.6,-.991),lamp(.925,.641,-.971),lamp(.58,.634,-.971),'#ff2430');
      }
      for(let k=0;k<4;k++){
        const a=.29+k*.105;
        shell.face(lamp(a,.19,-1.006),lamp(a+.036,.19,-1.006),lamp(a+.036,.274,-1.006),lamp(a,.274,-1.006),black);
      }
    }
    const rear=-h-.016;
    shell.face([-.29,.36,rear],[.29,.36,rear],[.29,.524,rear],[-.29,.524,rear],black);
    shell.face([-.26,.38,rear-.004],[.26,.38,rear-.004],[.26,.505,rear-.004],[-.26,.505,rear-.004],'#ebdfbf');
    for(let n=-3;n<=3;n++){
      const x=n*.058;
      shell.face([x-.018,.404,rear-.006],[x+.018,.404,rear-.006],[x+.018,.48,rear-.006],[x-.018,.48,rear-.006],black);
    }
    const panes=windows.mesh();
    panes.material.metalness=.62;
    panes.material.roughness=.12;
    panes.material.envMapIntensity=1.4;
    car.add(panes);
    for (const [part,id,tint] of [[tail,'stop-lamps','#ff0614'],[head,'running-lamps','#d8faff']] as const) {
      const lamp=part.mesh();
      lamp.name=id;
      lamp.material.emissive.set(tint);
      lamp.material.emissiveIntensity=1.15;
      car.add(lamp);
    }
  }
  const body=shell.mesh();
  body.name='coachwork';
  body.castShadow=body.receiveShadow=true;
  if (cab) {
    body.material.metalness=.64;
    body.material.roughness=.23;
    body.material.envMapIntensity=1.45;
  }
  car.add(body);

  // Merge the tyre, machined rim and radial spokes into one mesh per wheel.
  const wheel = new Shell();
  const p = (r: number, theta: number, x: number): Point => [x,r*radius*Math.sin(theta),r*radius*Math.cos(theta)];
  for (let i=0;i<32;i++) {
    const a=i*Math.PI/16, b=a+Math.PI/16;
    wheel.face(p(1,a,-.127),p(1,b,-.127),p(1,b,.1),p(1,a,.1),black);
    wheel.face(p(1,a,.10),p(1,b,.10),p(.78,b,.136),p(.78,a,.136),'#27282e');
    wheel.face(p(.78,a,.136),p(.78,b,.136),p(.71,b,.136),p(.71,a,.136),chrome);
    wheel.face(p(.71,a,.136),p(.71,b,.136),p(.17,b,.14),p(.17,a,.14),cab?'#392b23':'#141720');
    if (i%4 === 0) wheel.face(p(.74,a,.14),p(.74,b,.14),p(.12,b+.43,.151),p(.12,a+.1,.151),cab?color:chrome);
    wheel.face(p(.18,a,.153),p(.18,b,.153),p(0,b,.153),p(0,a,.153),black);
  }
  const tyre = wheel.mesh();
  for (const dx of [-1,1]) for (const dz of [-1,1]) {
    const id = (dz === 1 ? 'f' : 'r') + (dx === 1 ? 'l' : 'r');
    const swivel = new THREE.Group();
    swivel.name = 'steer-' + id;
    swivel.position.set(dx*(w-.116), radius, dz*axle);
    const rim = tyre.clone();
    rim.castShadow=detailed;
    rim.name = 'wheel-' + id;
    rim.scale.x = dx;
    swivel.add(rim);
    car.add(swivel);
  }
  if (cab) {
    const door = new Shell();
    door.face([0,0,0],[-.025,0,-1.45],[-.025,.56,-1.40],[.01,.55,0],color);
    door.face([.01,.55,0],[-.025,.56,-1.4],[.145,.88,-.98],[.17,1.02,-.47],glass);
    const panel = door.mesh();
    panel.name = 'door';
    panel.position.set(-w-.004,.27,.725);
    panel.visible = false;
    car.add(panel);
  }
  return car;
}

// Keep a pristine copy only after a first hit. The paint, glass and lamps
// share a deformation field, while the wheel and steering pivots stay rigid.
const original = new WeakMap<THREE.BufferGeometry, { xyz:Float32Array; rgb:Float32Array }>();
export function dentPanel(car:THREE.Group, point:THREE.Vector3, severity:number) {
  const spec=fleet[car.name as Electric];
  if (!spec) return crushBodywork(car,point,severity);
  const x=THREE.MathUtils.clamp(point.x,-spec.width/2,spec.width/2);
  const z=THREE.MathUtils.clamp(point.z,-spec.length/2,spec.length/2);
  const y=THREE.MathUtils.clamp(point.y,.36,.85);
  const side=Math.abs(x/spec.width)>Math.abs(z/spec.length);
  const strength=.065+.28*severity;
  for(const panel of car.children) {
    if(!(panel instanceof THREE.Mesh)) continue;
    const geo=panel.geometry, p=geo.attributes.position, c=geo.attributes.color;
    if(!c)continue;
    if(!original.has(geo)) original.set(geo,{xyz:p.array.slice(),rgb:c.array.slice()});
    const rest=original.get(geo)!;
    for(let i=0;i<p.count;i++){
      const a=rest.xyz[3*i],b=rest.xyz[3*i+1],d=rest.xyz[3*i+2];
      const weight=Math.max(0,1-((a-x)**2+(d-z)**2+1.3*(b-y)**2)/1.7)**2;
      if(!weight) continue;
      const fold=Math.cos(19*b+13*d+6*a);
      const push=weight*strength*(1+.22*fold);
      const axis=side?0:2;
      const shift=-Math.sign(side?x:z)*push;
      const base=rest.xyz[3*i+axis];
      const bound=axis===0?.16:.35;
      p.array[3*i+axis]=THREE.MathUtils.clamp(p.array[3*i+axis]+shift,base-bound,base+bound);
      p.setY(i,THREE.MathUtils.clamp(p.getY(i)+push*fold*.23,b-.09,b+.09));
      const scuff=weight*(.65+.34*fold);
      for(let j=0;j<3;j++)c.array[i*3+j]=THREE.MathUtils.lerp(c.array[i*3+j],.062,scuff);
    }
    p.needsUpdate=c.needsUpdate=true;
    geo.computeVertexNormals();
  }
}

export function restorePanels(car:THREE.Group) {
  resetBodywork(car);
  for(const panel of car.children) {
    if(!(panel instanceof THREE.Mesh)) continue;
    const geo=panel.geometry, rest=original.get(geo);
    if(!rest)continue;
    geo.attributes.position.array.set(rest.xyz);
    geo.attributes.color.array.set(rest.rgb);
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;
    geo.computeVertexNormals();
    original.delete(geo);
  }
}
