import * as T from 'three';
import { contactSun } from './footContact';

// The same horizontal unit quad carries tyre contacts and a sun-facing
// silhouette. Expand only the sunward projection's bounds, not the tyres.
export function shadeCar(shader:Parameters<T.MeshBasicMaterial['onBeforeCompile']>[0]){
  shader.uniforms.uSun={value:contactSun};
  shader.vertexShader='uniform vec3 uSun; varying vec4 vGround; varying vec2 vFootprint;\n'+
    shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 across=modelMatrix[0].xyz,forward=modelMatrix[2].xyz;
      vec2 size=vec2(length(across),length(forward));
      vec2 shadeDir=-vec2(dot(uSun,across),dot(uSun,forward))/size/max(.46,uSun.y);
      shadeDir*=smoothstep(.08,.31,uSun.y);
      // An affine change keeps UVs continuous across the two triangles.
      vec2 extension=shadeDir*1.47;
      transformed.xz+=(position.xz*abs(extension)+extension*.5)/size;
      vGround=vec4(transformed.xz*size,shadeDir);
      vFootprint=size;`);
  shader.fragmentShader=`
    varying vec4 vGround;
    varying vec2 vFootprint;
    float roundedBody(vec2 p,vec2 halfSize,float penumbra){
      vec2 corner=max(abs(p)-halfSize+.24,vec2(0.));
      return 1.-smoothstep(.24-penumbra,.24+penumbra,length(corner));
    }
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 uvGround=vGround.xy/vFootprint+.5;
      float contact=texture2D(map,uvGround).a;
      float base=contact*step(max(abs(uvGround.x-.5),abs(uvGround.y-.5)),.5);
      vec2 carSize=min(vFootprint*vec2(.39,.424),vec2(.98,2.32));
      float low=roundedBody(vGround.xy-vGround.zw*.61,carSize,.18);
      float high=roundedBody(vGround.xy-vGround.zw*1.19,carSize*vec2(.82,.68),.25);
      float shade=max(low*.49,high*.45)*smoothstep(0.,.18,length(vGround.zw));
      diffuseColor.rgb*=vec3(.015,.024,.048);
      diffuseColor.a*=base+(1.-base)*shade;
    `);
}
