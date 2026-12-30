import * as T from 'three';

type Panel = {
  mesh: T.Mesh;
  original: T.BufferGeometry;
  local: T.Matrix4;
  inverse: T.Matrix4;
  bounds: T.Box3;
};
const bodies = new WeakMap<T.Group, { panels: Panel[]; hits: T.Vector4[]; count: {value:number}; width: number; length: number }>();

// High-poly imports keep two independent impact zones per face on the GPU. Baking these matrices
// at load avoids reprocessing hundreds of thousands of vertices on impact.
function installPanelShader(panel: Panel, hits: T.Vector4[], count: {value:number}) {
  const {mesh, local, inverse} = panel;
  function patch(material: T.Material, depth = false) {
    material.customProgramCacheKey = () => 'bodywork-v2';
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        panelToCar: { value: local }, carToPanel: { value: inverse },
        panelHits: { value: hits }, panelCount: count,
      });
      shader.vertexShader = `
        uniform mat4 panelToCar, carToPanel;
        uniform vec4 panelHits[8];
        uniform int panelCount;
        varying float abrasion; varying vec3 shellPoint;
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        abrasion = 0.;
        shellPoint = vec3(0.);
        if (panelCount > 0) {
          vec3 base = (panelToCar * vec4(transformed,1.)).xyz;
          shellPoint = base;
          vec3 offset = vec3(0.);
          int remaining=panelCount;
          for(int i=0; i<8; ++i) {
            if(remaining==0) break;
            vec4 hit = panelHits[i];
            if (hit.w <= 0.) continue;
            remaining--;
            vec3 diff = base-hit.xyz;
            float radius = .76 + .76*hit.w;
            float weight = max(0.,1.-dot(diff,diff)/(radius*radius));
            if (weight <= 0.) continue;
            float fold = sin(((i%4)<2 ? diff.x : diff.z)*6.2 + base.y*3.5 + .35);
            float push = weight*weight*(.07+.31*hit.w);
            float crush = push*(1.+.09*fold);
            if((i%4)<2) offset.z -= sign(hit.z)*crush;
            else offset.x -= sign(hit.x)*min(.21,crush);
            offset.y += push*(.10+.14*fold);
            abrasion = max(abrasion,weight*weight*(.25+.65*hit.w)*(.85+.15*fold));
          }
          offset=clamp(offset,vec3(-.21,-.08,-.52),vec3(.21,.16,.52));
          transformed += mat3(carToPanel)*offset;
        }
      `);
      if (!depth) {
        shader.fragmentShader = `
          varying float abrasion;
          varying vec3 shellPoint;
          float chipHash(vec2 p){
            vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
            q+=dot(q,q.yzx+33.33);
            return fract((q.x+q.y)*q.z);
          }
          float chipNoise(vec2 p){
            vec2 cell=floor(p),f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(chipHash(cell),chipHash(cell+vec2(1.,0.)),f.x),
                       mix(chipHash(cell+vec2(0.,1.)),chipHash(cell+vec2(1.)),f.x),f.y);
          }
        ` + shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', `
            #include <roughnessmap_fragment>
            // Anchor the finish to the undeformed chassis so scratches stay
            // in place when suspension, camera or panel transforms change.
            if(abrasion>.045){
              vec2 p=vec2(shellPoint.x+.63*shellPoint.z,
                          shellPoint.y-.38*shellPoint.z+.07*shellPoint.x);
              float patchiness=chipNoise(p*8.);
              p.y+=.017*patchiness;
              float streak=chipNoise(p*vec2(6.,147.));
              float fleck=chipHash(floor(p*vec2(95.,235.)));
              float exposed=.46*patchiness+.38*streak+.16*fleck+.37*abrasion;
              float bare=smoothstep(.72,.93,exposed)*smoothstep(.11,.41,abrasion);
              vec3 primer=mix(vec3(.046,.035,.032),vec3(.39,.36,.32),bare);
              float worn=clamp(.86*abrasion+bare,0.,1.);
              roughnessFactor=mix(roughnessFactor,.86-.39*bare,worn);
              diffuseColor.rgb=mix(diffuseColor.rgb,primer,worn);
            }
          `)
          .replace('#include <normal_fragment_maps>', `
            #include <normal_fragment_maps>
            vec3 face = cross(dFdx(vViewPosition), dFdy(vViewPosition));
            if (abrasion > .001 && dot(face,face) > 0.) {
              face = normalize(face);
              normal = normalize(mix(normal, face, min(1.,abrasion*3.)));
            }
          `);
      }
    };
  }
  // Isolate wheel and trim materials even when the glTF shares them.
  function isolate(material: T.Material) {
    const copy = material.clone();
    patch(copy);
    return copy;
  }
  mesh.material = Array.isArray(mesh.material) ? mesh.material.map(isolate) : isolate(mesh.material);
  mesh.customDepthMaterial = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  patch(mesh.customDepthMaterial,true);
}

// Register in the resting pose. All bounds and hits are
// in metres in the wrapper's frame, including the reversed Ferrari model.
export function registerBodywork(wrapper: T.Group) {
  const panels: Panel[] = [];
  const bounds = new T.Box3();
  wrapper.updateWorldMatrix(true,true);
  const inverseRoot = wrapper.matrixWorld.clone().invert();
  wrapper.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const original = node.geometry;
    if (!original.boundingBox) original.computeBoundingBox();
    const local = new T.Matrix4().multiplyMatrices(inverseRoot,node.matrixWorld);
    const box = original.boundingBox!.clone().applyMatrix4(local);
    bounds.union(box);
    for (let part: T.Object3D | null = node; part && part !== wrapper; part = part.parent) {
      if (/^(wheel|steer|tyre|tire|rim|caliper|brake_disc)/i.test(part.name)) return;
    }
    panels.push({mesh:node,original,local,inverse:local.clone().invert(),bounds:box});
  });
  const size = bounds.getSize(new T.Vector3());
  const footprint = { width:size.x, length:size.z };
  const dense = panels.reduce((n,p)=>n+p.original.attributes.position.count,0) > 50000;
  const hits = dense ? Array.from({length:8},()=>new T.Vector4(0,0,0,0)) : [];
  const count = {value:0};
  if (dense) for (const panel of panels) installPanelShader(panel,hits,count);
  bodies.set(wrapper,{panels,hits,count,...footprint});
  return footprint;
}

export function crushBodywork(wrapper:T.Group, hit:T.Vector3, severity:number) {
  const body = bodies.get(wrapper);
  if (!body) return;
  const {panels,width,length} = body;
  const center = hit.clone();
  center.y = T.MathUtils.clamp(center.y,.36,.72);
  const side = Math.abs(center.x)/width > Math.abs(center.z)/length;
  const axis = side ? 'x' : 'z';
  const sign = Math.sign(center[axis]) || 1;
  if (body.hits.length) {
    const face=(side ? 2 : 0)+(sign > 0 ? 1 : 0);
    const first=body.hits[face], second=body.hits[face+4];
    // Local hits deepen a crease. A remote hit must not move the old dent
    // or inherit its severity. Retain the strongest two separated contacts.
    const distance=(slot:T.Vector4)=>slot.w
      ? (slot.x-center.x)**2+(slot.y-center.y)**2+(slot.z-center.z)**2 : Infinity;
    const a=distance(first),b=distance(second);
    const strength=T.MathUtils.clamp(severity,.01,1);
    if(Math.min(a,b)<.52**2){
      const nearest=a<=b?first:second;
      nearest.w=Math.min(1,nearest.w+strength);
    }else{
      const slot=first.w<=second.w?first:second;
      if(strength<slot.w)return;
      if(!slot.w)body.count.value++;
      slot.set(center.x,center.y,center.z,strength);
    }
    return;
  }
  const radius = .76 + severity*.76;
  const rest = new T.Vector3(), current = new T.Vector3();
  for (const {mesh,original,local,inverse,bounds} of panels) {
    if (bounds.distanceToPoint(center) >= radius) continue;
    const source = original.attributes.position;
    // Don't clone a panel just because the hit overlaps its bounding box.
    let delta: T.BufferGeometry | undefined;
    for (let i=0; i<source.count; i++) {
      rest.fromBufferAttribute(source,i).applyMatrix4(local);
      const falloff = 1-rest.distanceToSquared(center)/(radius*radius);
      if (falloff <= 0) continue;
      if (!delta) delta = mesh.geometry === original ? original.clone() : mesh.geometry as T.BufferGeometry;
      const p = delta.attributes.position, c = delta.attributes.color;
      // A broad buckle across neighbouring panels avoids sawtooth creases
      // on high-density bodywork and keeps duplicated seam vertices together.
      const lateral = side ? rest.z-center.z : rest.x-center.x;
      const fold = Math.sin(lateral*6.2 + rest.y*3.5 + .35);
      const push = falloff*falloff*(.07+.31*severity);
      current.fromBufferAttribute(p,i).applyMatrix4(local);
      const depth = (rest[axis]-current[axis])*sign + push*(1+.09*fold);
      current[axis] = rest[axis]-sign*Math.min(side ? .21 : .52,depth);
      current.y = T.MathUtils.clamp(current.y+push*(.10+.14*fold),rest.y-.08,rest.y+.16);
      current.applyMatrix4(inverse);
      p.setXYZ(i,current.x,current.y,current.z);
      if (c) {
        const shade = 1 - falloff*falloff*(.48+.29*fold);
        c.setXYZ(i,c.getX(i)*shade,c.getY(i)*shade,c.getZ(i)*shade);
      }
    }
    if (!delta) continue;
    mesh.geometry = delta;
    delta.attributes.position.needsUpdate = true;
    if (delta.attributes.color) delta.attributes.color.needsUpdate = true;
    delta.computeVertexNormals();
    delta.computeBoundingBox();
    delta.computeBoundingSphere();
  }
}

export function resetBodywork(wrapper:T.Group) {
  const body = bodies.get(wrapper);
  if (!body) return;
  if (body.hits.length) {
    body.count.value = 0;
    for (const hit of body.hits) hit.w = 0;
    return;
  }
  for (const {mesh,original} of body.panels) {
    if (mesh.geometry === original) continue;
    mesh.geometry.dispose();
    mesh.geometry = original;
  }
}
