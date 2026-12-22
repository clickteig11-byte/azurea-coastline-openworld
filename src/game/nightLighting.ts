import { MathUtils, Vector4, Vector3, Raycaster, type Object3D } from 'three';
import { LOBBY_THEMES, type LobbyThemeId } from './lobbyThemes.ts';
import type { TrafficPose } from './vehicleContact';

export function nightLevel(current:LobbyThemeId,next:LobbyThemeId,blend:number) {
  return MathUtils.lerp(LOBBY_THEMES[current].windowGlow,LOBBY_THEMES[next].windowGlow,blend);
}

// Fixed shader budget. Rank by distance to the projected headlight pool,
// so a vehicle coming toward the camera keeps its lights into the turn.
export class TrafficLights {
  readonly poses = Array.from({length:4},()=>new Vector4());
  readonly dimensions = Array.from({length:4},()=>new Vector4());
  private distances = new Float64Array(4);
  count = 0;

  update(cars:readonly TrafficPose[],x:number,z:number) {
    this.count=0;
    for(const car of cars){
      if(!car) continue;
      const [cx,y,cz,yaw,speed,width,length]=car;
      if(y>6 || y<0) continue;
      const dx=Math.sin(yaw), dz=Math.cos(yaw);
      const distance=(cx+dx*5-x)**2+(cz+dz*5-z)**2;
      if(distance>=55**2) continue;
      let i=this.count;
      while(i>0 && distance<this.distances[i-1]){
        if(i<4){
          this.distances[i]=this.distances[i-1];
          this.poses[i].copy(this.poses[i-1]);
          this.dimensions[i].copy(this.dimensions[i-1]);
        }
        i--;
      }
      if(i===4) continue;
      this.count=Math.min(4,this.count+1);
      this.distances[i]=distance;
      this.poses[i].set(cx,cz,dx,dz);
      this.dimensions[i].set(length,width*.66,1-MathUtils.smoothstep(distance,30**2,55**2),
        1-MathUtils.smoothstep(speed,0,4));
    }
  }
}

// Sample the grounded, unparented model at each lens centre once on load.
// Keep the configured mount when a ray misses or reaches a wheel well.
export function fitTrafficLens(model:Object3D,location:Vector3) {
  const side=Math.sign(location.z);
  const ray=new Raycaster(new Vector3(location.x,location.y,side*5),new Vector3(0,0,-side));
  const hit=ray.intersectObject(model,true)[0];
  if(hit && Math.abs(hit.point.z-location.z)<.8) location.z=hit.point.z+side*.018;
}
