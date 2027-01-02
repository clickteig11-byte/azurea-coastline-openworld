import { Color, Uint8BufferAttribute, SkinnedMesh, Vector4, type MeshStandardMaterial } from 'three';

// Shared with pavement and pier shading. No additional scene lights or passes.
export const nightGlow={value:0};
export const driving={value:0};
export const headlights={value:new Vector4()};
const installed=new WeakSet<MeshStandardMaterial>();

// Evaluate local diffuse fill after skinning so moving limbs cross light pools
// independently. Work in world space to handle scaled and parented rigs.
const lighting=`
varying vec3 vLocalFill;
uniform float uActorNight, uActorDriving;
uniform vec4 uActorCar;
float lamp(vec3 p,vec3 n,vec3 source,float radius){
  vec3 d=source-p;
  float r2=max(.01,dot(d,d));
  float facing=max(0.,dot(n,d)*inversesqrt(r2));
  return (1.-smoothstep(.04,1.,r2/(radius*radius)))*(.19+.81*facing);
}
vec3 localFill(vec3 p,vec3 n){
  vec3 warm=vec3(1.,.68,.37);
  vec3 cool=vec3(.52,.82,1.);
  vec3 lit=vec3(0.);
  if(abs(p.x)<28. && abs(p.z)<200.){
    float side=sign(p.x);
    float z=round((p.z+25.)/60.)*60.-25.;
    if(z>=-85. && z<=35.){
      lit+=warm*lamp(p,n,vec3(side*20.35,6.75,z),5.6)*1.45;
      lit+=cool*lamp(p,n,vec3(side*20.4,5.,z+2.45),3.8)*.9;
    }
    float pole=round((p.z+180.)/28.)*28.-180.;
    if(pole>=-180. && pole<=168. && abs(pole+120.)>=16. && abs(pole)>=17. && abs(pole-80.)>=16.)
      lit+=warm*lamp(p,n,vec3(side*17.85,11.65,pole),11.)*.72;
  }
  if(abs(p.x-112.)<10. && abs(p.z-305.)<32.){
    lit+=warm*lamp(p,n,vec3(115.75,4.1,316.56),5.)*1.52;
    lit+=cool*lamp(p,n,vec3(115.75,3.5,319.2),4.)*.68;
    float row=clamp(round((p.z-290.)*.1),0.,2.);
    lit+=warm*lamp(p,n,vec3(clamp(p.x,107.66,112.34),4.,290.+10.*row),4.9)*1.25;
    float post=clamp(round((p.z-278.2)/10.72),0.,5.);
    float z=278.2+post*10.72;
    if(z<307. || z>319.){
      lit+=warm*lamp(p,n,vec3(107.33,2.29,z),3.65)*.93;
      lit+=warm*lamp(p,n,vec3(112.67,2.29,z),3.65)*.93;
    }
  }
  if(uActorDriving>.5){
    vec2 delta=p.xz-uActorCar.xy;
    float d=dot(delta,uActorCar.zw);
    float off=abs(dot(delta,vec2(uActorCar.w,-uActorCar.z)));
    float beam=(off-.72)/(.62+.17*max(0.,d));
    float facing=max(0.,-dot(n.xz,uActorCar.zw));
    lit+=cool*exp(-beam*beam)*smoothstep(1.65,3.6,d)*(1.-smoothstep(7.,21.,d))*(.15+facing);
  }
  return lit;
}
`;

