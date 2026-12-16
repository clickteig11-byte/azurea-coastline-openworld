import { MathUtils } from 'three';
import type { LobbyThemeId } from './lobbyThemes';

export const weatherTypes = {
  AUTO: 'Coastal forecast', CLEAR: 'Clear skies', SHOWERS: 'Passing showers', STORM: 'Tropical storm',
};
export type Weather = keyof typeof weatherTypes;
export const weather = {
  mode: 'AUTO' as Weather, rain: 0, wetness: 0, flash: 0,
  nextTime: 'SUNLIT_RIVIERA' as LobbyThemeId, blend: 0,
};

// Hold each look long enough for a journey. Transitions are in seconds of play.
const phases: [LobbyThemeId, number][] = [
  ['SUNLIT_RIVIERA', 295], ['SUNSET_BOARDWALK', 140], ['TACTICAL_OVERLOOK', 75],
  ['MIDNIGHT_HARBOR', 195], ['TACTICAL_OVERLOOK', 64], ['SUNSET_BOARDWALK', 83],
];
let phase = 0;
let seconds = 0;
let forecast = 0;
let playing = false;
let lobbyStart: LobbyThemeId;
let lastTime: LobbyThemeId;

export function advanceWeather(delta: number, inMenu: boolean, lobby: LobbyThemeId, time: 'AUTO' | LobbyThemeId) {
  const dt = Math.min(0.25, Math.max(0, delta));
  if (inMenu) {
    // Hand back the original lobby selection on exit from the automatic cycle.
    const restore = playing && lastTime === lobby;
    playing = false;
    weather.rain = weather.flash = weather.wetness = weather.blend = 0;
    return restore ? lobbyStart : lobby;
  }
  if (!playing) {
    lobbyStart = lobby;
    phase = phases.findIndex(([id]) => id === lobby);
    seconds = forecast = 0;
    playing = true;
  }
  weather.blend = 0;
  if (time === 'AUTO') {
    seconds += dt;
    if (seconds >= phases[phase][1]) {
      seconds -= phases[phase][1];
      phase = (phase + 1) % phases.length;
    }
    const end = phases[phase][1];
    weather.blend = MathUtils.smoothstep(seconds, end - 44, end);
    weather.nextTime = phases[(phase + 1) % phases.length][0];
    lobby = phases[phase][0];
  }
  lastTime = lobby;
  forecast = (forecast + dt) % 580;
  const showers = MathUtils.smoothstep(forecast, 171, 190) * (1 - MathUtils.smoothstep(forecast, 217, 243));
  const storm = MathUtils.smoothstep(forecast, 483, 513) * (1 - MathUtils.smoothstep(forecast, 528, 565));
  const target = weather.mode === 'STORM' ? 1 : weather.mode === 'SHOWERS' ? 0.48
    : weather.mode === 'AUTO' ? storm + showers * 0.48 : 0;
  weather.rain = MathUtils.damp(weather.rain, target, 1.5, dt);
  weather.wetness = MathUtils.damp(weather.wetness, Math.min(1, weather.rain * 1.5), target ? 0.34 : 0.13, dt);
  // Slow, low-contrast pulses of sheet lightning in the strongest squalls.
  weather.flash = Math.exp(-Math.pow(((forecast % 19) - 8) * 3.5, 2)) * MathUtils.smoothstep(weather.rain, 0.86, 1);
  return lobby;
}
