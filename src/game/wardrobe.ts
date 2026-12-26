import { Color, type MeshStandardMaterial } from 'three';

// Detailed residents have a single textured mesh. Restrict the dye to
// cool or neutral fabric in the torso band of their unit-height bind pose.
export function dressResident(material:MeshStandardMaterial, color:string) {
  const previous=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  const dye=new Color(color);
  material.customProgramCacheKey=()=>key+'-resident-fabric-v1';
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.uFabric={value:dye};
    shader.vertexShader='varying float vCoat;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vCoat=smoothstep(.49,.55,position.y)*(1.-smoothstep(.76,.81,position.y));
    `);
    shader.fragmentShader='uniform vec3 uFabric; varying float vCoat;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 cloth=diffuseColor.rgb;
      float value=max(cloth.r,max(cloth.g,cloth.b));
      float cool=1.-smoothstep(.015,.19,(cloth.r-cloth.b)/max(.005,value));
      float mask=vCoat*cool*(1.-smoothstep(.27,.60,value))*smoothstep(.002,.012,value);
      vec3 tinted=uFabric*(.115+2.95*value)+cloth*.22;
      diffuseColor.rgb=mix(cloth,tinted,.74*mask);
    `);
  };
  material.needsUpdate=true;
}
