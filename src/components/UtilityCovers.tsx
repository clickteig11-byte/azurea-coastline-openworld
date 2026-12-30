import {useEffect,useMemo} from 'react';
import * as T from 'three';

// Cast-iron service lids and patched collars along the two utility runs.
// Share a single instanced draw, including the uneven surrounding seal.
const positions=[
  [-5.5,-165],[12,-143],[-5.5,-93],[12,-68],[-5.5,-42],[12,-19],
  [-5.5,17],[12,34],[-5.5,56],[12,65],[-5.5,102],[12,131],[-5.5,162],[12,186]
];

function casting(){
  const tile=document.createElement('canvas');
  tile.width=tile.height=512;
  const c=tile.getContext('2d')!;
  c.translate(256,256);
  const ring=(radius:number,color:string,width:number)=>{
    c.beginPath();c.arc(0,0,radius,0,Math.PI*2);
    c.lineWidth=width;c.strokeStyle=color;c.stroke();
  };
  c.fillStyle='#333335';c.beginPath();
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48,r=230+10*Math.sin(a*7)+9*Math.sin(a*35);
    c.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  c.closePath();c.fill();
  ring(194,'#1e2020',22);ring(189,'#706c60',9);ring(172,'#11161b',12);
  ring(164,'#918575',4);ring(147,'#514f48',26);
  for(let i=0;i<40;i++){
    c.fillStyle='#292b2b';c.fillRect(-5,139,11,18);
    c.fillStyle='#98948a';c.fillRect(-5,139,2,18);
    c.rotate(Math.PI/20);
  }
  ring(130,'#898379',4);
  c.save();c.rotate(.78);
  for(let x=-120;x<=120;x+=16)for(let y=-120;y<=120;y+=16){
    const r=x*x+y*y;
    if(r>124*124||r<66*66)continue;
    c.fillStyle='#1a2022';c.fillRect(x-6,y-5,13,13);
    c.fillStyle='#756f64';c.fillRect(x-6,y-7,12,10);
  }
  c.restore();
  ring(57,'#807b72',4);
  c.textAlign='center';c.font='bold 22px sans-serif';c.fillStyle='#afa18b';
  c.fillText('AZUREA',0,2);c.font='bold 14px sans-serif';c.fillText('WATER',0,22);
  const map=new T.CanvasTexture(tile);
  map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function UtilityCovers({height}:{height:number}){
  const lids=useMemo(()=>{
    const material=new T.MeshStandardMaterial({map:casting(),roughness:.58,metalness:.38,
      alphaTest:.45,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1});
    const mesh=new T.InstancedMesh(new T.PlaneGeometry(1.18,1.18),material,positions.length);
    positions.forEach(([x,z],i)=>{
      mesh.setMatrixAt(i,new T.Matrix4().makeRotationX(-Math.PI/2)
        .multiply(new T.Matrix4().makeRotationZ(i*1.74)).setPosition(x,height+.071,z));
    });
    mesh.receiveShadow=true;
    return mesh;
  },[height]);
  useEffect(()=>()=>{lids.geometry.dispose();lids.material.map?.dispose();lids.material.dispose();lids.dispose();},[lids]);
  return <primitive object={lids}/>;
}
