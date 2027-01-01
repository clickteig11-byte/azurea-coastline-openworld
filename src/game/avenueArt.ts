// The four portraits occupy the bottom row of the existing sign atlas.
export function drawAvenueArt(c:CanvasRenderingContext2D,top:number){
  for(let i=0;i<4;i++){
    c.save();
    c.translate(256*i,top);
    c.beginPath();c.rect(0,0,256,512);c.clip();
    const rect=(x:number,y:number,w:number,h:number,color:string)=>{
      c.fillStyle=color;c.fillRect(x,y,w,h);
    };
    const label=(text:string,y:number,font:string,color:string)=>{
      c.fillStyle=color;c.font=font;c.fillText(text,128,y,218);
    };
    const gold='#edc483',paper='#ffefd2';
    if(i<2){
      rect(0,0,256,512,'#0b3037');
      c.strokeStyle=gold;
      for(const margin of [9,17]){
        c.lineWidth=margin===9?4:1.5;
        c.strokeRect(margin,margin,256-2*margin,512-2*margin);
      }
      for(let k=-5;k<=5;k++){
        const h=130-15*Math.abs(k);
        rect(124+k*16,211-h,8,h,k%2?gold:paper);
        rect(127+k*16,198-h,2,10,gold);
      }
      rect(39,219,178,3,gold);
      label('AZUREA',268,'bold 49px Georgia, serif',paper);
      label('G R A N D   H O T E L',315,'bold 17px sans-serif',gold);
      label(i?'RECEPTION':'LOBBY',412,'bold 26px sans-serif',paper);
      label('✦',362,'22px serif',gold);
    }else{
      const rise=i===2;
      const blue='#103f50';
      rect(0,0,256,512,rise?'#f39775':'#ffdfaa');
      c.fillStyle=rise?'#ffe0a3':'#ec714f';
      c.beginPath();c.arc(rise?159:91,212,86,0,Math.PI*2);c.fill();
      for(let j=0;j<8;j++){
        c.fillStyle=['#148a8c','#f7ecc9','#066978',blue][Math.min(j,3)];
        c.beginPath();c.moveTo(-5,515);
        for(let x=-5;x<=262;x+=3)c.lineTo(x,267+j*12+15*Math.sin(x*.027+j*.25+i));
        c.lineTo(262,515);c.fill();
      }
      c.save();
      if(!rise){c.translate(256,0);c.scale(-1,1)}
      c.fillStyle=blue;
      c.beginPath();c.moveTo(-10,334);c.quadraticCurveTo(17,217,83,149);
      c.quadraticCurveTo(27,239,13,336);c.fill();
      c.translate(81,151);
      for(const angle of [-2.98,-2.38,-1.58,-.94,-.25,.44,1.04,1.74,2.8]){
        c.save();c.rotate(angle);c.beginPath();c.moveTo(0,0);
        c.quadraticCurveTo(48,-34,100,18);c.quadraticCurveTo(53,-8,0,7);c.fill();c.restore();
      }
      c.restore();
      label('PALMA',49,'bold 57px Georgia, serif',blue);
      label(rise?'SURF':'SWIM',396,'italic bold 66px sans-serif',paper);
      label('C O A S T L I N E',461,'bold 19px sans-serif','#ffbc86');
    }
    c.restore();
  }
}
