'use strict';
const $=id=>document.getElementById(id),canvas=$('core'),g=canvas.getContext('2d'),spec=$('spectrum'),sg=spec.getContext('2d');
let ctx,analyser,bins,wave,master,stream,source,buffer,started=0,offset=0,mode='demo',playing=false,loading=false,session=0,rafTime=0,angle=-.32,tilt=.58,zoom=1,drag=null,demoNodes=[],gain=1.4,smoothing=.75,energy=0;
const rods=[];for(let x=-15;x<=15;x++)for(let z=-15;z<=15;z++){const r=Math.hypot(x,z);if(r<=15)rods.push({x,z,r,h:0,seed:Math.abs(Math.sin(x*127.1+z*311.7)),idx:0})}$('count').textContent=rods.length;
function size(){for(const c of [canvas,spec]){const rect=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);c.width=Math.round(rect.width*d);c.height=Math.round(rect.height*d);c.getContext('2d').setTransform(d,0,0,d,0,0)}}new ResizeObserver(size).observe(canvas);new ResizeObserver(size).observe(spec);
function point(x,z,h=0){const w=canvas.clientWidth,H=canvas.clientHeight,s=Math.min(w/45,H/37)*zoom,rx=x*Math.cos(angle)-z*Math.sin(angle),rz=x*Math.sin(angle)+z*Math.cos(angle);return[w/2+rx*s,H*.55+rz*s*tilt-h*s]}
function poly(points,fill,stroke){g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=.55;g.stroke()}}
function ring(r,color,width){g.beginPath();for(let i=0;i<=100;i++){const a=i/100*Math.PI*2,p=point(Math.cos(a)*r,Math.sin(a)*r);i?g.lineTo(...p):g.moveTo(...p)}g.strokeStyle=color;g.lineWidth=width;g.stroke()}
function frame(t){const dt=Math.min((t-rafTime)/16.67,3)||1;rafTime=t;const w=canvas.clientWidth,H=canvas.clientHeight;g.clearRect(0,0,w,H);if(analyser&&playing)analyser.getByteFrequencyData(bins);
const gb=window.ITHGame?window.ITHGame.boost():0;let sum=0,peak=0,peakIndex=0;if(playing&&bins)for(let i=0;i<bins.length;i++){sum+=bins[i];if(bins[i]>peak){peak=bins[i];peakIndex=i}}energy=0;if(playing&&wave){analyser.getFloatTimeDomainData(wave);for(const v of wave)energy+=v*v;energy=Math.sqrt(energy/wave.length);}
ring(16.4,'#060b07',20);ring(16.5,'#505948',2);ring(16,'#878969',1);ring(17.3,'#303a2d',1);
for(let i=0;i<80;i++){const a=i/80*Math.PI*2;poly([point(Math.cos(a)*15.7,Math.sin(a)*15.7),point(Math.cos(a+.034)*15.7,Math.sin(a+.034)*15.7),point(Math.cos(a+.034)*16.15,Math.sin(a+.034)*16.15),point(Math.cos(a)*16.15,Math.sin(a)*16.15)],i%2?'#484d31':'#adac64')}
const sorted=[...rods].sort((a,b)=>(a.x*Math.sin(angle)+a.z*Math.cos(angle))-(b.x*Math.sin(angle)+b.z*Math.cos(angle)));
for(const rod of sorted){let amp=0;if(playing&&bins){const hz=45*Math.pow(320,rod.r/15),idx=Math.max(1,Math.min(bins.length-2,Math.round(hz/(ctx.sampleRate/2048))));rod.idx=idx;amp=(bins[idx]+bins[idx-1]+bins[idx+1])/765;amp=Math.min(1,Math.pow(amp,1.7)*gain+gb);}else if(!playing&&mode==='demo'&&!ctx){amp=.10+.20*(.5+.5*Math.sin(rod.r*.6-t*.0007+rod.x*.1))}const target=.07+amp*4.8;rod.h+=(target-rod.h)*(1-Math.pow(.45+smoothing*.53,dt));const {x,z,h}=rod,a=point(x-.44,z-.44,h),b=point(x+.44,z-.44,h),c=point(x+.44,z+.44,h),d=point(x-.44,z+.44,h),a0=point(x-.44,z-.44),b0=point(x+.44,z-.44),c0=point(x+.44,z+.44),d0=point(x-.44,z+.44);
poly([a,a0,b0,b],'#424838','#111910');poly([b,b0,c0,c],`rgb(${55+amp*30},${62+amp*30},${44+amp*20})`,'#141b12');poly([c,c0,d0,d],'#333c2b','#131b11');poly([d,d0,a0,a],'#39432f','#111910');const base=rod.seed>.92?[143,109,81]:rod.seed>.85?[97,118,104]:[139+rod.seed*29,148+rod.seed*22,119+rod.seed*21];poly([a,b,c,d],`rgb(${base[0]+amp*43},${base[1]+amp*40},${base[2]+amp*24})`,'#232d20');const p=point(x,z,h+.01),s=Math.min(w/45,H/37)*zoom;g.beginPath();g.ellipse(p[0],p[1],s*.12,s*.12*tilt,0,0,Math.PI*2);g.fillStyle='#404735';g.fill();if(s>13&&rod.seed>.6){g.fillStyle='#c3c7a3';g.fillRect(p[0]-s*.3,p[1]-s*.19,1,1)}}
const sw=spec.clientWidth,sh=spec.clientHeight;sg.clearRect(0,0,sw,sh);for(let i=0;i<48;i++){let v=playing&&bins?bins[Math.min(bins.length-1,Math.floor(Math.pow(i/47,2)*700))]/255:0;sg.fillStyle=i<12?'#d8b975':i<30?'#c3cf87':'#95b1a1';sg.fillRect(i*sw/48,sh-Math.max(2,v*sh),sw/48-3,Math.max(2,v*sh))}
if(t%150<25){$('level').innerHTML=(playing?Math.round(20*Math.log10(Math.max(energy,.001))):'—')+'<small>dB</small>';$('freq').innerHTML=(playing&&peak>0?Math.round(peakIndex*ctx.sampleRate/2048):'—')+'<small>Hz</small>';if(playing){const seconds=offset+ctx.currentTime-started;$('elapsed').textContent=format(seconds);if(buffer&&mode==='file')$('seek').value=seconds/buffer.duration*100}}requestAnimationFrame(frame)}requestAnimationFrame(frame);
function format(s){return Math.floor(s/60).toString().padStart(2,'0')+':'+Math.floor(s%60).toString().padStart(2,'0')}
async function audio(){if(!ctx){ctx=new AudioContext();analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.75;bins=new Uint8Array(analyser.frequencyBinCount);wave=new Float32Array(analyser.fftSize);master=ctx.createGain();master.gain.value=.4;analyser.connect(master);master.connect(ctx.destination)}await ctx.resume()}
function stop(){session++;loading=false;if(source){source.onended=null;try{source.stop?.()}catch{}source.disconnect();source=null}demoNodes.forEach(n=>{try{n.stop?.();n.disconnect()}catch{}});demoNodes=[];if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}playing=false;update()}
function update(){$('play').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'暂停':'播放');$('demo').classList.toggle('selected',mode==='demo');$('mic').classList.toggle('selected',mode==='mic');$('status').textContent=playing?'运行中 · '+(mode==='demo'?'演示信号':mode==='mic'?'实时输入':'音频分析'):'待机 · '+(mode==='demo'?'演示预览':'已暂停');$('tracksub').textContent=playing?'控制棒随频谱实时响应':'点击播放，启动声场';$('seek').disabled=mode!=='file';}
async function start(){if(loading||playing)return;loading=true;const attempt=++session;try{await audio();if(attempt!==session)return;if(mode==='mic'){const id=++session;loading=true;$('message').textContent='等待麦克风授权…';const s=await navigator.mediaDevices.getUserMedia({audio:true});if(id!==session){s.getTracks().forEach(t=>t.stop());return}stream=s;source=ctx.createMediaStreamSource(s);source.connect(analyser);master.gain.value=0;$('message').textContent='正在监听麦克风；停止或切换输入即可关闭。'}else{master.gain.value=+$('volume').value/100;if(mode==='file'&&buffer){if(offset>=buffer.duration)offset=0;source=ctx.createBufferSource();source.buffer=buffer;source.connect(analyser);source.onended=()=>{stop();offset=0;$('seek').value=0;$('elapsed').textContent='00:00'};source.start(0,offset)}else{[55,82.41,110,164.81,220,329.63,440,659.25].forEach((freq,i)=>{const osc=ctx.createOscillator(),v=ctx.createGain(),lfo=ctx.createOscillator(),lg=ctx.createGain();osc.type=i<3?'triangle':'sine';osc.frequency.value=freq;v.gain.value=.025;lfo.frequency.value=.22+i*.087;lg.gain.value=.023;lfo.connect(lg);lg.connect(v.gain);osc.connect(v);v.connect(analyser);osc.start();lfo.start();demoNodes.push(osc,lfo,v,lg)})}$('message').textContent='音频仅在本机处理，不会上传。'}started=ctx.currentTime;playing=true;update()}catch(e){stop();$('message').textContent=mode==='mic'?'无法访问麦克风，请检查浏览器权限，或导入音频。':'无法播放此音频，请尝试其他文件。'}finally{if(attempt===session||!playing)loading=false}}
$('play').onclick=()=>{if(playing){offset+=ctx.currentTime-started;stop()}else start()};
$('demo').onclick=()=>{stop();mode='demo';offset=0;buffer=null;$('trackname').textContent='REACTOR / 内置信号';$('duration').textContent='DEMO / LOOP';$('elapsed').textContent='00:00';$('seek').value=0;update();start()};
$('mic').onclick=()=>{stop();mode='mic';offset=0;buffer=null;$('trackname').textContent='MIC / 麦克风输入';$('duration').textContent='LIVE';$('elapsed').textContent='00:00';update();start()};
$('upload').onclick=()=>$('file').click();$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;stop();const id=session;loading=true;$('message').textContent='正在读取音频…';try{await audio();const decoded=await ctx.decodeAudioData(await f.arrayBuffer());if(id!==session)return;buffer=decoded;mode='file';offset=0;$('trackname').textContent=f.name;$('duration').textContent=format(buffer.duration);$('elapsed').textContent='00:00';$('seek').value=0;update();loading=false;await start()}catch{$('message').textContent='无法读取该文件，请尝试 MP3 或 WAV 音频。'}finally{loading=false;e.target.value=''}};
$('seek').onchange=()=>{if(mode!=='file'||!buffer)return;const was=playing;stop();offset=+$('seek').value/100*buffer.duration;$('elapsed').textContent=format(offset);if(was)start()};
$('gain').oninput=e=>{gain=+e.target.value;$('gainval').textContent=gain.toFixed(1)+'×'};$('smooth').oninput=e=>{smoothing=+e.target.value/100;$('smoothval').textContent=e.target.value+'%'};$('volume').oninput=e=>{$('volumeval').textContent=e.target.value+'%';if(master&&mode!=='mic')master.gain.setTargetAtTime(+e.target.value/100,ctx.currentTime,.03)};
canvas.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(!drag)return;angle+=(e.clientX-drag.x)*.006;tilt=Math.max(.25,Math.min(.85,tilt+(e.clientY-drag.y)*.002));drag={x:e.clientX,y:e.clientY}};canvas.onpointerup=canvas.onpointercancel=()=>drag=null;canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.65,Math.min(1.5,zoom-e.deltaY*.001))},{passive:false});$('reset').onclick=()=>{angle=-.32;tilt=.58;zoom=1};$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('message').textContent='当前浏览器不支持全屏。'}};document.addEventListener('fullscreenchange',()=>{$('fullscreen').textContent=document.fullscreenElement?'退出全屏 ↙':'全屏 ↗'});window.addEventListener('pagehide',stop);update();
if(document.modelContext?.registerTool){try{Promise.resolve(document.modelContext.registerTool({name:'configure_reactor_response',description:'Adjust the reactor audio visualizer sensitivity and motion smoothing.',inputSchema:{type:'object',properties:{sensitivity:{type:'number',minimum:.3,maximum:3},smoothing:{type:'number',minimum:0,maximum:95}},required:['sensitivity','smoothing'],additionalProperties:false},execute(input){if(!input||!Number.isFinite(input.sensitivity)||input.sensitivity<.3||input.sensitivity>3||!Number.isFinite(input.smoothing)||input.smoothing<0||input.smoothing>95)throw Error('Invalid response settings');$('gain').value=input.sensitivity;$('gain').dispatchEvent(new Event('input'));$('smooth').value=input.smoothing;$('smooth').dispatchEvent(new Event('input'));return{ sensitivity:gain,smoothing:smoothing*100}}})).catch(()=>{})}catch{}}

