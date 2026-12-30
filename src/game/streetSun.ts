import * as T from 'three';

// Static architecture only. A vehicle or actor rendered into this cache would
// leave a stationary shadow behind when it moves.
const layer=28;
let revision=0;
export function streetCaster(node:T.Object3D){
  node.layers.enable(layer);
  revision++;
}
export function invalidateStreetSun(){revision++;}

export function createStreetSun(){
  const camera=new T.OrthographicCamera(-84,84,84,-84,1,390);
  camera.layers.set(layer);
  const size=1024;
  const depth=new T.DepthTexture(size,size,T.UnsignedIntType);
  depth.minFilter=depth.magFilter=T.LinearFilter;
  depth.compareFunction=T.LessEqualCompare;
  const target=new T.WebGLRenderTarget(size,size,{depthTexture:depth});
  const material=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
  const center=new T.Vector3(),lastDir=new T.Vector3(),dir=new T.Vector3();
  let cached=-1;
  const uniforms={
    streetDepth:{value:null as T.DepthTexture|null},streetMatrix:{value:new T.Matrix4()},streetStrength:{value:0}
  };
  function update(gl:T.WebGLRenderer,scene:T.Scene,eye:T.PerspectiveCamera,sun?:T.DirectionalLight){
    uniforms.streetDepth.value=null;
    uniforms.streetStrength.value=0;
    if(!sun || gl.shadowMap.enabled || eye.position.y>85)return;
    dir.subVectors(sun.position,sun.target.position).normalize();
    if(dir.y<=.055 || sun.intensity<.1)return;
    if(cached!==revision || lastDir.dot(dir)<.99998 || center.distanceToSquared(eye.position)>24*24){
      center.copy(eye.position);
      camera.position.copy(center).addScaledVector(dir,195);
      camera.lookAt(center);
      const old=scene.overrideMaterial,previous=gl.getRenderTarget();
      try{
        scene.overrideMaterial=material;
        gl.setRenderTarget(target);
        gl.render(scene,camera);
      }finally{
        scene.overrideMaterial=old;
        gl.setRenderTarget(previous);
      }
      cached=revision;
      lastDir.copy(dir);
    }
    uniforms.streetDepth.value=depth;
    uniforms.streetStrength.value=T.MathUtils.smoothstep(dir.y,.055,.28)*Math.min(1,sun.intensity/1.7);
    uniforms.streetMatrix.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      .multiply(eye.matrixWorld).multiply(eye.projectionMatrixInverse);
  }
  return {uniforms,update,dispose(){target.dispose();material.dispose();}};
}

export const streetShader=/* glsl */`
uniform highp sampler2DShadow streetDepth;
uniform mat4 streetMatrix;
uniform float streetStrength;
float streetShade(float z){
  if(streetStrength<=0. || z>58.)return 0.;
  vec4 p=streetMatrix*vec4(vec3(vUv,texture2D(depthMap,vUv).x)*2.-1.,1.);
  vec3 uv=p.xyz/p.w*.5+.5;
  uv.z-=.00057;
  vec2 d=vec2(.00063,0.);
  float sun=texture(streetDepth,uv+vec3(d,0.))+texture(streetDepth,uv-vec3(d,0.))
    +texture(streetDepth,uv+vec3(d.yx,0.))+texture(streetDepth,uv-vec3(d.yx,0.));
  return streetStrength*(1.-sun*.25)*(1.-smoothstep(38.,58.,z));
}
`;

const right=new T.Vector3(),up=new T.Vector3();
// Quantize in the two axes of the sun camera. Rounding world X/Z still
// lets the depth grid slide diagonally as the player walks or changes height.
export function snapSunTarget(out:T.Vector3,focus:T.Vector3,sun:T.Vector3,texel:number){
  out.set(focus.x,Math.min(focus.y,28),focus.z);
  right.set(sun.z,0,-sun.x);
  if(right.lengthSq()<1e-8)right.set(1,0,0);
  right.normalize();
  up.crossVectors(sun,right).normalize();
  const x=out.dot(right),y=out.dot(up);
  out.addScaledVector(right,Math.round(x/texel)*texel-x);
  out.addScaledVector(up,Math.round(y/texel)*texel-y);
  return out;
}
