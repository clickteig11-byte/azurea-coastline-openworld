import {drawAvenueArt} from '../game/avenueArt';
import {streetCaster} from '../game/streetSun';
import { groundShadows, shopWindows, displayGlass } from './StreetFinish';
import React, { useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PalmLocation } from './BotanicalFoliage';
import { registerWorldSection } from '../game/worldDamage';
import { getTerrainHeight, registerTravelSurface } from '../game/worldMath';
import { LOBBY_THEMES, resolveActiveThemeId } from '../game/lobbyThemes';
import { simState } from '../game/store';

import { frontages } from '../game/venues';
export { frontages };

type XYZ = [number, number, number];
type Prop = { position: XYZ; size: XYZ; yaw: number; paint: string };
type Collision = { position: XYZ; size: XYZ; owner: string };
type Lettering = { position: XYZ; width: number; height: number; yaw: number; sign: number; portrait?:number };
const half = Math.PI * 0.5;
const cream = '#fff0d9', brass = '#c49c65', iron = '#293732';
const street = 26.3;
const depth = 6.6;

export function makeBoulevard() {
  const palms: PalmLocation[] = [];
  const signs: Lettering[] = [];
  const collision: Collision[] = [];
  const props = { display: [] as Prop[], boards: [] as Prop[], panel: [] as Prop[], trim: [] as Prop[], neon: [] as Prop[], glass: [] as Prop[],
    timber: [] as Prop[], pot: [] as Prop[], shrub: [] as Prop[], bloom: [] as Prop[], shade: [] as Prop[], bulb: [] as Prop[] };
  const put = (kind: keyof typeof props, position: XYZ, size: XYZ, paint: string, yaw = 0) =>
    props[kind].push({ position, size, yaw, paint });
  const palm = (x: number, z: number, size: number, y = getTerrainHeight(x, z) + 0.15) => {
    const yaw = z * 1.77 + x;
    put('pot', [x, y + 0.28, z], [1.58, 0.56, 1.58], '#b69e80');
    put('pot', [x, y + 0.54, z], [1.66, 0.1, 1.66], cream);
    put('pot', [x, y + 0.604, z], [1.52, 0.04, 1.52], '#453229');
    for (let i = 0; i < 9; i++) {
      const t = i * Math.PI * 2 / 9 + yaw;
      const px = x + Math.sin(t) * 0.58, pz = z + Math.cos(t) * 0.58;
      put('shrub', [px, y + 0.72, pz], [0.59, 0.42, 0.55], i % 2 ? '#667c36' : '#345334');
      put('bloom', [px + 0.05, y + 0.86, pz], [0.25, 0.21, 0.25], i % 3 ? '#e53b73' : '#ffa17f',t);
    }
    palms.push({ position: [x, y + 0.57, z], yaw, scale: size });
    collision.push({ owner: 'Palm bed', position: [x, y + 0.34, z], size: [1.24, 0.68, 1.24] });
  };

  for (const side of [-1, 1]) {
    for (const [a, b] of [[-173, -135], [-105.8, -15.2], [15.2, 65.8], [94.2, 170]]) {
      // Narrow brass band and expansion joints across terrazzo forecourt.
      const z = (a + b) / 2;
      const y = getTerrainHeight(22, z);
      put('panel', [27 * side, y + 0.05, z], [11, 0.215, b - a], '#d0bd9e');
      for (let i = a; i < b; i += 2.6) {
        put('trim', [27 * side, y + 0.162, i], [10.95, 0.008, 0.032], '#8d775e');
      }
      for (const x of [21.7, 25.85]) put('trim', [x * side, y + 0.171, z], [0.105, 0.02, b - a], brass);
    }
    for (const z of [-161, -143, -102, -88, -75, -63, -42, -30, -17, 17, 31, 46, 63, 100, 121, 140, 161]) {
      palm(side * 22.73, z, 1.26 + 0.24 * Math.sin(z * 0.31 + side));
    }
  }

  frontages.forEach(({ side, z, width, floors, name, wall, trim, neon }, index) => {
    const ground = getTerrainHeight(24, z) + 0.16;
    const at = (u: number, y: number, out: number): XYZ => [side * (street - out), ground + y, z + u * side];
    const putLocal = (kind: keyof typeof props, u: number, y: number, out: number, w: number, h: number, d: number, paint: string) =>
      put(kind, at(u, y, out), [d, h, w], paint);
    const tower = floors >= 6;
    const top = 4.25 + floors * 3.08;
    const n = Math.round(width / 2.36) | 1;
    const w = (width - 0.65) / n;
    const hotel=name==='AZUREA', boutique=name==='PALMA';
    const club = name==='VOLT';
    const bar=club||name==='NOVA'||name==='SOLIS'||name==='MESA';
    const retail=name==='PALMA'||name==='EDEN'||name==='ORBIT'||name==='TIDES';
    function solid(u:number,y:number,out:number,a:number,h:number,b:number){
      collision.push({owner:name,position:at(u,y,out),size:[b,h,a]});
    }
    // A continuous floor and a real doorway. Keep the upper storeys solid.
    solid(0,(top+3.65)/2,-depth/2,width,top-3.65,depth);
    putLocal('panel',0,3.84,-depth/2,width,.62,depth,trim);
    putLocal('panel',0,-.045,-depth/2,width,.1,depth,club?'#211938':'#ab8565');
    putLocal('panel',0,1.8,-depth,width,3.6,.16,bar?'#301e32':trim);
    solid(0,1.8,-depth,width,3.6,.2);
    for (const sideWall of [-1,1]) {
      const edge = sideWall*(width/2-.08);
      putLocal('panel',edge,1.8,-depth/2,.16,3.6,depth,club?'#19162e':wall);
      solid(edge,1.8,-depth/2,.16,3.6,depth);
      solid(sideWall*(width+w)/4,1.6,0,(width-w)/2,3.2,.16);
      putLocal('neon',edge-sideWall*.1,2.91,-depth/2,.03,.044,depth,neon);
      // Upholstered booths set against both end walls.
      putLocal('timber',edge-sideWall*.6,.32,-3.8,1.03,.62,3.2,trim);
      putLocal('timber',edge-sideWall*.26,.87,-3.8,.35,.64,3.2,trim);
      solid(edge-sideWall*.6,.35,-3.8,1.04,.7,3.2);
      putLocal('pot',edge-sideWall*1.44,.7,-3.8,.81,.075,.81,cream);
      putLocal('pot',edge-sideWall*1.44,.34,-3.8,.095,.7,.095,brass);
    }
    const counter=width*.51;
    putLocal('panel',0,.5,-4.65,counter,1,.72,club?'#231833':'#58362b');
    putLocal('neon',0,.91,-4.27,counter,.04,.03,neon);
    putLocal('trim',0,1.05,-4.65,counter+.15,.12,.93,cream);
    solid(0,.55,-4.65,counter,1.1,.92);
    // Fluted walnut facing, recessed kick plate and a brass reveal.
    const ribs=Math.floor(counter/.17);
    for(let i=0;i<ribs;i++){
      putLocal('timber',(i-(ribs-1)/2)*counter/ribs,.51,-4.265,.115,.72,.055,
        i%3===0?'#905c41':'#774832');
    }
    putLocal('trim',0,.13,-4.25,counter,.044,.065,brass);
    putLocal('timber',0,.069,-4.27,counter,.09,.064,iron);
    if(hotel || boutique){
      const frame=hotel?'#173735':'#582d32';
      const signY=hotel?2.185:2.41, signW=hotel?2.21:3.13, signH=signW/4;
      putLocal('timber',0,signY,-6.18,3.3,signH+.1,.64,frame);
      putLocal('trim',0,signY,-5.847,signW+.05,signH+.04,.022,brass);
      signs.push({position:at(0,signY,-5.83),width:signW,height:signH,yaw:-side*half,sign:index});
      // Keep the central bay clear behind the host.
      putLocal('timber',0,1.17,-6.39,3.31,1.67,.22,frame);
      for(let i=-7;i<=7;i++){
        putLocal('trim',i*.2,1.46,-6.27,.018,.76-.042*Math.abs(i),.033,brass);
      }
      for(const dir of [-1,1]){
        const u=dir*2.94;
        putLocal('timber',u,1.55,-6.46,2.56,2.31,.1,hotel?'#45261b':'#673642');
        for(const y of [.56,1.04,1.52,2,2.48]){
          putLocal('timber',u,y,-6.23,2.56,.056,.45,'#925b37');
          putLocal('neon',u,y-.022,-5.999,2.55,.009,.012,'#ffc785');
        }
        if(hotel){
          // Bronze-framed pigeonholes with hanging fobs and vacant hooks.
          for(let col=0;col<=6;col++){
            const slot=u+(col-3)*.42;
            putLocal('trim',slot,1.52,-6.22,.028,1.96,.45,brass);
            if(col===6)continue;
            for(let row=0;row<4;row++){
              const y=.56+row*.48, key=slot+.21;
              putLocal('trim',key,y+.32,-6.34,.028,.027,.16,brass);
              if((row*7+col+dir)%4===0)continue;
              putLocal('trim',key,y+.266,-6.25,.014,.112,.016,brass);
              putLocal('timber',key,y+.163,-6.25,.095,.124,.022,row%2?'#d98454':cream);
              putLocal('trim',key,y+.166,-6.235,.053,.017,.009,iron);
            }
          }
          putLocal('pot',dir*.85,1.13,-4.63,.21,.04,.21,iron);
          putLocal('boards',dir*.85,1.15,-4.63,.177,.132,.177,'#eeb960');
          putLocal('pot',dir*.85,1.219,-4.63,.032,.027,.032,brass);
        }else{
          const cloth=['#ff8561','#49ccc5',cream,'#344458','#ffd36e'];
          for(let col=0;col<4;col++){
            const slot=u+(col-1.5)*.6;
            for(let row=0;row<4;row++){
              for(let k=0;k<2+(row+col)%3;k++){
                putLocal('timber',slot+.014*Math.sin(k*4+row),.64+row*.48+k*.099,-6.19,
                  .49,.097,.35,cloth[(k+col+2*row)%5]);
              }
            }
          }
          for(let i=0;i<2;i++){
            const board=dir*(1.1+.46*i);
            putLocal('boards',board,1.19,-6.13,.42,1.98,.15,cloth[i]);
            putLocal('boards',board,1.19,-6.117,.034,1.98,.15,cream);
          }
        }
      }
    }else signs.push({position:at(0,2.75,-6.45),width:3.8,height:.94,yaw:-side*Math.PI/2,sign:index});
    for(let k=-2;k<=2;k++){
      const u=k*counter/5;
      putLocal('trim',u,3.17,-4.42,.024,.75,.024,brass);
      putLocal('bulb',u,2.77,-4.42,.27,.32,.27,club?neon:'#ffd28b');
      if(k===0)continue;
      if (club){
        putLocal('neon',u,1.12,-4.45,.54,.035,.36,neon);
      } else if(retail){
        putLocal('pot',u,1.3,-4.56,.35,.37,.35,trim);
        putLocal('shrub',u,1.59,-4.56,.59,.55,.52,name==='EDEN'?'#ee79b1':'#438553');
      } else {
        putLocal('pot',u,1.18,-4.54,.19,.14,.19,cream);
      }
    }
    if(!hotel && !boutique)for(const y of [.67,1.32,1.97]){
      putLocal('timber',0,y,-6.25,counter,.055,.46,brass);
      for(let i=0;i<14;i++){
        const u=counter*((i+.5)/14-.5);
        const c=[wall,neon,trim,'#286a60','#d7a462'][(i+Math.round(y*7))%5];
        if(bar){
          putLocal('pot',u,y+.19,-6.18,.14,.33,.14,c);
          putLocal('pot',u,y+.39,-6.18,.065,.13,.065,brass);
        }else putLocal('timber',u,y+.167,-6.19,counter/19,.28,.25,c);
      }
    }
    if(hotel || boutique){
      // Set the jambs outside the open bay so the full doorway stays walkable.
      const dark=hotel?'#103b40':'#622e32';
      const light=hotel?'#ffdf9c':'#ffbb84';
      const span=w+1.05;
      for(const dir of [-1,1]){
        const edge=dir*(w*.5+.19);
        putLocal('timber',edge,1.5,.16,.37,3,.29,dark);
        solid(edge,1.5,.16,.37,3,.29);
        for(let k=-1;k<=1;k++){
          putLocal(k?'trim':'neon',edge+k*.103,1.52,.314,.028,2.79,.035,k?brass:light);
        }
        for(const y of [.16,2.77])putLocal('trim',edge,y,.19,.38,.088,.32,brass);
        putLocal('trim',dir*(w*.5-.043),.041,.72,.04,.012,1.4,brass);
      }
      putLocal('timber',0,2.93,.25,span,.44,.47,dark);
      for(let j=-5;j<=5;j++){
        const height=.34-.05*Math.abs(j);
        putLocal('trim',j*.09,2.92,.51,.047,height,.05,brass);
      }
      for(const dir of [-1,1]){
        putLocal('neon',dir*.99,2.92,.501,.82,.023,.018,light);
        putLocal('timber',dir*(w*.5-.11),.039,.64,.013,.004,1.18,light);
      }
      for(let k=0;k<3;k++){
        putLocal('trim',0,2.75+k*.105,.42,span+.24*k,.056,.09,brass);
        putLocal('neon',0,3.05-k*.036,.82+k*.42,span-.16,.025,.052,light);
      }
      if(hotel){
        // A stepped bronze porte-cochère with warm lamps beneath its lip.
        for(let j=0;j<3;j++){
          putLocal('timber',0,3.045+j*.095,2.19,span+.39*j,.108,.59,dark);
          putLocal('neon',0,3.045+j*.095,2.49,span+.39*j,.028,.032,light);
        }
        for(let j=-6;j<=6;j++)putLocal('bulb',j*.237,2.973,2.34,.098,.105,.098,light);
      }
    }
    for(let k=0;k<n;k++){
      const u=w*(k-(n-1)/2);
      if(k===(n-1)/2){
        for(const dir of [-1,1]) putLocal('neon',dir*w*.5,1.54,.12,.045,3.08,.05,neon);
        putLocal('timber',u,.018,.64,w,.036,1.2,hotel?'#194446':'#724854');
        continue;
      }
      putLocal('display', u, 1.6, 0.035, w - 0.08, 3.11, 0.08, k % 2 ? '#58817d' : '#3c5960');
      // Seal the seams between neighbouring windows with shared metal jambs.
      putLocal('trim',u-Math.sign(u)*w*.5,1.6,.04,.085,3.11,.1,iron);
      if(k===0||k===n-1)putLocal('trim',Math.sign(u)*(width/2-.16),1.6,.04,.34,3.11,.12,trim);
      if((hotel||boutique) && Math.abs(Math.abs(u)-w)<.01){
        const portrait=(hotel?0:2)+(u>0?1:0);
        putLocal('trim',u,1.56,.132,1.21,2.38,.072,brass);
        signs.push({position:at(u,1.56,.172),width:1.13,height:2.29,yaw:-side*half,sign:index,portrait});
        continue;
      }
      // Recess all displays behind the existing solid panes, clear of the doorway.
      putLocal('timber',u,.42,-.38,w-.08,.12,.72,trim);
      putLocal('neon',u,2.93,-.38,w-.17,.036,.09,'#ffdda0');
      if((name==='PALMA'||name==='TIDES') && k%2===0){
        for(let j=-1;j<=1;j++){
          const x=u+j*w*.28;
          const h=1.88+.19*Math.cos(k+j*2.4);
          const tint=['#f08445','#1d9e99','#fff2d1','#db5253'][(k+j+1)%4];
          putLocal('boards',x,.48+h/2,-.41,.52,h,.14,tint);
          putLocal('trim',x,.48+h/2,-.337,.022,h-.21,.015,brass);
          for(const h of [1.13,1.22])putLocal('timber',x,h,-.335,.45,.045,.016,iron);
        }
      }else if(name==='PALMA'||name==='TIDES'){
        // Folded towels in a recessed oak display, with a warm strip under each shelf.
        for(const h of [.81,1.37,1.93]){
          putLocal('timber',u,h,-.39,w-.19,.06,.6,'#995c35');
          putLocal('neon',u,h-.04,-.15,w-.32,.015,.02,'#ffd7a1');
          for(const side of [-1,1])for(let layer=0;layer<3;layer++){
            const dye=[cream,'#228b91','#df704e','#244966',neon][(k+side+layer+Math.round(h*5))%5];
            putLocal('timber',u+side*w*.21,h+.088+layer*.112,-.36,w*.34,.10,.43,dye);
          }
        }
      }else if(k%2===0 || name==='EDEN'){
        putLocal('pot',u,.72,-.42,.52,.48,.52,cream);
        putLocal('pot',u,.92,-.42,.55,.055,.55,brass);
        for(let j=-1;j<=1;j++){
          putLocal('shrub',u+.27*j,1.11+.23*(1-Math.abs(j)),-.42,.61,.75,.55,j?'#498365':'#90ac62');
          if(name==='EDEN')putLocal('bloom',u+.27*j,1.56-.23*Math.abs(j),-.35,.26,.25,.24,j?'#f0b5aa':neon);
        }
      }else{
        putLocal('pot',u,.52,-.41,.35,.065,.35,brass);
        putLocal('trim',u,1.05,-.41,.045,1.03,.045,brass);
        putLocal('pot',u,1.67,-.41,.54,.39,.54,'#f6cd9d');
        putLocal('neon',u,1.48,-.41,.54,.034,.54,'#ffd292');
      }
      putLocal('trim', u, 2.56, 0.1, w, 0.07, 0.06, brass);
      putLocal('trim', u, 1.48, 0.11, 0.04, 2.83, 0.05, brass);
        putLocal('timber', u, 0.23, 0.15, w - 0.07, 0.46, 0.23, '#643f31');
        putLocal('bulb', u, 2.72, 0.13, 0.18, 0.25, 0.18, '#ffe5ae');
    }
    putLocal('panel', 0, 3.29, 0.89, width + 0.3, 0.32, 2.26, cream);
    putLocal('neon', 0, 3.29, 2.02, width + 0.24, 0.067, 0.07, neon);
    const count = Math.floor(width / 0.46);
    for (let k = 0; k < count; k++) putLocal('bulb', (k - count * 0.5) * 0.46, 3.1, 1.93, 0.093, 0.096, 0.093, '#ffeab9');

    // Striped canvas valance with stitched edges above the tables.
    const stripes=hotel?1:Math.round(width/(boutique ? .85 : .52));
    for (let j=0; j<stripes; j++) {
      const u=((j+.5)/stripes-.5)*width;
      putLocal('timber',u,3.04,2.04,width/stripes,.19,.04,hotel?'#143a3d':j%2?cream:boutique?'#cd644a':trim);
    }
    // Horizontal Art Deco eyebrow bands, inset mullions, stepped roofline.
    for (let i = 0; i < floors; i++) {
      const y = 4.25 + i * 3.08;
      const span = width - (i >= floors - 2 && tower ? (i - floors + 3) * 2.25 : 0);
      putLocal('panel', 0, y + 1.54, -depth / 2, span, 3.08, depth, wall);
      putLocal('panel', 0, y, -depth / 2 + 0.45, span + 0.48, 0.32, depth + 1.38, cream);
      putLocal('trim', 0, y - 0.21, -depth / 2 + 0.45, span + 0.46, 0.1, depth + 1.31, trim);
      const windows = Math.floor((span - 0.6) / 2.4);
      const cell = (span - 0.86) / windows;
      for (let k = 0; k < windows; k++) {
        const u = (k - (windows - 1) / 2) * cell;
        const lit = ((i * 19 + k * 7 + index * 3) % 11) < 4;
        for (const dir of [1, -1]) {
          const layer = dir > 0 ? 0.053 : -depth - 0.053;
          putLocal('glass', u, y + 1.58, layer, cell - 0.18, 2.25, 0.13, lit ? '#a89987' : '#437180');
          putLocal('trim', u, y + 1.58, layer + dir * 0.08, 0.068, 2.25, 0.075, iron);
          if (lit) putLocal('neon', u, y + 2.53, layer + dir * 0.09, cell - 0.33, 0.07, 0.05, '#ffcf87');
        }
      }
      for (const dir of [-1, 1]) {
        for (let k = 0; k < 3; k++)
          putLocal('glass', dir * (span / 2 + 0.055), y + 1.58, -1.25 - k * 2.03, 0.12, 2.12, 1.8, '#3d626d');
        putLocal('neon', dir * (span / 2 + 0.24), y + 0.08, -2.8, 0.065, 0.094, depth + 1.28, neon);
      }
      if (i % 2 === 0) putLocal('neon', 0, y + 0.07, 1.15, span + 0.49, 0.082, 0.075, neon);
    }

    putLocal('panel', 0, top, -depth / 2 + 0.25, width - (tower ? 4 : 0) + 0.52, 0.45, depth + 1.1, cream);
    for (let j = -1; j <= 1; j++) {
      const h = top - 3.8 + (j === 0 ? 2.4 : 1.6);
      const u = (width * 0.31 * (index % 2 ? 1 : -1)) + j * 0.42;
      putLocal('panel', u, 3.8 + h / 2, 0.77, 0.39, h, 1.14, trim);
      putLocal('neon', u, 3.8 + h / 2, 1.36, 0.104, h - 0.21, 0.08, neon);
    }
    const posterW = Math.min(7.6, width * 0.57);
    putLocal('trim', 0, 4.18, 1.76, posterW + 0.14, 1.67, 0.44, brass);
    signs.push({ position: at(0, 4.18, 1.986), width: posterW, height: 1.53, yaw: -side * half, sign: index });
    if (floors > 1) {
      const u = -side * (width * 0.5 - 0.45);
      const height = Math.min(top - 3.5, 12.5);
      putLocal('trim', u, 4.36 + height / 2, 1.28, 0.49, height + 0.12, 2.64, trim);
      for (const dir of [-1, 1]) signs.push({
        position: at(u + dir * 0.256, 4.36 + height / 2, 1.28), width: 2.53, height,
        yaw: side * dir > 0 ? 0 : Math.PI, sign: index + frontages.length,
      });
    }
    // Bistro tables, cane chairs and scalloped parasols under the canopy.
    for (const dir of [-1, 1]) {
      const u = dir * (width / 2 - 2.6);
      putLocal('pot', u, 0.79, 1.64, 0.95, 0.086, 0.95, cream);
      putLocal('pot', u, 0.42, 1.64, 0.097, 0.84, 0.097, iron);
      putLocal('pot', u, 0.06, 1.64, 0.52, 0.09, 0.52, iron);
      collision.push({ owner: 'Terrace table', position: at(u, 0.43, 1.64), size: [0.85, 0.86, 1.86] });
      for (const seat of [-1, 1]) {
        putLocal('timber', u + seat * 0.72, 0.47, 1.64, 0.46, 0.11, 0.49, '#b67a46');
        putLocal('timber', u + seat * 0.95, 0.79, 1.64, 0.055, 0.41, 0.49, trim);
        for (const leg of [-0.2, 0.2]) {
          putLocal('trim', u + seat * 0.94, 0.42, 1.64 + leg, 0.04, 0.84, 0.04, iron);
          putLocal('trim', u + seat * 0.51, 0.23, 1.64 + leg, 0.04, 0.46, 0.04, iron);
        }
      }
      putLocal('pot', u, 1.63, 1.64, 0.064, 1.7, 0.064, brass);
      putLocal('shade', u, 2.47, 1.64, 2.63, 0.53, 2.63, dir > 0 ? trim : wall);
    }
  });
  return { props, signs, collision, palms };
}

