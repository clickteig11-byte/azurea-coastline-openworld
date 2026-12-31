// Use simulation time so a slow frame cannot consume the entire rebound window.
export class FreeRun {
  count=0;
  air=0;
  window=0;
  private x=0;
  private z=0;
  private launched=false;
  reset(){
    this.count=this.air=this.window=0;
    this.launched=false;
  }
  tick(dt:number){
    if(this.launched){
      this.air+=dt;
      if(this.air>1.15)this.reset();
    }else if(this.window>0){
      this.window-=dt;
      if(this.window<=0)this.reset();
    }
  }
  launch(x:number,z:number){
    if(this.window<=0)this.reset();
    this.x=x; this.z=z;
    this.launched=true;
    this.window=this.air=0;
  }
  land(x:number,z:number){
    if(!this.launched)return 0;
    const distance=Math.hypot(this.x-x,this.z-z);
    if(this.air<.45 || distance<3 || distance>14){
      this.reset();
      return 0;
    }
    this.launched=false;
    this.window=.45;
    const result=++this.count;
    if(result===3)this.reset();
    return result;
  }
}

// Keep the curb allowance while walking. A descending jump must integrate
// through the actual surface to register the landing and its impact speed.
export function footSupport(clearance:number,vertical:number){
  return vertical<=0 && clearance<=(vertical<-.1 ? 0 : .16);
}
