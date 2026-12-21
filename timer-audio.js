"use strict";
// Notes in Hz and total length in seconds. The same renderer supplies the WAV previews.
const timerSounds = (() => {
  const cues = {
    prep: [[660,660],.42], warning3:[[930],.09], warning2:[[1050],.09], warning1:[[1180],.09],
    work:[[690,1035],.32], rest:[[780,520],.36], break:[[495,495,660],.52],
    cool:[[784,659,523],.54], done:[[523,659,784,1046],.94], alarm:[[988,740,988],.81]
  };
  const profiles = {
    hall:{pitch:1,level:.68}, gong:{pitch:.74,level:.81},
    digital:{pitch:1.26,level:.57}, soft:{pitch:.79,level:.3}, silent:{pitch:1,level:0}
  };
  function render(profile,event,rate=44100){
    const {pitch,level}=profiles[profile];
    const [notes,length]=cues[event];
    const samples=new Float32Array(Math.round(rate*length));
    const span=length/notes.length;
    for(let i=0;i<samples.length;i++){
      const index=Math.floor(i/rate/span);
      const time=i/rate-index*span;
      const angle=2*Math.PI*notes[index]*pitch*time;
      const envelope=Math.min(1,time/.006,Math.max(0,(span*.94-time)/.024));
      let wave;
      if(profile==="gong"){
        wave=.52*Math.sin(angle)+.28*Math.sin(2.37*angle)+.2*Math.sin(3.91*angle);
        wave*=Math.exp(-3*time/span);
      }else if(profile==="digital"){
        wave=.72*Math.sin(angle)+.28*Math.sin(3*angle);
        if(time/span>.48 && time/span<.58) wave*=Math.cos(10*Math.PI*(time/span-.48))**2;
      }else if(profile==="soft"){
        wave=Math.sin(angle)*Math.exp(-2*time/span);
      }else{
        wave=.7*Math.sin(angle)+.2*Math.sin(2*angle)+.1*Math.sin(3*angle);
      }
      samples[i]=wave*envelope*level;
    }
    return samples;
  }
  return {render,profiles,cues};
})();

function createTimerOutput(platform){
  const speech=platform.speechSynthesis;
  const words={prep:"Bereit",work:"Start",rest:"Pause",break:"Satzpause",cool:"Ausklang",done:"Training beendet",alarm:"Zeit abgelaufen"};
  const countdown="Countdown-Piep-A.wav", triple="Dreifachgong-B.wav";
  const sportSamples={work:"Trillerpfeife-B.wav",rest:"Boxgong-B.wav",break:triple,done:triple,
    warning3:countdown,warning2:countdown,warning1:countdown};
  const recordings=new Map();
  const decoded=new Map();
  if(platform.fetch){
    for(const file of new Set(Object.values(sportSamples))){
      recordings.set(file,platform.fetch("./audio/timer/"+file)
        .then(response=>response.ok?response.arrayBuffer():null).catch(()=>null));
    }
  }
  let context,source,utterance,serial=0;
  function sampleBuffer(file){
    if(!recordings.has(file)) return;
    if(!decoded.has(file)){
      decoded.set(file,recordings.get(file)
        .then(bytes=>bytes?context.decodeAudioData(bytes):null).catch(()=>null));
    }
    return decoded.get(file);
  }
  function localVoice(){
    return speech?.getVoices().find(v=>v.localService && /^de([-_]|$)/i.test(v.lang));
  }
  function stop(){
    ++serial;
    if(source){source.stop();source=null;}
    if(utterance){utterance=null;speech.cancel();}
  }
  function unlock(){
    try{
      context??=new (platform.AudioContext || platform.webkitAudioContext)();
      if(context.state!=="running") context.resume().catch(()=>{});
      for(const file of recordings.keys()) sampleBuffer(file);
    }catch{ /* Timer keeps running on devices without Web Audio. */ }
  }
  function play(event,options){
    stop();
    const {profile,volume,voice}=options;
    if(!volume || profile==="silent") return;
    const token=serial;
    const started=Date.now();
    function tone(recording){
      if(serial!==token || context?.state!=="running" || Date.now()-started>300) return;
      let buffer=recording;
      if(!buffer){
        const samples=timerSounds.render(profile,event);
        buffer=context.createBuffer(1,samples.length,44100);
        buffer.getChannelData(0).set(samples);
      }
      const gain=context.createGain();
      gain.gain.value=volume/100;
      source=context.createBufferSource();
      source.buffer=buffer;
      source.connect(gain);
      gain.connect(context.destination);
      source.onended=()=>{if(serial===token) source=null;};
      source.start();
    }
    function playTone(){
      if(serial!==token || context?.state!=="running") return;
      const sample=profile==="hall" && sampleBuffer(sportSamples[event]);
      if(sample) sample.then(tone);
      else tone();
    }
    const selected=voice && words[event] && localVoice();
    if(selected && platform.SpeechSynthesisUtterance){
      const item=new platform.SpeechSynthesisUtterance(words[event]);
      item.voice=selected;
      item.lang=selected.lang;
      item.volume=volume/100;
      item.onend=()=>{if(utterance===item) utterance=null;};
      item.onerror=()=>{if(utterance===item){utterance=null;playTone();}};
      utterance=item;
      try{speech.speak(item);return;}catch{utterance=null;}
    }
    if(context?.state==="suspended" || context?.state==="interrupted") context.resume().then(playTone).catch(()=>{});
    else playTone();
  }
  return {unlock,play,stop,localVoice};
}