function marquee(signs: Lettering[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = frontages.length * 128 + 512;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  frontages.forEach(({ name, neon, detail }, i) => {
    ctx.save();
    ctx.translate(0, i * 128);
    ctx.fillStyle = '#0f1b28';
    ctx.fillRect(0, 0, 1024, 128);
    ctx.strokeStyle = neon;
    ctx.lineWidth = 3;
    for (const x of [0, 512]) {
      ctx.strokeRect(x + 7, 7, 498, 114);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 13, 13, 486, 102);
    }
    ctx.shadowColor = neon;
    ctx.shadowBlur = 11;
    ctx.fillStyle = '#fff7e7';
    ctx.font = i % 2 ? 'bold 62px sans-serif' : '63px Georgia, serif';
    ctx.fillText(name.split('').join(' '), 256, 51, 428);
    ctx.fillStyle = neon;
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(detail, 256, 94);
    ctx.translate(1024, 0);
    ctx.rotate(Math.PI / 2);
    ctx.font = 'bold 74px sans-serif';
    for (const [k, letter] of [...name].entries()) {
      ctx.fillText(letter, 64, 256 + (k - (name.length - 1) / 2) * 77, 88);
    }
    ctx.restore();
  });
  drawAvenueArt(ctx,frontages.length*128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const coords: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (const { position: [x, y, z], width, height, yaw, sign, portrait } of signs) {
    const n = coords.length / 3;
    const vertical = sign >= frontages.length;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const offset = width * (u - 0.5);
      coords.push(x + Math.cos(yaw) * offset, y + (0.5 - v) * height, z - Math.sin(yaw) * offset);
      const px = vertical ? 512 + (1 - v) * 512 : u * 512;
      const py = (sign % frontages.length + (vertical ? u : v)) * 128;
      if(portrait!==undefined)uvs.push((portrait*256+2+252*u)/canvas.width,1-(frontages.length*128+2+508*v)/canvas.height);
      else uvs.push(px / canvas.width, 1 - py / canvas.height);
    }
    indices.push(n, n + 2, n + 1, n + 2, n + 3, n + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
}

type District = ReturnType<typeof makeBoulevard>;
// One instanced mesh for the potted rosettes. Fold each leaf along the
// midrib to break up the silhouette without adding alpha overdraw.
function rosette(bloom:boolean){
  const vertices:number[]=[], colors:number[]=[];
  const count=bloom?9:21;
  for(let i=0;i<count;i++){
    const angle=i*2.39996, f=i/count;
    const length=(bloom?.5:.59)*(1-.58*f);
    const lift=.13+f*.62;
    const point=(r:number,w:number,h:number)=>[
      Math.sin(angle)*r+Math.cos(angle)*w,h-.27,Math.cos(angle)*r-Math.sin(angle)*w
    ];
    const start=point(0,0,0),ridge=point(length*.56,0,lift*.94);
    const tip=point(length,0,lift*(bloom?1.1:.73));
    for(const side of [-1,1]){
      const edge=point(length*.55,side*(bloom?.21:.112),lift*.82);
      vertices.push(...start,...edge,...ridge,...ridge,...edge,...tip);
      for(const shade of [.38,.85,1.23,1.23,.85,1.51])colors.push(shade,shade,shade);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

function renderBoulevard({ props, signs }: District) {
  const group = new THREE.Group();
  const lettering = marquee(signs);
  group.add(lettering);
  const boxes = new THREE.BoxGeometry(1, 1, 1);
  const pivot = new THREE.Object3D(), color = new THREE.Color();
  const neon = new THREE.MeshBasicMaterial({ toneMapped: false });
  const shadow = groundShadows(props.pot.filter(p=>p.size[1]===0.56),
    frontages.map(({side,z,width})=>({position:[side*(street+depth/2),getTerrainHeight(24,z)+2.16,z],size:[depth,4,width]})));
  group.add(shadow);
  const batches: THREE.InstancedMesh[] = [shadow];
  function batch(rows: Prop[], material: THREE.Material, shape: THREE.BufferGeometry = boxes) {
    const mesh = new THREE.InstancedMesh(shape, material, rows.length);
    rows.forEach(({ position, size, paint, yaw }, i) => {
      pivot.position.fromArray(position);
      pivot.scale.fromArray(size);
      pivot.rotation.y = yaw;
      pivot.updateMatrix();
      mesh.setMatrixAt(i, pivot.matrix);
      mesh.setColorAt(i, color.set(paint));
    });
    mesh.castShadow = rows === props.panel || rows === props.shade;
    if(mesh.castShadow)streetCaster(mesh);
    mesh.receiveShadow = material !== neon;
    mesh.computeBoundingSphere();
    group.add(mesh);
    batches.push(mesh);
  }
  const stone = new THREE.MeshStandardMaterial({ roughness: 0.88 });
  batch(props.panel, stone);
  batch(props.trim, new THREE.MeshStandardMaterial({ metalness: 0.46, roughness: 0.42 }));
  batch(props.glass, shopWindows());
  batch(props.display, displayGlass());
  batch(props.boards, stone, new THREE.SphereGeometry(.5,12,16));
  batch(props.neon, neon);
  batch(props.bulb, neon, new THREE.IcosahedronGeometry(0.5, 0));
  batch(props.timber, stone);
  batch(props.pot, stone, new THREE.CylinderGeometry(0.5, 0.47, 1, 12));
  batch(props.shade, stone, new THREE.ConeGeometry(0.5, 1, 12));
  const petals=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.8});
  batch(props.shrub,petals,rosette(false));
  batch(props.bloom,petals,rosette(true));
  function dispose() {
    lettering.geometry.dispose();
    lettering.material.map?.dispose();
    lettering.material.dispose();
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    for (const mesh of batches) {
      geometries.add(mesh.geometry);
      materials.add(mesh.material as THREE.Material);
      mesh.dispose();
    }
    for (const item of [...geometries, ...materials]) item.dispose();
  }
  return { group, neon, dispose };
}

export function Boulevard({ district }: { district: District }) {
  const { group, neon, dispose } = useMemo(() => renderBoulevard(district), [district]);
  useEffect(() => dispose, [dispose]);
  useLayoutEffect(() => {
    const unregister = district.collision.map(({ position, size, owner }) => registerWorldSection({
      owner, label: 'Boulevard frontage', material: 'masonry', permanent: true, hp: 500, maxHp: 500,
      center: new THREE.Vector3(...position), halfSize: new THREE.Vector3(...size).multiplyScalar(0.5),
    }));
    const off=registerTravelSurface((x,z)=>{
      if(Math.abs(x)<street-.1||Math.abs(x)>street+depth)return -Infinity;
      const lot=frontages.find(f=>x*f.side>0&&Math.abs(z-f.z)<=f.width/2);
      return lot?getTerrainHeight(24,lot.z)+.165:-Infinity;
    });
    return () => {off(); unregister.forEach(clear=>clear());};
  }, [district]);

  useFrame((_, dt) => {
    const theme = resolveActiveThemeId(simState.startMenuOpen, simState.lobbyTheme, simState.worldTimeTheme);
    neon.color.setScalar(THREE.MathUtils.damp(neon.color.r, 0.6 + LOBBY_THEMES[theme].windowGlow, 6, dt));
  });
  return <primitive object={group} />;
}
