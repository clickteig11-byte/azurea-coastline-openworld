import type {MeshStandardMaterial,Texture} from 'three';

type Compile=MeshStandardMaterial['onBeforeCompile'];

// A second, metre-scaled scan keeps the aggregate small regardless of boulevard
// length. Keep painted markings and deep tar seams at their original scale.
export function roadFinish(weather:Compile,aggregate:Texture):Compile{
  return function(this:MeshStandardMaterial,shader,renderer){
    weather.call(this,shader,renderer);
    shader.uniforms.uAggregate={value:aggregate};
    shader.fragmentShader='uniform sampler2D uAggregate;\n'+shader.fragmentShader
    .replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 road=vPavement;
      vec2 fineUV=mat2(.8,.6,-.6,.8)*road*.32;
      float stone=texture2D(uAggregate,fineUV).g;
      vec3 baseRoad=diffuseColor.rgb;
      float paintMask=smoothstep(.137,.29,max(baseRoad.g,baseRoad.r));
      float tarMask=smoothstep(.012,.048,baseRoad.g);
      float grain=clamp((stone-.083)*4.,-.27,.43);
      vec3 asphalt=mix(vec3(.072,.076,.081),baseRoad,.34)*(.98+grain);
      // Two wheel bands on either side of each lane centre. The small
      // lateral wander avoids ruler-straight stripes on long stretches.
      float side=abs(road.x+.09*sin(road.y*.36)+.15*sin(road.y*.071));
      float line=min(abs(side-5.5),abs(side-11.5));
      float track=1.-smoothstep(.05,.52,abs(line-.81));
      float path=track*(1.-smoothstep(14.,15.,side));
      float edge=smoothstep(13.9,15.4,side)*(1.-smoothstep(15.4,16.,side));
      asphalt*=1.-.135*path-.24*edge;
      diffuseColor.rgb=mix(baseRoad,asphalt,tarMask*(1.-paintMask));
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.065*grain-.065*path,.32,1.);
    `);
  };
}
