// Generate the clips in tts/jobs.json with ElevenLabs (eleven_flash_v2_5 = ½ credit per char) → audio/*.mp3
// Uses the logged-in ElevenLabs tab in the debug Chrome (port 9333); the bearer token is sniffed from its requests.
// Skips clips that already exist. node tts/gen.cjs   (env REDO='c001|c002' to regenerate some)
const pp=require('D:/Web Homework/yumi-art/node_modules/puppeteer-core');
const fs=require('fs'),path=require('path');
const OUT=path.join(__dirname,'..','audio');fs.mkdirSync(OUT,{recursive:true});
const {jobs}=JSON.parse(fs.readFileSync(__dirname+'/jobs.json','utf8'));
const redo=process.env.REDO?process.env.REDO.split('|'):[];
async function token(p){let tok=null;const on=r=>{const a=r.headers().authorization;if(!tok&&a&&/elevenlabs\.io/.test(r.url())&&a.startsWith('Bearer '))tok=a};
 p.on('request',on);await p.reload({waitUntil:'networkidle2',timeout:60000}).catch(()=>{});for(let i=0;i<20&&!tok;i++)await new Promise(r=>setTimeout(r,500));p.off('request',on);return tok}
(async()=>{
 const b=await pp.connect({browserURL:'http://127.0.0.1:9333',protocolTimeout:180000});
 const p=(await b.pages()).find(x=>x.url().includes('elevenlabs.io/app'));if(!p)throw new Error('open elevenlabs.io/app in Chrome 9333');
 let tok=await token(p);if(!tok)throw new Error('no token – log in to ElevenLabs');
 const todo=jobs.filter(j=>redo.includes(j.f.replace('.mp3',''))||!fs.existsSync(path.join(OUT,j.f)));
 console.log('todo',todo.length,'of',jobs.length);let ok=0,fail=0,stop=false;
 const one=async j=>{for(let tries=0;tries<4&&!stop;tries++){
  const r=await p.evaluate(async(T,vid,text)=>{const res=await fetch(`https://api.us.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_64`,{method:'POST',headers:{Authorization:T,'Content-Type':'application/json',Accept:'audio/mpeg'},
    body:JSON.stringify({text,model_id:'eleven_flash_v2_5',language_code:'en',voice_settings:{stability:0.5,similarity_boost:0.75,style:0.1,use_speaker_boost:true}})});
   if(!res.ok)return {st:res.status,err:(await res.text()).slice(0,200)};
   const buf=new Uint8Array(await res.arrayBuffer());let s='';for(let k=0;k<buf.length;k+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(k,k+0x8000));return {b64:btoa(s)}},tok,j.vid,j.text);
  if(r.b64){fs.writeFileSync(path.join(OUT,j.f),Buffer.from(r.b64,'base64'));ok++;console.log('ok',j.f,j.voice,j.text);return}
  console.log('ERR',j.f,r.st,r.err);
  if(r.st===401)tok=await token(p);
  else if(r.st===429)await new Promise(x=>setTimeout(x,3000*(tries+1)));
  else if(/quota|credits/i.test(r.err||'')){stop=true;return}
  else if(r.st>=400&&r.st<500&&r.st!==408)break;}
  fail++};
 const q=[...todo];await Promise.all([0,1].map(async()=>{while(q.length&&!stop)await one(q.shift())}));
 console.log('done ok',ok,'fail',fail,stop?'(STOPPED: out of credits)':'');b.disconnect();
})().catch(e=>{console.error(e.message);process.exit(1)});
