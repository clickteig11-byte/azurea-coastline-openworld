import { CoastScore, driveEnergy } from './coastScore';
import type { RouletteOutcome, VehicleMode } from './worldMath';
import type { WeaponId } from './store';

const ENGINE_PROFILES: Record<Exclude<VehicleMode, 'FOOT'>, { type: OscillatorType; base: number; span: number; cutoff: number; vol: number }> = {
  CAR: { type: 'sawtooth', base: 52, span: 110, cutoff: 340, vol: 0.045 },
  BOAT: { type: 'triangle', base: 42, span: 68, cutoff: 220, vol: 0.05 },
  PLANE: { type: 'sawtooth', base: 85, span: 165, cutoff: 520, vol: 0.04 },
};

class SoundEngine {
  private master: GainNode | null = null;
  private score?: CoastScore;
  private scoreTimer?: number;
  private clubUntil=0;
  private pianoUntil=0;
  private air?: {gain:GainNode; filter:BiquadFilterNode};
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private tireOsc: OscillatorNode | null = null;
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private waveNoise: AudioBuffer | null = null;
  private muted = false;
  private userUnlocked = false;
  private audioDisabled = false;
  private resuming = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.userUnlocked = true;
        this.ensureContext();
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
        window.removeEventListener('touchstart', unlock);
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || this.audioDisabled || !this.userUnlocked || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) {
          this.audioDisabled = true;
          return null;
        }
        this.ctx = new Ctx();
        this.master=this.ctx.createGain();
        const limiter=this.ctx.createDynamicsCompressor();
        limiter.threshold.value=-9;
        limiter.knee.value=6;
        limiter.ratio.value=10;
        limiter.attack.value=.003;
        limiter.release.value=.17;
        this.master.connect(limiter).connect(this.ctx.destination);
        this.ctx.onstatechange = () => {
          if (this.ctx?.state === 'closed') this.audioDisabled = true;
        };
      }
      if (this.ctx.state === 'suspended' && !this.resuming) {
        this.resuming = true;
        void this.ctx
          .resume()
          .catch(() => {
            this.audioDisabled = true;
            void this.ctx?.close().catch(() => {});
            this.ctx = null;
          })
          .finally(() => {
            this.resuming = false;
          });
      }
      return this.ctx?.state === 'running' ? this.ctx : null;
    } catch {
      this.audioDisabled = true;
      return null;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      if(this.ctx && this.master){
        this.master.gain.setTargetAtTime(this.muted?0:1,this.ctx.currentTime,.015);
        if(this.muted)this.stopScene();
      }
      if (this.muted && this.engineGain && this.ctx) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      if (this.muted && this.ctx && this.tireGain) this.tireGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    } catch {
      /* ignore closed audio context */
    }
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public stopScene(){
    if(this.scoreTimer!==undefined)window.clearInterval(this.scoreTimer);
    this.scoreTimer=undefined;
    this.score?.update(0,0);
    if(this.air && this.ctx)this.air.gain.gain.setTargetAtTime(0,this.ctx.currentTime,.05);
  }

  public updateScene(mode:VehicleMode,speed:number,music:number,menu:boolean,room=0){
    const ctx=this.ensureContext();
    if(!ctx || !this.master)return;
    const now=ctx.currentTime;
    const club=now<this.clubUntil;
    if(music>0){
      this.score??=new CoastScore(ctx,this.master);
      const level=music*(menu?.32:now<this.pianoUntil?.09:club?1.12:.84);
      this.score.update(level,driveEnergy(mode,speed,club));
      if(this.scoreTimer===undefined){
        this.score.schedule();
        this.scoreTimer=window.setInterval(()=>this.score?.schedule(),85);
      }
    }else if(this.scoreTimer!==undefined){
      this.score?.update(0,0);
      window.clearInterval(this.scoreTimer);
      this.scoreTimer=undefined;
    }
    // A continuously filtered stereo bed gives speed a texture independent of engine pitch.
    if(!this.air){
      const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      const buffer=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
      for(let channel=0;channel<2;channel++){
        const samples=buffer.getChannelData(channel);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      }
      source.buffer=buffer;
      source.loop=true;
      filter.type='lowpass';
      filter.Q.value=-3;
      gain.gain.value=0;
      source.connect(filter).connect(gain).connect(this.master);
      source.start();
      this.air={gain,filter};
    }
    const rush=Math.min(1,Math.abs(speed)/(mode==='BOAT'?72:mode==='FOOT'?42:150));
    const level=mode==='BOAT'?.025+.10*rush:mode==='PLANE'?.035+.12*rush:.064*rush*rush;
    this.air.filter.frequency.setTargetAtTime((240+rush*(mode==='BOAT'?2350:970))*(1-.58*room),now,.21);
    this.air.gain.gain.setTargetAtTime(menu?0:level*(1-.66*room)+room*.012,now,.18);
  }

  public updateEngine(mode: VehicleMode, speedKmh: number): void {
    if (mode === 'FOOT') {
      try {
        if (this.engineGain && this.ctx && this.ctx.state === 'running') {
          this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
        }
      } catch {
        /* ignore */
      }
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }
    try {
      if (!this.engineOsc || !this.engineGain || !this.engineFilter) {
        this.engineOsc = ctx.createOscillator();
        this.engineFilter = ctx.createBiquadFilter();
        this.engineGain = ctx.createGain();
        this.engineFilter.type = 'lowpass';
        this.engineGain.gain.value = 0;
        this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master!);
        this.engineOsc.start();
      }
      const now = ctx.currentTime;
      const s = Math.min(Math.abs(speedKmh) / 140, 1.5);
      const cfg = ENGINE_PROFILES[mode];
      this.engineOsc.type = cfg.type;
      this.engineOsc.frequency.setTargetAtTime(cfg.base + s * cfg.span, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(cfg.cutoff + s * 240, now, 0.08);
      this.engineGain.gain.setTargetAtTime(cfg.vol * (0.4 + s * 0.6), now, 0.08);
    } catch {
      this.audioDisabled = true;
    }
  }

  public playGunshot(weaponId: WeaponId = 'AR'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (weaponId === 'SNIPER') {
      this.tone(ctx, 180, 'sawtooth', 0, 0.22, 0.16);
      this.tone(ctx, 90, 'triangle', 0.02, 0.35, 0.18);
    } else if (weaponId === 'SHOTGUN') {
      this.tone(ctx, 130, 'square', 0, 0.18, 0.16);
      this.tone(ctx, 75, 'sawtooth', 0.01, 0.24, 0.15);
    } else if (weaponId === 'RPG') {
      this.tone(ctx, 95, 'sawtooth', 0, 0.42, 0.18);
      this.tone(ctx, 55, 'sine', 0.04, 0.5, 0.2);
    } else if (weaponId === 'MINIGUN') {
      this.tone(ctx, 260, 'sawtooth', 0, 0.06, 0.11);
    } else {
      this.tone(ctx, 220, 'sawtooth', 0, 0.09, 0.13);
    }
  }

  // The spool unwinds quickly, then slows before the float touches down.
  public playReel():void {
    const ctx=this.ensureContext();
    if(!ctx)return;
    let delay=0;
    for(let i=0;i<10;i++){
      this.tone(ctx,1210-42*i,'triangle',delay,.033,.026-.0016*i);
      delay+=.023+.005*i;
    }
  }

  public playActionClick(seated:boolean):void {
    const ctx=this.ensureContext();
    if(!ctx)return;
    this.tone(ctx,seated?328:214,'triangle',0,.065,.077);
    this.tone(ctx,seated?1520:940,'square',.009,.026,.027);
    this.tone(ctx,seated?788:510,'triangle',.022,.037,.041);
  }

  public playDistantShot(level: number): void {
    const ctx = this.ensureContext();
    if (ctx) this.tone(ctx, 149, 'triangle', 0, 0.11, Math.max(0.006, level * 0.045));
  }

  public playHitMarker(eliminated = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.tone(ctx, 1480, 'triangle', 0, 0.07, 0.12);
    if (eliminated) {
      [587.33, 880, 1174.66].forEach((f, i) => this.tone(ctx, f, 'sine', 0.05 + i * 0.06, 0.24, 0.14));
    }
  }

  public playParachuteDeploy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [330, 440, 659.25].forEach((f, i) => this.tone(ctx, f, 'sine', i * 0.07, 0.3, 0.09));
  }

  // The start and wide passes get one short ping. Center hits add a
  // brighter answer that rises with the streak, below the finish fanfare.
  public playSprintGate(streak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.tone(ctx, 659.25, 'sine', 0, .16, .075);
    if (streak > 0) {
      const notes = [830.61, 987.77, 1108.73, 1318.5, 1661.22];
      this.tone(ctx, notes[Math.min(streak, notes.length)-1], 'sine', .072, .23, .082);
    }
  }

  public playChipPickup(isAerial = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    (isAerial ? [1046.5, 1318.5, 1568, 2093] : [987.77, 1318.5]).forEach((f, i) => this.tone(ctx, f, 'sine', i * 0.055, 0.22, 0.09));
  }

  public playRouletteFanfare(outcome: RouletteOutcome = 'GREEN_00'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const chord = outcome === 'RED' ? [440, 554.37, 659.25, 880] : outcome === 'BLACK' ? [392, 466.16, 587.33, 783.99] : [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => this.tone(ctx, f, 'triangle', i * 0.09, 0.45, 0.08));
  }

  public playHullImpact(severity:number){
    const ctx=this.ensureContext();
    if(!ctx)return;
    const force=Math.max(.1,Math.min(1,severity));
    this.tone(ctx,87-force*31,'sine',0,.23,.18+.16*force);
    this.tone(ctx,178,'triangle',.015,.10,.07+.045*force);
    this.playSurface('water',.42+.57*force);
  }

  public playCrash(intensity = 0.6, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const clamped = Math.max(0.15, Math.min(1.0, intensity));
    // Low-end rigid impact thud + metallic crunch overtones
    this.tone(ctx, 88 - clamped * 32, 'sawtooth', 0, 0.14 + clamped * 0.18, 0.14 + clamped * 0.14);
    this.tone(ctx, 54, 'triangle', 0.01, 0.22 + clamped * 0.2, 0.18 + clamped * 0.12);
    // A short tearing transient followed by small impacts from settling trim.
    // Reuse the unfiltered noise buffer shared with footsteps.
    const noise=this.surfaceNoise(ctx);
    const output=ctx.createStereoPanner();
    output.pan.value=Math.max(-.8,Math.min(.8,pan));
    output.connect(this.master!);
    const now=ctx.currentTime;
    for(let i=0;i<(clamped>.52?3:1);i++){
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      const start=now+[0,.073,.151][i],duration=i ? .053 : .09+.12*clamped;
      source.buffer=noise;
      filter.type='bandpass';
      filter.Q.value=i?3.6:1.3;
      filter.frequency.setValueAtTime([3200,1810,2660][i],start);
      filter.frequency.exponentialRampToValueAtTime(i?960:380,start+duration);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime((.13+.44*clamped)/(1+i*1.7),start+.003);
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      source.connect(filter).connect(gain).connect(output);
      source.start(start,Math.random()*.17);
      source.stop(start+duration);
    }
  }

  public playCoastal(kind: 'duck' | 'spring' | 'ball' | 'photo' | 'wheel' | 'hydro' | 'chirp' | 'honk') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (kind === 'hydro' || kind === 'photo' || kind === 'chirp') {
      this.playSurface(kind === 'hydro' ? 'water' : 'step', kind === 'hydro' ? 1.4 : 0.8);
    }
    if (kind === 'duck') {
      const oscillator = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(151, now);
      oscillator.frequency.exponentialRampToValueAtTime(81, now + 0.51);
      filter.type = 'bandpass';
      filter.Q.value = 4.8;
      filter.frequency.setValueAtTime(880, now);
      filter.frequency.exponentialRampToValueAtTime(310, now + 0.52);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      oscillator.connect(filter).connect(gain).connect(this.master!);
      oscillator.start(now);
      oscillator.stop(now + 0.6);
      this.tone(ctx, 76, 'triangle', 0.06, 0.52, 0.11);
      return;
    }
    const cues = {
      spring: [145, 310, 480], ball: [310, 190], photo: [1340, 920],
      wheel: [460, 540, 635, 740, 860, 1020], hydro: [115, 260, 490],
      chirp: [694, 318], honk: [214, 287],
    };
    const accent = kind === 'wheel' ? 0.105 : 0.045;
    cues[kind].forEach((hz, index) => this.tone(ctx, hz, kind === 'photo' ? 'square' : 'triangle',
      index * accent, kind === 'honk' ? 0.32 : kind === 'photo' ? 0.038 : 0.15, kind === 'spring' ? 0.11 : 0.063));
  }

  public playActivity(kind: 'zipline' | 'turbo' | 'hoop' | 'relic' | 'firework', intensity = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (kind === 'relic' || kind === 'hoop') {
      const pitch = kind === 'hoop' ? 440 * 2 ** ((intensity - 1) / 8) : 590;
      [1, 1.25, 1.5, 2].forEach((interval, index) =>
        this.tone(ctx, pitch * interval, 'sine', index * 0.075, 0.26, 0.09));
      if (kind === 'relic') return;
    }
    const duration = kind === 'zipline' ? intensity : kind === 'firework' ? 0.62 : 0.82;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.36), ctx.sampleRate);
    const noise = buffer.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
    const sound = ctx.createBufferSource();
    sound.buffer = buffer;
    sound.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = kind === 'firework' ? 'lowpass' : 'bandpass';
    filter.Q.value = 0.56;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    filter.frequency.setValueAtTime(kind === 'firework' ? 620 : 450, t);
    filter.frequency.exponentialRampToValueAtTime(kind === 'firework' ? 92 : 1750, t + duration * 0.65);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(kind === 'firework' ? 0.22 : kind === 'zipline' ? 0.12 : 0.18, t + (kind === 'firework' ? 0.018 : 0.16));
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    sound.connect(filter).connect(gain).connect(this.master!);
    sound.start(t);
    sound.stop(t + duration);
    if (kind === 'firework') this.tone(ctx, 48 + intensity * 4, 'sine', 0, 0.46, 0.16);
  }

  private surfaceNoise(ctx:AudioContext){
    if (!this.waveNoise) {
      this.waveNoise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.45), ctx.sampleRate);
      const samples = this.waveNoise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    return this.waveNoise;
  }

  public footstep(foot:number,speed:number,room=0){
    const effort=Math.min(1,speed/9.6);
    this.playSurface('step',.31+.55*effort,foot,room);
  }

  public playSurface(kind: 'water' | 'landing' | 'step', energy: number, foot=0, room=0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const volume = ctx.createGain();
      const now = ctx.currentTime;
      const duration = kind === 'water' ? 0.24 : kind === 'landing' ? 0.19 : 0.135;
      const output=foot ? ctx.createStereoPanner() : null;
      if(output){
        output.pan.value=foot*.16;
        output.connect(this.master!);
        // One early wall reflection. No feedback or persistent room nodes.
        if(room>0){
          const wall=ctx.createDelay(.1),bounce=ctx.createGain();
          wall.delayTime.value=.039+foot*.005;
          bounce.gain.value=.24*room;
          output.connect(wall).connect(bounce).connect(this.master!);
        }
        // A short heel impact followed by a softer scrape as the foot settles.
        const heel=ctx.createOscillator(),body=ctx.createGain();
        heel.frequency.setValueAtTime(132+foot*5+Math.random()*7+room*38,now);
        heel.frequency.exponentialRampToValueAtTime(59,now+.074);
        body.gain.value=0;
        body.gain.setValueAtTime(0,now);
        body.gain.linearRampToValueAtTime(energy*.058,now+.006);
        body.gain.exponentialRampToValueAtTime(.00001,now+.12);
        heel.connect(body).connect(output);
        heel.start(now);
        heel.stop(now+.125);
      }
      source.buffer = this.surfaceNoise(ctx);
      source.playbackRate.value=.92+Math.random()*.16;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(kind === 'water' ? 1700 : kind === 'landing' ? 530 : 820+room*530, now);
      filter.frequency.exponentialRampToValueAtTime(kind === 'water' ? 470 : 115, now + duration);
      volume.gain.value=0;
      volume.gain.setValueAtTime(0,now);
      volume.gain.linearRampToValueAtTime(Math.max(.002,Math.min(.19,energy*(kind==='step'?.09:.11))),now+.004);
      if(foot){
        volume.gain.exponentialRampToValueAtTime(energy*.012,now+.03);
        volume.gain.linearRampToValueAtTime(energy*.049,now+.052);
      }
      volume.gain.exponentialRampToValueAtTime(0.001, now + duration);
      source.connect(filter).connect(volume).connect(output??this.master!);
      source.start(now,Math.random()*.15);
      source.stop(now + duration);
      if (kind === 'landing') this.tone(ctx, 58, 'sine', 0, 0.16, Math.min(0.16, energy * 0.095));
    } catch {
      this.audioDisabled = true;
    }
  }

  public setMuted(muted: boolean) {
    if (this.isMuted() !== muted) this.toggleMute();
  }

  public playSwing() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.tone(ctx, 185, 'triangle', 0, 0.09, 0.027);
    this.tone(ctx, 104, 'triangle', 0.035, 0.09, 0.045);
  }

  public updateTires(pressure: number, speed: number) {
    if (!this.tireOsc && pressure <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (!this.tireOsc || !this.tireGain || !this.tireFilter) {
        this.tireOsc = ctx.createOscillator();
        this.tireOsc.type = 'sawtooth';
        this.tireGain = ctx.createGain();
        this.tireGain.gain.value = 0;
        this.tireFilter = ctx.createBiquadFilter();
        this.tireFilter.type = 'bandpass';
        this.tireFilter.Q.value = 0.76;
        this.tireOsc.connect(this.tireFilter).connect(this.tireGain).connect(this.master!);
        this.tireOsc.start();
      }
      const now = ctx.currentTime;
      this.tireOsc.frequency.setTargetAtTime(470 + speed * 6.4 + pressure * 250, now, 0.065);
      this.tireFilter.frequency.setTargetAtTime(900 + pressure * 1200, now, 0.065);
      this.tireGain.gain.setTargetAtTime(Math.min(0.056, pressure * 0.057), now, 0.055);
    } catch {
      this.audioDisabled = true;
    }
  }

  public playConstruction(material: 'Wood' | 'Stone' | 'Metal') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const pitch = material === 'Wood' ? 171 : material === 'Stone' ? 129 : 411;
    this.tone(ctx, pitch, 'triangle', 0, 0.13, 0.095);
    this.tone(ctx, pitch * 0.48, 'sine', 0.035, 0.16, 0.06);
    if (material === 'Metal') this.tone(ctx, 887, 'triangle', 0.018, 0.2, 0.045);
  }

  public playRepair(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(ctx, f, 'sine', i * 0.055, 0.18, 0.09);
    });
  }

  public clubBeat(){
    if(this.ctx)this.clubUntil=this.ctx.currentTime+.65;
  }
  public piano(){
    const ctx=this.ensureContext();
    if(!ctx)return;
    this.pianoUntil=ctx.currentTime+2.4;
    [220,329.63,440,493.88,523.25,659.25,587.33,493.88,329.63,440].forEach((f,i)=>{
      this.tone(ctx,f,'triangle',i*.17,.61,.063);
      this.tone(ctx,f*2,'sine',i*.17,.23,.025);
    });
  }

  private tone(ctx: AudioContext, freq: number, type: OscillatorType, delay: number, dur: number, peak: number): void {
    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(this.master!);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      this.audioDisabled = true;
    }
  }
}

export const soundEngine = new SoundEngine();
