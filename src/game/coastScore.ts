import type { VehicleMode } from './worldMath';

// Original 16-bar cue. A single transport keeps the electric keys, bass,
// answering plucks and percussion in phase when the player changes vehicles.
export const stepSeconds=60/100/4;
export const phraseSteps=16*16;
const chords=[
  [38,53,57,60,64],[38,53,57,62,65],[34,53,57,62,65],[34,53,55,60,62],
  [41,52,55,60,64],[36,52,55,58,62],[31,50,53,57,58],[33,52,55,61,64],
  [38,53,57,60,64],[41,53,57,60,67],[34,50,53,57,60],[36,52,55,62,65],
  [31,53,57,58,62],[34,53,57,60,65],[33,52,55,62,64],[33,52,55,61,64],
];
const answers=[
  [2,69,9,72,14,76],[6,74,11,69],[3,65,10,69,12,72],[7,67],
  [2,76,8,79,11,72],[5,70,10,67],[3,69,6,70,13,74],[8,73,14,64],
  [0,65,7,69,10,76],[3,79,9,81,14,72],[6,74,10,69],[2,67,7,64],
  [2,70,8,74,11,77],[6,76,13,72],[3,74,6,69,11,67],[2,64,9,61],
];

export function driveEnergy(mode:VehicleMode,speed:number,club:boolean){
  if(club)return 1;
  return Math.min(1,mode==='FOOT'?Math.abs(speed)/95:.24+Math.abs(speed)/125);
}

export class CoastScore {
  private mix:GainNode;
  private echo:DelayNode;
  private hiss:AudioBuffer;
  private keys:PeriodicWave;
  private index=0;
  private next=0;
  private volume=0;
  private energy=0;

  private ctx:BaseAudioContext;
  constructor(ctx:BaseAudioContext,output:AudioNode){
    this.ctx=ctx;
    this.mix=ctx.createGain();
    this.mix.gain.value=0;
    this.mix.connect(output);
    this.echo=ctx.createDelay();
    this.echo.delayTime.value=stepSeconds*3;
    const tap=ctx.createGain();
    tap.gain.value=.24;
    const low=ctx.createBiquadFilter();
    low.frequency.value=2400;
    this.echo.connect(low).connect(tap).connect(this.mix);
    tap.connect(this.echo);
    this.keys=ctx.createPeriodicWave(new Float32Array(7),new Float32Array([0,1,.31,.09,.045,0,.019]));
    this.hiss=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.25),ctx.sampleRate);
    const data=this.hiss.getChannelData(0);
    let seed=373;
    for(let i=0;i<data.length;i++){
      seed=Math.imul(seed,1664525)+1013904223|0;
      data[i]=seed/2147483648;
    }
  }

  update(volume:number,energy:number){
    if(this.volume!==volume){
      this.mix.gain.setTargetAtTime(volume,this.ctx.currentTime,volume===0?.04:.26);
      this.volume=volume;
    }
    this.energy=energy;
  }

  // Schedule on the audio clock. Skip missed beats after a tab suspension.
  schedule(horizon=.32){
    const now=this.ctx.currentTime;
    if(!this.volume){this.next=0;return;}
    if(!this.next)this.next=now+.04;
    if(this.next<now){
      const skip=Math.ceil((now-this.next)/stepSeconds);
      this.index=(this.index+skip)%phraseSteps;
      this.next+=skip*stepSeconds;
    }
    while(this.next<now+horizon){
      this.playStep(this.index,this.next);
      this.next+=stepSeconds;
      this.index=(this.index+1)%phraseSteps;
    }
  }

  private voice(source:AudioScheduledSourceNode,t:number,attack:number,length:number,peak:number,pan:number,send=false,filter?:BiquadFilterNode){
    const amp=this.ctx.createGain();
    // Silence the first sample even when a hit starts on a render block boundary.
    amp.gain.value=0;
    const stereo=this.ctx.createStereoPanner();
    stereo.pan.value=pan;
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(peak,t+attack);
    amp.gain.exponentialRampToValueAtTime(.00001,t+length);
    amp.gain.linearRampToValueAtTime(0,t+length+.01);
    if(filter)source.connect(filter);
    (filter??source).connect(amp).connect(stereo).connect(this.mix);
    if(send)stereo.connect(this.echo);
    source.start(t);
    source.stop(t+length+.02);
  }

  private note(key:number,t:number,length:number,level:number,pan:number,bass=false){
    const osc=this.ctx.createOscillator();
    if(!bass)osc.setPeriodicWave(this.keys);
    osc.frequency.value=440*2**((key-69)/12);
    this.voice(osc,t,bass?.012:length>2?.09:.008,length,level,pan,!bass);
  }

  private playStep(index:number,t:number){
    const bar=index>>4, s=index%16;
    const chord=chords[bar], riff=answers[bar], e=this.energy;
    if(!s)for(let j=1;j<5;j++)this.note(chord[j],t+.018*j,3.7,.052,(j-2.5)*.34);
    if(!s || s===10 || (e>.55 && s===7)){
      this.note(chord[0]+(s===7?12:0),t,s===0?1.92:.89,.115+e*.045,0,true);
    }
    for(let j=0;j<riff.length;j+=2)if(riff[j]===s){
      this.note(riff[j+1],t+.014,1.5,.09,bar%2?.34:-.34);
    }
    if(!s || s===8 || (e>.47 && s%4===0)){
      const kick=this.ctx.createOscillator();
      kick.frequency.setValueAtTime(135,t);
      kick.frequency.exponentialRampToValueAtTime(46,t+.084);
      this.voice(kick,t,.004,.42,.054+e*.21,0);
    }
    const clap=s===4 || s===12;
    if(clap || s%4===2 || (e>.72 && s%4===3)){
      const noise=this.ctx.createBufferSource(),filter=this.ctx.createBiquadFilter();
      noise.buffer=this.hiss;
      noise.playbackRate.value=.93+.04*(index%5);
      filter.type=clap?'bandpass':'highpass';
      filter.frequency.value=clap?1560:7200;
      this.voice(noise,t+(clap?.012:.006),.002,clap?.19:.082,(clap?.12:.055)*(.18+e),clap?0:s%8<4?.46:-.46);
    }
  }
}
