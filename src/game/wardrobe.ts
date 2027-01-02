import { Color, type MeshStandardMaterial } from 'three';

// Detailed residents have a single textured mesh. Restrict the dye to
// cool or neutral fabric in the torso band of their unit-height bind pose.
export function dressResident(material:MeshStandardMaterial, color:string|Color) {
  const previous=material.onBeforeCompile;
  const key=material.customProgramCacheKey();
  const dye=typeof color==='string'?new Color(color):color;
  material.customProgramCacheKey=()=>key+'-resident-fabric-v2';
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
      // Suppress baked plastic highlights on warm exposed skin while
      // retaining the normal and roughness detail of the source mesh.
      float skinWeight=smoothstep(.08,.33,(cloth.r-cloth.b)/max(.01,value))
        * smoothstep(.045,.18,value)*(1.-mask);
    `).replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      metalnessFactor*=1.-skinWeight;
      roughnessFactor=mix(roughnessFactor,.45+.39*roughnessFactor,skinWeight);
    `);
  };
  material.needsUpdate=true;
}

// Rotate pairs together, keeping the player's selected mesh out of the close cast.
const women=['TRIPO_NIKE_BLONDE_VARSITY','LOLA_QUINN_STREET','TRIPO_NIKE_BRUNETTE_MOTO'] as const;
const men=['MARCUS_VANCE','LIAM_STERLING'] as const;
export function residentLook(index:number,feminine:boolean,player:string){
  const cast=feminine ? women : men;
  const slot=Math.floor(index/2)%cast.length;
  return cast[slot]===player ? cast[(slot+1)%cast.length] : cast[slot];
}

// Reserve the two cheapest requests per frame without sorting the crowd.
// Negative request ids encode detailed rigs, matching citizenRequested.
export class ResidentQueue {
  first=0;
  second=0;
  best=Infinity;
  next=Infinity;

  reset(){
    this.best=this.next=Infinity;
  }

  offer(index:number,detail:boolean,priority:number){
    if(priority>=this.next)return;
    const id=detail ? -index-1 : index;
    if(priority<this.best){
      this.second=this.first;
      this.next=this.best;
      this.first=id;
      this.best=priority;
    } else {
      this.second=id;
      this.next=priority;
    }
  }

  flush(load:(index:number,detail:boolean)=>void){
    if(this.best<Infinity)load(this.first<0 ? -this.first-1 : this.first,this.first<0);
    if(this.next<Infinity)load(this.second<0 ? -this.second-1 : this.second,this.second<0);
    this.reset();
  }
}
