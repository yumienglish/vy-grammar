// Write tts.js for the page: TTS = {sentence: [clip,…]} (examples + model answers), TTS_SP = {"lessonId|sentence": clip} (speaking models).
// Only clips that exist in audio/ are listed, so anything missing falls back to the browser voice.
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const {MAP,SP,LIST=[],jobs}=JSON.parse(fs.readFileSync(__dirname+'/jobs.json','utf8'));
// remove clips no longer used (replaced voices / re-takes)
const used=new Set(jobs.map(j=>j.f));let gone=0;
for(const f of fs.readdirSync(path.join(ROOT,'audio')))if(f.endsWith('.mp3')&&!used.has(f)){fs.unlinkSync(path.join(ROOT,'audio',f));gone++}
if(gone)console.log('removed',gone,'unused clips');
const has=f=>fs.existsSync(path.join(ROOT,'audio',f));
const T={},S={};let miss=0;
for(const [k,fs_] of Object.entries(MAP)){if(fs_.every(has))T[k]=fs_.map(f=>f.replace('.mp3',''));else miss++}
for(const [k,f] of Object.entries(SP)){if(has(f))S[k]=f.replace('.mp3','');else miss++}
fs.writeFileSync(ROOT+'/tts.js','/* ElevenLabs voices (built by tts/map.cjs) – files in audio/<id>.mp3 */\nconst TTS='+JSON.stringify(T)+';\nconst TTS_SP='+JSON.stringify(S)+';\nconst TTS_LIST='+JSON.stringify(LIST.filter(k=>T[k]))+';\n');
console.log('tts.js:',Object.keys(T).length,'sentences,',Object.keys(S).length,'speaking sentences; missing',miss);
