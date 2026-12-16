export interface Walker {
  x:number; z:number; dir:number; speed:number; laneCoord:number;
  kind:string; impact?:unknown;
}

// Plan for the closest encounter in the next second. Two walkers meeting
// head-on each take their own right. A faster walker yields when boxed in.
export function passingOffset(self:Walker, walkers:Walker[]) {
  if (self.kind!=='STRIP'||!self.speed||Math.abs(self.laneCoord)>22||Math.abs(self.z)>170) return 0;
  let offset=0;
  for (const other of walkers) {
    if (other===self || other.impact || other.kind!=='STRIP') continue;
    const across=other.x-self.laneCoord;
    const ahead=(other.z-self.z)*self.dir;
    if(Math.abs(across)>1.05||ahead<-.45||ahead>5)continue;
    const closing=self.speed-other.speed*other.dir*self.dir;
    if(closing<=0)continue;
    const need=(1.05-Math.abs(across))*Math.max(0,Math.min(1,(closing+1.2-ahead)/1.1));
    const sign=Math.abs(across)<.1 ? -self.dir : -Math.sign(across);
    const correction=sign*need*(other.dir!==self.dir && other.speed>0?.58:1);
    if(Math.abs(correction)>Math.abs(offset))offset=correction;
  }
  return Math.max(-.88,Math.min(.88,offset));
}

// Look toward a passer-by only inside the forward field of view.
export function glance(dx:number,dz:number,yaw:number){
  const range=Math.hypot(dx,dz);
  if (range<.25 || range>6) return 0;
  const angle=Math.atan2(dx,dz)-yaw;
  const relative=Math.atan2(Math.sin(angle),Math.cos(angle));
  const weight=Math.min(1,(6-range)/2,Math.max(0,(1.9-Math.abs(relative))*2));
  return Math.max(-1.1,Math.min(1.1,relative))*weight;
}
