// Find clips whose statements end with an unnatural rise in pitch ("uptalk").
// For every pause ≥ 220 ms and the clip end, compare the pitch of the last voiced ~120 ms with the clip's median pitch.
// Questions (segment text ends with '?') are skipped. node tts/pitch.cjs [ratio=1.22] [file…]  → tts/pitch.json
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const ROOT=path.join(__dirname,'..'),SR=16000;
const {jobs}=JSON.parse(fs.readFileSync(__dirname+'/jobs.json','utf8'));
const LIM=+(process.argv[2]||1.22),only=process.argv.slice(3);
function pcm(f){const b=execFileSync('ffmpeg',['-v','quiet','-i',f,'-ac','1','-ar',String(SR),'-f','f32le','-'],{maxBuffer:1<<26});return new Float32Array(b.buffer,b.byteOffset,b.length/4)}
function track(x){const W=640,H=160,out=[];// 40 ms window, 10 ms hop
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 for(let s=0;s+W<x.length;s+=H){let e=0;for(let i=0;i<W;i++)e+=x[s+i]*x[s+i];const rms=Math.sqrt(e/W);
  if(rms<peak*0.06){out.push(0);continue}
  let best=0,bl=0;for(let l=Math.floor(SR/500);l<=Math.floor(SR/70);l++){let c=0,a=0,b=0;for(let i=0;i<W-l;i++){c+=x[s+i]*x[s+i+l];a+=x[s+i]*x[s+i];b+=x[s+i+l]*x[s+i+l]}c/=Math.sqrt(a*b)+1e-9;if(c>best){best=c;bl=l}}
  out.push(best>0.6?SR/bl:0)}
 return out}
const med=a=>{const s=[...a].sort((p,q)=>p-q);return s[Math.floor(s.length/2)]||0};
function analyse(file,text){
 const p=track(pcm(file));const voiced=p.filter(v=>v>0);if(voiced.length<10)return null;
 // fix octave jumps against the median
 const m=med(voiced);const q=p.map(v=>!v?0:v>1.8*m?v/2:v<0.55*m?v*2:v);
 // segment ends: last voiced frame before ≥22 unvoiced frames, plus the final voiced frame
 const ends=[];let last=-1,gap=0;q.forEach((v,i)=>{if(v){if(gap>=22&&last>=0)ends.push(last);last=i;gap=0}else gap++});if(last>=0)ends.push(last);
 // map segment ends to sentences: keep only as many ends as the text has sentence ends (latest ones win)
 const sents=text.split(/(?<=[.!?])\s+/);
 const res=[];ends.slice(-sents.length).forEach((e,k)=>{const st=sents[sents.length-Math.min(ends.length,sents.length)+k]||'';
  const tail=[];for(let i=e;i>=0&&tail.length<12;i--)if(q[i])tail.push(q[i]);
  const body=q.slice(Math.max(0,e-60),e-12).filter(v=>v);const ref=body.length>5?med(body):m;
  res.push({st,ratio:+(med(tail)/ref).toFixed(2),q:/\?$/.test(st)})});
 return {m:Math.round(m),res}}
const worstOf=a=>a?Math.max(0,...a.res.filter(r=>!r.q).map(r=>r.ratio)):0;
module.exports={analyse,worstOf,LIM};
if(require.main!==module)return;
const out=[];
for(const j of jobs){if(only.length&&!only.includes(j.f))continue;const f=path.join(ROOT,'audio',j.f);if(!fs.existsSync(f))continue;
 const a=analyse(f,j.text);if(!a)continue;const bad=a.res.filter(r=>!r.q&&r.ratio>=LIM);
 out.push({f:j.f,voice:j.voice,text:j.text,m:a.m,worst:Math.max(0,...a.res.filter(r=>!r.q).map(r=>r.ratio)),bad:bad.map(b=>b.st+' '+b.ratio)})}
fs.writeFileSync(__dirname+'/pitch.json',JSON.stringify(out,null,1));
const flag=out.filter(o=>o.bad.length);const by={};flag.forEach(o=>by[o.voice]=(by[o.voice]||0)+1);
console.log('analysed',out.length,'flagged',flag.length,JSON.stringify(by));
flag.sort((a,b)=>b.worst-a.worst).slice(0,60).forEach(o=>console.log(o.f,o.voice.padEnd(8),o.worst,'|',o.text,'|',o.bad.join(' ; ')));