/* ---------------- 音游模式（score.js + game.js） ----------------
 * 把 start/stop/update 包一层：mode==='game' 时音频交给 game.js 合成，
 * 输出接进同一个 analyser，控制棒照常随谱面起伏；每次击中再加一次脉冲。
 */
window.__reactorStop=function(){stop()};
var __start=start,__stop=stop,__update=update;
start=async function(){
  if(mode!=='game')return __start();
  if(!window.ITHGame)return;
  await audio();
  window.ITHGame.attach(ctx,analyser);
  window.ITHGame.start();
  playing=true;started=ctx.currentTime;update();
};
stop=function(){
  if(window.ITHGame)window.ITHGame.stop();
  __stop();
};
update=function(){
  __update();
  $('game').classList.toggle('selected',mode==='game');
  if(mode==='game'){
    $('status').textContent=playing?'运行中 · 音游':'待机 · 音游';
    $('tracksub').textContent=playing?'控制棒随谱面同步':'点开始，跟着谱子敲';
    $('duration').textContent='02:29';
    if(window.ITHGame)window.ITHGame.mount();
  }else if(window.ITHGame){window.ITHGame.hide()}
};
$('game').onclick=function(){
  __stop();
  mode='game';offset=0;buffer=null;
  $('trackname').textContent="IT'S HAPPENING / 音游";
  $('duration').textContent='02:29';
  $('elapsed').textContent='00:00';
  $('seek').value=0;
  update();
};
