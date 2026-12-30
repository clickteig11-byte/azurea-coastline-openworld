// West and east elevations, with unobstructed pedestrian passages to the
// landmark forecourts. Fronts face Grand Central, with a 4.5 m café setback.
export const frontages = [
  { side: -1, z: -89, width: 20, floors: 3, name: 'OPAL', detail: 'HOTEL    •    SPA', wall: '#f5dbc6', trim: '#c58467', neon: '#ffb666' },
  { side: 1, z: -77, width: 26, floors: 9, name: 'VOLT', detail: 'NIGHTCLUB', wall: '#355565', trim: '#94c8d2', neon: '#51f9ff' },
  { side: -1, z: -54, width: 22, floors: 8, name: 'NOVA', detail: 'GRAND   •   PIANO BAR', wall: '#43516b', trim: '#9c7991', neon: '#ff56ac' },
  { side: 1, z: -49, width: 17, floors: 3, name: 'ORBIT', detail: 'AUTO   •   GALLERY', wall: '#f6cdad', trim: '#e19479', neon: '#fa8060' },
  { side: -1, z: -21, width: 10, floors: 2, name: 'CAFÉ', detail: 'FIFTH    AVENUE', wall: '#f2d1bc', trim: '#395955', neon: '#ffe89c' },
  { side: 1, z: -22, width: 12, floors: 2, name: 'EDEN', detail: 'FLORAL BOUTIQUE', wall: '#f9c9c8', trim: '#b36974', neon: '#ff9ebe' },
  { side: -1, z: 26, width: 19, floors: 3, name: 'PALMA', detail: 'SURF   •   APPAREL', wall: '#ebada7', trim: '#804e4f', neon: '#ffc88a' },
  { side: 1, z: 26, width: 20, floors: 5, name: 'AZUREA', detail: 'GRAND    HOTEL', wall: '#acf0df', trim: '#458685', neon: '#4affda' },
  { side: -1, z: 57, width: 14, floors: 1, name: 'MESA', detail: 'GRILL    &    OYSTERS', wall: '#ffdb9b', trim: '#ab5346', neon: '#ff8972' },
  { side: 1, z: 55, width: 18, floors: 3, name: 'LOLA', detail: 'CAFFÈ    •    GELATO', wall: '#f1c0a1', trim: '#983d56', neon: '#ff779d' },
  { side: -1, z: -154, width: 22, floors: 4, name: 'SOLIS', detail: 'SUNSET   •   BAR', wall: '#f1dcbb', trim: '#823932', neon: '#fca178' },
  { side: 1, z: 149, width: 24, floors: 2, name: 'TIDES', detail: 'SURF    CLUB', wall: '#c8e3dc', trim: '#396559', neon: '#aaffce' },
];

// 0 at the street, 1 two metres inside. Reject other floors and the alley.
export function roomMix(x:number,y:number,z:number){
  const lateral=Math.abs(x);
  if(lateral<26.3||lateral>32.9||y<3||y>6.95)return 0;
  for(const f of frontages){
    if(x*f.side<=0 || Math.abs(z-f.z)>f.width*.5)continue;
    const t=Math.min(1,(lateral-26.3)/2);
    return t*t*(3-2*t);
  }
  return 0;
}
