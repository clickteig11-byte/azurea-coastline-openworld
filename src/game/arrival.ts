import {baySprint, BERTH, JET_SKI} from './marina';
import {simState} from './store';
import {getTravelHeight} from './worldMath';

export const marina = {
  id:'marina', shortLabel:'Marina Bay', menuLabel:'Marina Bay', fullTitle:'Marina Bay',
  cityBadge:'WATERSPORTS', note:'Walk the docks, rent a jet ski and race around the bay.',
  x:110, z:324, color:'#2dd4bf', forceMode:'FOOT' as const, spawnCarX:110, spawnCarZ:222,
  spawnFootX:110, spawnFootZ:324, warpLookAt:[110,300] as const,
};

export function arriveAtMarina() {
  const s=simState;
  s.mode='FOOT';
  s.playerPos.set(marina.x, Math.max(1.38,getTravelHeight(marina.x,marina.z)+.08),marina.z);
  s.playerYaw=Math.PI;
  s.playerVel.setScalar(0);
  s.carPos.set(marina.spawnCarX,getTravelHeight(marina.spawnCarX,marina.spawnCarZ)+.1,marina.spawnCarZ);
  s.carSpeed=0;
  s.carVel.setScalar(0);
  baySprint.stop();
  s.boatPos.set(BERTH.x,.5,BERTH.z);
  s.boatSpeed=s.boatYaw=s.boatAirVelocity=0;
  s.boatOnRamp=false;
  s.activeBoatIdx=JET_SKI;
  s.activeBoatName='MANTA RS JET SKI';
  s.orbitYaw=s.orbitPitch=s.cameraView=0;
  s.lobbyTheme='SUNLIT_RIVIERA';
}

export const downtown = {
  id:'downtown', shortLabel:'Downtown', menuLabel:'Downtown', fullTitle:'Grand Central Avenue',
  cityBadge:'AZUREA', note:'Explore the hotel terraces, hail a Cybercab or follow the avenue to the bridge.',
  x:17.5,z:26,color:'#ff809b',forceMode:'FOOT' as const,spawnCarX:12,spawnCarZ:38,
  spawnFootX:17.5,spawnFootZ:26,warpLookAt:[8,2] as const,
};

export function arriveDowntown() {
  const s=simState;
  s.mode='FOOT';
  s.playerPos.set(downtown.x,getTravelHeight(downtown.x,downtown.z)+.08,downtown.z);
  s.playerYaw=Math.atan2(-9.5,-24);
  s.playerVel.setScalar(0);
  s.carVel.setScalar(0);
  s.carSpeed=s.orbitYaw=s.cameraView=0;
  s.orbitPitch=-.41;
  s.carPos.set(12,getTravelHeight(12,38)+.1,38);
  s.carYaw=Math.PI;
  s.lobbyTheme='SUNSET_BOARDWALK';
}
