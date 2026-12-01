// Re-generate clips whose statements end with a rise (tts/pitch.cjs) – higher stability, new seed, up to 3 tries,
// keep the take with the flattest ending. The kept take gets a new file name (c104 → c104b…) so browsers don't replay a cached old file.
// node tts/fix.cjs [limit=1.22] [maxChars=1800]   then: node tts/map.cjs && node tts/check.cjs
const pp=require('D:/Web Homework/yumi-art/node_modules/puppeteer-core');
const fs=require('fs'),path=require('path');
const {analyse,worstOf}=require('./pitch.cjs');
const ROOT=path.join(__dirname,'..'),AUD=path.join(ROOT,'audio');
const LIM=+(process.argv[2]||1.22),MAXC=+(process.argv[3]||1800);
const J=JSON.parse(fs.readFileSync(__dirname+'/jobs.json','utf8'));
async function token(p){let tok=null;const on=r=>{const a=r.headers().authorization;if(!tok&&a&&/elevenlabs\.io/.test(r.url())&&a.startsWith('Bearer '))tok=a};
 p.on('request',on);await p.reload({waitUntil:'networkidle2',timeout:60000}).catch(()=>{});for(let i=0;i<20&&!tok;i++)await new Promise(r=>setTimeout(r,500));p.off('request',on);return tok}
(async()=>{
 const bad=[];for(const j of J.jobs){const f=path.join(AUD,j.f);if(!fs.existsSync(f))continue;const w=worstOf(analyse(f,j.text));if(w>=LIM)bad.push({j,w})}
 bad.sort((a,b)=>b.w-a.w);console.log('flagged',bad.length);
 const b=await pp.connect({browserURL:'http://127.0.0.1:9333',protocolTimeout:180000});
 const p=(await b.pages()).find(x=>x.url().includes('elevenlabs.io/app'));let tok=await token(p);if(!tok)throw new Error('no token');
 let used=0;const tmp=path.join(__dirname,'_take.mp3');
 for(const {j,w} of bad){let best={w,file:null};
  for(let t=0;t<3&&best.w>=LIM;t++){if(used+j.text.length>MAXC){console.log('char budget reached');break}
   const stab=[0.75,0.85,0.9][t],seed=Math.floor(Math.random()*1e9);
   let r;for(let k=0;k<3;k++){r=await p.evaluate(async(T,vid,text,stab,seed)=>{const res=await fetch(`https://api.us.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_64`,{method:'POST',headers:{Authorization:T,'Content-Type':'application/json',Accept:'audio/mpeg'},
      body:JSON.stringify({text,model_id:'eleven_flash_v2_5',language_code:'en',voice_settings:{stability:stab,similarity_boost:0.75,style:0,use_speaker_boost:true}})});
     if(!res.ok)return {st:res.status,err:(await res.text()).slice(0,200)};const buf=new Uint8Array(await res.arrayBuffer());let s='';for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000));return {b64:btoa(s)}},tok,j.vid,j.text,stab,seed);
    if(r.st===401){tok=await token(p);continue}break}
   if(!r.b64){console.log('ERR',j.f,r.st,r.err);break}
   used+=j.text.length;fs.writeFileSync(tmp,Buffer.from(r.b64,'base64'));const nw=worstOf(analyse(tmp,j.text));
   console.log(' ',j.f,j.voice,'take',t+1,'stab',stab,w,'→',nw,'|',j.text);
   if(nw<best.w){best={w:nw,file:tmp+'.'+t};fs.copyFileSync(tmp,best.file)}}
  if(best.file){const base=j.f.replace(/[a-z]?\.mp3$/,'').replace(/^c/,'c');const old=j.f;
   let suf='b';while(fs.existsSync(path.join(AUD,base+suf+'.mp3')))suf=String.fromCharCode(suf.charCodeAt(0)+1);
   const nf=base+suf+'.mp3';fs.renameSync(best.file,path.join(AUD,nf));fs.unlinkSync(path.join(AUD,old));j.f=nf;
   for(const k in J.MAP)J.MAP[k]=J.MAP[k].map(x=>x===old?nf:x);for(const k in J.SP)if(J.SP[k]===old)J.SP[k]=nf;
   fs.writeFileSync(__dirname+'/jobs.json',JSON.stringify(J,null,1));console.log('KEPT',old,'→',nf,best.w)}
  else console.log('kept original',j.f,w);
  for(let t=0;t<3;t++)try{fs.unlinkSync(tmp+'.'+t)}catch(e){}}
 try{fs.unlinkSync(tmp)}catch(e){}
 console.log('chars used',used,'≈ credits',Math.ceil(used/2));b.disconnect();
})().catch(e=>{console.error(e.message);process.exit(1)});
