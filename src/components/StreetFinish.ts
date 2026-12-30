import * as THREE from 'three';
import { nightGlow } from '../game/actorLighting';

// Ray-box intersections in the local coordinates of each instanced pane.
// A single material supplies recessed rooms without modeling every interior.
export function shopWindows(){
  const glass=new THREE.MeshStandardMaterial({metalness:.32,roughness:.21});
  glass.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 windowRay; varying vec3 pane; varying float unitId;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      mat4 frame=modelMatrix*instanceMatrix;
      vec3 ray=(frame*vec4(position,1.)).xyz-cameraPosition;
      windowRay=vec3(dot(ray,normalize(frame[0].xyz)), dot(ray,normalize(frame[1].xyz)),dot(ray,normalize(frame[2].xyz)));
      // Front and rear panels are thin on X. End-wall glazing is thin on Z.
      bool front=length(frame[0].xyz)<length(frame[2].xyz);
      pane=front?position.zyx:position;
      if(front)windowRay=windowRay.zyx;
      unitId=fract(sin(dot(frame[3].xy+frame[3].zz,vec2(11.7,21.8)))*3571.);
    `);
    shader.uniforms.uWindowNight=nightGlow;
    shader.fragmentShader='uniform float uWindowNight; varying vec3 windowRay; varying vec3 pane; varying float unitId;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      vec3 dir=normalize(windowRay);
      vec3 v=vec3(dir.xy,-abs(dir.z));
      vec3 start=vec3(pane.xy,.499);
      vec3 hit=(.5-sign(v)*start)/max(abs(v),vec3(.00001));
      vec3 room=start+v*min(hit.x,min(hit.y,hit.z));
      float curtain=smoothstep(.31,.36,abs(pane.x)+unitId*.09);
      float pleat=.6+.4*cos(130.*pane.x);
      float shade=.26+.38*step(.495,abs(room.x))+.26*step(.495,abs(room.y));
      float lamp=exp(-9.*length(room.xy-vec2(unitId*.42-.21,.21)));
      float warm=step(.32,unitId);
      vec3 light=mix(vec3(.04,.13,.18),vec3(1.,.53,.21),warm);
      vec3 inside=light*(shade*.34+lamp*1.75);
      // Recessed sill, varied blind heights and horizontal slats.
      float blind=smoothstep(.01,.025,pane.y-.44+unitId*unitId*.52);
      float slat=.5+.5*cos(102.*pane.y);
      inside*=.55+.45*smoothstep(-.5,-.34,room.y);
      inside=mix(inside,light*(.11+pleat*.14),curtain);
      inside=mix(inside,light*(.12+.13*slat),blind);
      float edge=smoothstep(.0,.06,.5-max(abs(pane.x),abs(pane.y)));
      float clear=pow(abs(dir.z),.6)*edge;
      totalEmissiveRadiance+=inside*clear*mix(.32,1.,uWindowNight);
      diffuseColor.rgb*=.25+.55*edge;
    `);
  };
  return glass;
}

type Footprint={position:number[],size:number[]};
export function groundShadows(beds:Footprint[],faces:Footprint[]){
  const shapes=[...beds.map(({position:[x,y,z],size:[w]})=>[x,y-.27,z,w*2.45,w*2.45]),
    ...faces.map(({position:[x,y,z],size:[d,h,w]})=>[x-Math.sign(x)*d*.5,y-h*.5+.03,z,10,w*1.38])];
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){ p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 p;
      void main(){
        float f=1.-smoothstep(.18,1.,length(p));
        gl_FragColor=vec4(.076,.044,.14,.51*f*f);
      }`,
  });
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,shapes.length);
  const o=new THREE.Object3D();
  shapes.forEach(([x,y,z,w,d],i)=>{
    o.position.set(x,y,z);o.rotation.x=-Math.PI/2;o.scale.set(w,d,1);
    o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
  });
  return mesh;
}

// Keep the actual shop interiors visible from either side of a closed pane.
// FrontSide on a box draws just the nearest sheet, avoiding doubled tint.
export function displayGlass(){
  const material=new THREE.MeshStandardMaterial({
    transparent:true,depthWrite:false,roughness:.19,metalness:.14,opacity:.23
  });
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float vHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vHeight=position.y+.5;
    `);
    shader.fragmentShader='varying float vHeight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=1.-abs(dot(normal,normalize(vViewPosition)));
      float band=1.-smoothstep(.002,.006,abs(abs(vHeight-.385)-.013));
      diffuseColor.a+=.41*rim*rim+.54*band;
      outgoingLight+=vec3(.095,.15,.18)*(.35+rim)+vec3(.68,.51,.30)*band;
      #include <opaque_fragment>
    `);
  };
  return material;
}
