import { BufferAttribute, Color, Mesh, MeshStandardMaterial, type Object3D } from 'three';

// Source palettes are sRGB IDs, shared by the GLBs. Preserve each part's
// material boundaries and bake the finish selector into the existing geometry.
const walnut = new Set([0x6e423a,0x98764e,0xa0454b]);
const finishes = new Map([
  [0x4f6284,0x28343b],[0x95a0b5,0x4a5153],[0x27372e,0x222725],
  [0x45495d,0x30383d],[0xc6ab55,0x977849],[0xd9dbe0,0x869295],
  [0x7f8da3,0x38434a],[0x518cb6,0x555e62],[0x6334ad,0x20272b],
  [0x6e423a,0x75422a],[0xa0454b,0x472718],[0x98764e,0x865233],
  [0x8c3b24,0x6b3925],[0x7a3320,0x43291f],[0x5deaff,0x4dafa5],
]);

function finishShader(shader: Parameters<MeshStandardMaterial['onBeforeCompile']>[0]) {
  shader.vertexShader = 'attribute float stock; varying vec4 vFinish;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n vFinish=vec4(position,stock);');
  shader.fragmentShader = 'varying vec4 vFinish;\n'+shader.fragmentShader.replace(
    '#include <color_fragment>', `#include <color_fragment>
    vec3 p=vFinish.xyz;
    float grain=0.;
    if(vFinish.w>.5){
      float rings=length(p.xy+vec2(.019,.123)+.005*sin(37.*p.zx))*950.;
      grain=.12*sin(rings)+.06*sin(2.7*rings+.7*sin(80.*p.z));
    }else{
      grain=.055*sin(1350.*p.y+30.*p.x+sin(52.*p.z));
    }
    diffuseColor.rgb*=1.+grain*(1.-smoothstep(.0006,.004,length(fwidth(p))));`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    if(vFinish.w>.5){metalnessFactor=0.; roughnessFactor=.55;}`);
}

export function finishWeapon(model:Object3D) {
  model.traverse(mesh=>{
    if(!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) return;
    const {geometry,material}=mesh;
    const colors=geometry.attributes.color;
    if(!colors || geometry.hasAttribute('stock')) return;
    const tint=new Color(),stock=new Float32Array(colors.count);
    for(let i=0;i<colors.count;i++){
      const id=tint.fromBufferAttribute(colors,i).getHex();
      stock[i]=walnut.has(id)?1:0;
      tint.setHex(finishes.get(id)??id);
      colors.setXYZ(i,tint.r,tint.g,tint.b);
    }
    geometry.setAttribute('stock',new BufferAttribute(stock,1));
    if(material.name==='crystal') return;
    const polymer=material.name==='matte';
    material.metalness=polymer?.06:.59;
    material.roughness=polymer?.71:.37;
    material.onBeforeCompile=finishShader;
  });
}
