import { Vector4, type MeshStandardMaterial } from 'three';

// The deck and water share a world-space beam. Direction magnitude carries
// the lamp brightness so an unpowered craft needs no extra shader variant.
export const skiLamp={value:new Vector4(0,0,0,0)};
export const lensPower={value:0};
export function aimSkiLamp(x:number,z:number,yaw:number,night:number,hp:number,active:boolean,clearance=0) {
  lensPower.value=active && hp>0 ? night*(.45+.55*Math.min(1,hp/100)) : 0;
  const power=lensPower.value*Math.max(0,Math.min(1,(2.3-clearance)/1.3));
  skiLamp.value.set(x,z,Math.sin(yaw)*power,Math.cos(yaw)*power);
}

export const beamGLSL=`
uniform vec4 uSkiLamp;
float skiBeam(vec2 p){
  vec2 delta=p-uSkiLamp.xy;
  float power=length(uSkiLamp.zw);
  if(power<.005 || dot(delta,delta)>400.)return 0.;
  vec2 f=uSkiLamp.zw/power;
  float d=dot(delta,f);
  float side=abs(dot(delta,vec2(f.y,-f.x)));
  float width=.48+.205*max(0.,d);
  return power*smoothstep(1.1,3.4,d)*(1.-smoothstep(5.,19.,d))*
    (1.-smoothstep(.15,1.,side/width));
}
`;

export function lightSlipway(material:MeshStandardMaterial) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.uSkiLamp=skiLamp;
    shader.vertexShader='varying vec2 vSlip;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSlip=(modelMatrix*vec4(transformed,1.)).xz;
    `);
    shader.fragmentShader=beamGLSL+'varying vec2 vSlip;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=skiBeam(vSlip)*vec3(.65,.92,1.)*(.12+diffuseColor.rgb*1.75);
    `);
  };
  return material;
}

export const lightManta: MeshStandardMaterial['onBeforeCompile']=shader=>{
  shader.uniforms.uLensPower=lensPower;
  shader.vertexShader='attribute float lens; attribute vec2 finish; varying vec2 vFinish; varying float vLens;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vLens=lens; vFinish=finish;
  `);
  shader.fragmentShader='uniform float uLensPower; varying vec2 vFinish; varying float vLens;\n'+shader.fragmentShader
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(vFinish.x+roughnessFactor-.34,.18,1.);
    `)
    .replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor=vFinish.y;
    `)
    .replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance+=vLens*uLensPower*3.5*vColor.rgb;
  `);
};
