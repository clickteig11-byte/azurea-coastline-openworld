import {createStreetSun,streetShader} from '../game/streetSun';
import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';
import {simState} from '../game/store';

const vertexShader = /* glsl */`
varying vec2 vUv;
void main(){
  vUv=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

// Downsample the highlights in scene-linear light. Limiting their energy
// keeps thin white sign lettering readable even against the night sky.
const bright = /* glsl */`
uniform sampler2D image;
uniform vec2 pixel;
varying vec2 vUv;
void main(){
  vec3 sum=vec3(0.);
  for(int i=0;i<4;i++){
    vec2 d=vec2(float(i%2),float(i/2))*2.-1.;
    vec3 c=texture2D(image,vUv+pixel*d).rgb;
    float peak=max(c.r,max(c.g,c.b));
    sum+=min(c,vec3(5.))*smoothstep(1.05,2.8,peak);
  }
  gl_FragColor=vec4(sum*.25,1.);
}`;

const finish = /* glsl */`
varying vec2 vUv;
uniform sampler2D image,depthMap,glow;
uniform vec2 pixel,clipRange;
uniform float focal;
uniform vec3 lightView;
${streetShader}
float viewZ(vec2 uv){
  float n=clipRange.x,f=clipRange.y;
  return n*f/(f-texture2D(depthMap,uv).x*(f-n));
}
// Paired horizons cancel the slope on flat walls. Bound each sample in
// view-space metres so the skyline cannot darken the street behind it.
float horizon(vec2 uv,float z,float r){
  float h=z-viewZ(uv);
  return h*inversesqrt(h*h+r*r)*(1.-smoothstep(.32,1.7,abs(h)));
}
float contacts(){
  float z=viewZ(vUv);
  if(z>100.)return 1.;
  float shadow=0.;
  vec2 dir=vec2(.966,.259);
  for(int i=0;i<8;i++){
    float a=(float(i)+1.)/8.;
    float radius=clamp(focal*.82/z,4.,36.)*(.075+.925*a*a);
    vec2 d=dir*pixel*radius;
    float r=radius*z/focal;
    float h=horizon(vUv+d,z,r)+horizon(vUv-d,z,r);
    shadow+=max(0.,h-.12);
    dir=mat2(.362,.932,-.932,.362)*dir;
  }
  float shade=min(.55,shadow*.115)*(1.-smoothstep(34.,100.,z));
  // Resolve short shadows from feet, tires, railings and street furniture.
  // March toward the actual sun in view space, rejecting off-screen samples.
  if(z<36. && lightView.y>0.04){
    // Keep the sun ray footprint proportional to the framing. A metre
    // of travel skips across entire limbs in close views.
    float reach=mix(.12,1.,smoothstep(.7,5.,z));
    float block=0.;
    vec2 ray=(vUv-.5)/(pixel*focal);
    for(int j=1;j<=8;j++){
      float a=float(j)/8.;
      float travel=(.028+a*a*.96)*reach;
      float depth=z-lightView.z*travel;
      if(depth<.08) break;
      vec2 uv=.5+pixel*focal*(ray*z+lightView.xy*travel)/depth;
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
      float gap=(depth-viewZ(uv))/reach;
      block=max(block,smoothstep(.018,.055,gap)*(1.-smoothstep(.15,.47,gap))*(1.-a*.65));
    }
    shade+=block*.34*(1.-smoothstep(14.,36.,z));
  }
  return 1.-min(.68,shade);
}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
  vec3 c=texture2D(image,vUv).rgb;
  vec3 l=texture2D(image,vUv-vec2(pixel.x,0.)).rgb;
  vec3 r=texture2D(image,vUv+vec2(pixel.x,0.)).rgb;
  vec3 t=texture2D(image,vUv+vec2(0.,pixel.y)).rgb;
  vec3 b=texture2D(image,vUv-vec2(0.,pixel.y)).rgb;
  // Only filter along high-contrast edges.
  float dx=abs(luma(r-l)),dy=abs(luma(t-b));
  vec3 tangent=dx>dy?t+b:l+r;
  c=mix(c,tangent*.5,.38*smoothstep(.12,.5,(dx+dy)/(.2+luma(c))));
  vec3 halo=texture2D(glow,vUv).rgb*.2;
  for(int i=0;i<8;i++){
    float a=float(i)*2.39996;
    vec2 d=vec2(cos(a),sin(a))*pixel*(4.+float(i)*1.9);
    halo+=texture2D(glow,vUv+d).rgb*.1;
  }
  float occlusion=contacts();
  // Recover texture on faces and fabric without sharpening silhouettes.
  vec3 detail=c-(l+r+t+b)*.25;
  float contrast=(dx+dy)/(.12+luma(c));
  c=max(vec3(0.),c+clamp(detail,vec3(-.045),vec3(.045))*.29*(1.-smoothstep(.16,.75,contrast)));
  // Indirect skylight stays cooler than direct sunlight. Preserve some
  // blue bounce at contacts instead of crushing all channels to black.
  c*=mix(vec3(.77,.88,1.),vec3(1.),occlusion)*occlusion;
  float daylight=smoothstep(.11,.65,lightView.y);
  float sunlit=smoothstep(.12,.8,luma(c))*daylight;
  c*=mix(vec3(1.),vec3(1.055,1.012,.95),sunlit);
  float z=viewZ(vUv);
  float shade=streetShade(z);
  c*=mix(vec3(1.),vec3(.39,.48,.62),shade);
  float haze=smoothstep(14.,180.,z)*(1.-smoothstep(clipRange.y*.84,clipRange.y,z));
  vec3 air=mix(vec3(.045,.095,.16),vec3(.48,.65,.82),smoothstep(.02,.55,luma(c)));
  c=mix(c,air,.19*haze);
  c+=halo*.145;
  vec2 q=vUv-.5;
  c*=1.-.36*dot(q,q);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  vec3 rgb=gl_FragColor.rgb;
  float y=luma(rgb);
  rgb=mix(vec3(y),rgb,1.015-.17*smoothstep(.52,1.,y));
  rgb+=vec3(.035,.011,-.021)*y*(1.-y);
  rgb+=rgb*(1.-rgb)*(rgb-.44)*.47;
  rgb+=vec3(-.014,.004,.017)*(1.-y)*smoothstep(.0,.1,y);
  gl_FragColor.rgb=clamp(rgb,0.,1.);
  #include <colorspace_fragment>
}`;

export function createCoastCamera(){
  const street=createStreetSun();
  const size=new THREE.Vector2();
  const sceneColor=new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType)
  });
  const glow=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false});
  const uniforms={
    ...street.uniforms,
    image:{value:sceneColor.texture},depthMap:{value:sceneColor.depthTexture},glow:{value:glow.texture},
    lightView:{value:new THREE.Vector3()},pixel:{value:new THREE.Vector2()},clipRange:{value:new THREE.Vector2()},focal:{value:1}
  };
  const make=(fragmentShader:string)=>new THREE.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false
  });
  const extract=make(bright),output=make(finish);
  const camera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),extract);
  plane.frustumCulled=false;
  const screen=new THREE.Scene();
  screen.add(plane);
  return {
    render(gl:THREE.WebGLRenderer,scene:THREE.Scene,eye:THREE.Camera){
      if(simState.controlSettings.graphics==='Performance'||!(eye instanceof THREE.PerspectiveCamera)||
          !gl.extensions.has('EXT_color_buffer_float')||gl.xr.isPresenting){
        gl.render(scene,eye);
        return;
      }
      gl.getDrawingBufferSize(size);
      const {x:w,y:h}=size;
      if(!w||!h)return;
      sceneColor.setSize(w,h);
      glow.setSize(Math.ceil(w/4),Math.ceil(h/4));
      uniforms.pixel.value.set(1/w,1/h);
      uniforms.clipRange.value.set(eye.near,eye.far);
      uniforms.focal.value=h*.5*eye.projectionMatrix.elements[5];
      const sun=scene.children.find(o=>o instanceof THREE.DirectionalLight && o.castShadow);
      eye.updateMatrixWorld();
      if(sun instanceof THREE.DirectionalLight)
        uniforms.lightView.value.subVectors(sun.position,sun.target.position).transformDirection(eye.matrixWorldInverse);
      street.update(gl,scene,eye,sun instanceof THREE.DirectionalLight?sun:undefined);
      gl.setRenderTarget(sceneColor);
      gl.render(scene,eye);
      gl.setRenderTarget(glow);
      plane.material=extract;
      gl.render(screen,camera);
      gl.setRenderTarget(null);
      plane.material=output;
      gl.render(screen,camera);
    },
    dispose(){
      street.dispose();sceneColor.dispose();glow.dispose();plane.geometry.dispose();extract.dispose();output.dispose();
    }
  };
}

export function CoastCamera(){
  const pass=useMemo(createCoastCamera,[]);
  useEffect(()=>()=>pass.dispose(),[pass]);
  useFrame(({gl,scene,camera})=>pass.render(gl,scene,camera),1);
  return null;
}