export function lightActor(material:MeshStandardMaterial){
  if(!material.isMeshStandardMaterial || installed.has(material)) return;
  installed.add(material);
  const previous=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'-local-fill-v2';
  material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.uActorNight=nightGlow;
    shader.uniforms.uActorDriving=driving;
    shader.uniforms.uActorCar=headlights;
    shader.vertexShader=lighting+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vLocalFill=vec3(0.);
      if(dot(mvPosition.xyz,mvPosition.xyz)<3600.){
        vec3 p=(modelMatrix*vec4(transformed,1.)).xyz;
        vec3 n=normalize(transformedNormal * mat3(viewMatrix));
        if(uActorNight>.005) vLocalFill=localFill(p,n)*uActorNight;
        // Sky and apron bounce at the open counter, including in daytime shade.
        if(abs(p.x-115.75)<3. && abs(p.z-316.5)<2.5){
          vLocalFill+=vec3(.90,.72,.54)*lamp(p,n,vec3(115.3,3.24,318.1),3.6);
          vLocalFill+=vec3(.19,.32,.42)*lamp(p,n,vec3(117.4,3.8,315.4),3.);
        }
        // Pendants above the two facing Grand Central reception desks.
        if(abs(abs(p.x)-31.65)<1.5 && abs(p.z-26.)<2.5){
          vLocalFill+=vec3(1.25,.92,.66)*lamp(p,n,vec3(sign(p.x)*30.72,6.18,26.),3.15);
        }
        vLocalFill*=1.-smoothstep(42.,60.,length(mvPosition.xyz));
      }
    `);
    shader.fragmentShader='varying vec3 vLocalFill;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      reflectedLight.indirectDiffuse+=vLocalFill*material.diffuseColor;
    `);
  };
  material.needsUpdate=true;
}

// Single-atlas coastal characters have baked facial occlusion and an authored
// roughness map. Keep the weave and hair variation within dielectric limits.
// Install after kit tint and before the shared street lighting hook.
// The sport atlas bakes angular shadows into the arms. Follow the skin weights
// through every pose so correcting them leaves the face and kit intact.
export function maskBareArms(mesh:unknown) {
  if (!(mesh instanceof SkinnedMesh)) return false;
  const g=mesh.geometry;
  if (g.hasAttribute('armWeight')) return true;
  const {skinIndex,skinWeight}=g.attributes;
  if (!skinIndex || !skinWeight) return false;
  const arms=mesh.skeleton.bones.map(b=>/(Left|Right)(ForeArm|Arm|Hand)$/.test(b.name));
  if (!arms.some(Boolean)) return false;
  const mask=new Uint8Array(skinIndex.count);
  for (let i=0;i<mask.length;i++){
    let weight=0;
    for(let k=0;k<4;k++){
      if(arms[skinIndex.getComponent(i,k)]) weight+=skinWeight.getComponent(i,k);
    }
    mask[i]=Math.round(255*Math.min(1,weight));
  }
  g.setAttribute('armWeight',new Uint8BufferAttribute(mask,1,true));
  return true;
}

export function coastalFinish(material:MeshStandardMaterial, bareArms=false) {
  const prior=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+'-coast-satin-v1'+(bareArms?'-arms':'');
  material.roughness=1;
  material.metalnessMap=null;
  material.metalness=0;
  material.envMapIntensity=.66;
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer);
    if(bareArms){
      shader.uniforms.uArmTone={value:new Color(0xba8c6f)};
      shader.vertexShader='attribute float armWeight; varying float vArmWeight;\n'+shader.vertexShader
        .replace('#include <project_vertex>', '#include <project_vertex>\nvArmWeight=armWeight;');
      shader.fragmentShader='uniform vec3 uArmTone; varying float vArmWeight;\n'+shader.fragmentShader
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          float exposedArm=smoothstep(.08,.96,vArmWeight);
          diffuseColor.rgb=mix(diffuseColor.rgb,uArmTone,.84*exposedArm);
        `);
    }
    shader.uniforms.uSkyFalloff=nightGlow;
    shader.fragmentShader='uniform float uSkyFalloff;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.23+.64*roughnessFactor,.46,.87);
      `)
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        // Soft sky wrap on warm texels. Keep whites and dyed fabric neutral.
        vec3 baseCoast=material.diffuseColor;
        float warmth=smoothstep(.035,.25,(baseCoast.r-baseCoast.b)/max(baseCoast.r,.06));
        float facingCoast=clamp(dot(normal,geometryViewDir),0.,1.);
        float silk=pow(1.-facingCoast,3.);
        vec3 bounce=vec3(.98,.81,.70)*warmth*(.46+.34*facingCoast);
        float daylight=1.-smoothstep(.12,1.,uSkyFalloff);
        bounce*=mix(vec3(.16,.25,.4),vec3(1.),daylight);
        reflectedLight.indirectDiffuse+=baseCoast*bounce;
        reflectedLight.indirectSpecular+=vec3(.085,.073,.056)*silk*warmth*mix(.28,1.,daylight);
      `);
  };
}
