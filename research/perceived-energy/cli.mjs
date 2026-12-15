import Database from "better-sqlite3";
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const here=dirname(fileURLToPath(import.meta.url)), runtime=join(here,"runtime"), dbFile=join(runtime,"experiment.db");
const excerptDir=join(runtime,"excerpts"),PASSAGE_WINDOW="source-15-45s-v1",WHOLE_TRACK_WINDOW="whole-track-v1";
const args=process.argv.slice(2), command=args.shift();
const option=(name,fallback=null)=>{const i=args.indexOf(`--${name}`);return i<0?fallback:args[i+1]};
const flag=name=>args.includes(`--${name}`);
const fail=message=>{throw Error(message)};
const open=()=>{if(!existsSync(dbFile)) fail("Run init first");return new Database(dbFile)};
const schema=db=>{db.exec(`
 create table if not exists energy_config(key text primary key,value text not null);
 create table if not exists energy_collection(position integer primary key,track_id text not null unique);
 create table if not exists energy_features(track_id text primary key,file_size integer,file_mtime_ms real,status text not null,error text,engine_version text,model_version text,reported_bpm real,observable integer,acoustic_ok integer,power_json text,features_json text,analysed_at text,analysis_window text,excerpt_path text);
 create table if not exists energy_scores(track_id text primary key,method text not null,score real,computed_at text not null,kinetic_score real,expressive_score real);
 create table if not exists energy_sessions(id text primary key,listener_id text not null,created_at text not null,predictions_visible integer not null default 0);
 create table if not exists energy_annotations(session_id text not null,first_track_id text not null,second_track_id text not null,judgement text not null check(judgement in ('lower','same','higher','unsure')),created_at text not null,primary key(session_id,first_track_id,second_track_id));
`);try{db.exec("alter table energy_features add column analysis_window text")}catch{}try{db.exec("alter table energy_features add column excerpt_path text")}catch{}try{db.exec("alter table energy_scores add column kinetic_score real")}catch{}try{db.exec("alter table energy_scores add column expressive_score real")}catch{}};
const set=(db,key,value)=>db.prepare("insert into energy_config values(?,?) on conflict(key) do update set value=excluded.value").run(key,String(value));
const get=(db,key)=>db.prepare("select value from energy_config where key=?").get(key)?.value;
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
function selectCollection(db){
 const limit=Math.max(2,Number(option("limit",100))||100),seed=get(db,"seed"),style=option("style",get(db,"collection_style")||"Tango - Traditional");
 const tracks=db.prepare(`select t.id from tracks t join library_roots r on r.id=t.root_id where r.kind='music' and t.deleted_at is null and t.full_path is not null and trim(coalesce(t.genre,''))=?`).all(style);
 tracks.sort((a,b)=>hash(seed+"order"+a.id)-hash(seed+"order"+b.id));
 const picked=tracks.slice(0,limit),insert=db.prepare("insert into energy_collection values(?,?)");
 db.transaction(()=>{db.exec("delete from energy_collection");picked.forEach((t,i)=>insert.run(i,t.id))})();set(db,"collection_style",style);
 console.log(`Selected ${picked.length} tracks with exact style “${style}”`);
}

async function init(){
 const source=resolve(option("source")||fail("--source is required"));
 if(resolve(source)===resolve(dbFile)) fail("Source and experiment database must differ");
 if(existsSync(dbFile)&&!flag("replace")) fail("Experiment exists; use --replace to recreate it");
 mkdirSync(runtime,{recursive:true});
 if(existsSync(dbFile))for(const file of [dbFile,`${dbFile}-wal`,`${dbFile}-shm`])rmSync(file,{force:true});
 const sourceDb=new Database(source,{readonly:true,fileMustExist:true});
 await sourceDb.backup(dbFile);sourceDb.close();
 const db=open();schema(db);
 for(const [k,v] of [["source",source],["engine",resolve(option("engine")||fail("--engine is required"))],["models",resolve(option("models")||fail("--models is required"))],["ffmpeg",resolve(option("ffmpeg")||fail("--ffmpeg is required"))],["seed",option("seed","tanda-energy-pilot-1")]]) set(db,k,v);
 selectCollection(db);console.log(`Created isolated experiment at ${dbFile}`);db.close();
}

function select(){const db=open();schema(db);selectCollection(db);db.close()}

const analyse=(engine,file,ffmpeg)=>new Promise((ok,bad)=>{const p=spawn(engine,[file,"--policy","cap-5","--ffmpeg",ffmpeg,"--diagnostics"],{stdio:["ignore","pipe","pipe"]});let out="",err="";p.stdout.on("data",x=>out+=x);p.stderr.on("data",x=>err+=x);p.on("error",bad);p.on("close",code=>{try{const value=JSON.parse(out);if(code||value.error)throw Error(value.error||err||`engine exit ${code}`);ok(value)}catch(e){bad(e)}})});
const makeExcerpt=(ffmpeg,input,output)=>new Promise((ok,bad)=>{const p=spawn(ffmpeg,["-v","error","-y","-ss","15","-i",input,"-t","30","-vn","-ac","1","-ar","11025","-c:a","pcm_s16le",output],{stdio:["ignore","ignore","pipe"]});let err="";p.stderr.on("data",x=>err+=x);p.on("error",bad);p.on("close",code=>code?bad(Error(err||`ffmpeg exit ${code}`)):ok())});
async function scan(){
 const db=open();schema(db);mkdirSync(excerptDir,{recursive:true});const engine=get(db,"engine"),ffmpeg=get(db,"ffmpeg"),models=JSON.parse(readFileSync(get(db,"models"),"utf8")),keys=models.featureSchema.powerKeys;
 const analyseAll=flag("all"),rows=analyseAll
  ? db.prepare(`select t.id,t.full_path,t.file_size,t.file_mtime_ms from tracks t join library_roots r on r.id=t.root_id where r.kind='music' and t.deleted_at is null and t.full_path is not null order by t.id`).all()
  : db.prepare(`select t.id,t.full_path,t.file_size,t.file_mtime_ms from energy_collection c join tracks t on t.id=c.track_id order by c.position`).all();
 const save=db.prepare(`insert into energy_features(track_id,file_size,file_mtime_ms,status,error,engine_version,model_version,reported_bpm,observable,acoustic_ok,power_json,features_json,analysed_at,analysis_window,excerpt_path) values(@track_id,@file_size,@file_mtime_ms,@status,@error,@engine_version,@model_version,@reported_bpm,@observable,@acoustic_ok,@power_json,@features_json,@analysed_at,@analysis_window,@excerpt_path) on conflict(track_id) do update set file_size=excluded.file_size,file_mtime_ms=excluded.file_mtime_ms,status=excluded.status,error=excluded.error,engine_version=excluded.engine_version,model_version=excluded.model_version,reported_bpm=excluded.reported_bpm,observable=excluded.observable,acoustic_ok=excluded.acoustic_ok,power_json=excluded.power_json,features_json=excluded.features_json,analysed_at=excluded.analysed_at,analysis_window=excluded.analysis_window,excerpt_path=excluded.excerpt_path`);
 const analysisWindow=analyseAll?WHOLE_TRACK_WINDOW:PASSAGE_WINDOW;
 let next=0,done=0;const worker=async()=>{while(next<rows.length){const row=rows[next++],old=db.prepare("select * from energy_features where track_id=?").get(row.id),excerpt=join(excerptDir,`${row.id}.wav`);let st;try{st=statSync(row.full_path);const cachedAudioReady=analyseAll||existsSync(old?.excerpt_path);if(old?.status==="ok"&&old.file_size===st.size&&old.file_mtime_ms===st.mtimeMs&&old.analysis_window===analysisWindow&&cachedAudioReady){console.log(`[${++done}/${rows.length}] reuse ${basename(row.full_path)}`);continue}let input=row.full_path;if(!analyseAll){await makeExcerpt(ffmpeg,row.full_path,excerpt);input=excerpt}const x=await analyse(engine,input,ffmpeg),d=x.diagnostics||{};if(!Array.isArray(d.power)||d.power.length!==keys.length)throw Error("Unexpected diagnostic power schema");save.run({track_id:row.id,file_size:st.size,file_mtime_ms:st.mtimeMs,status:d.observable&&d.acousticOK?"ok":"insufficient",error:null,engine_version:x.engineVersion,model_version:x.modelVersion,reported_bpm:x.reportedBpm,observable:+!!d.observable,acoustic_ok:+!!d.acousticOK,power_json:JSON.stringify(Object.fromEntries(keys.map((k,i)=>[k,d.power[i]]))),features_json:JSON.stringify(d.features),analysed_at:new Date().toISOString(),analysis_window:analysisWindow,excerpt_path:analyseAll?null:excerpt});console.log(`[${++done}/${rows.length}] analysed ${analyseAll?"whole track":"passage"} ${basename(row.full_path)}`)}catch(e){save.run({track_id:row.id,file_size:st?.size??row.file_size,file_mtime_ms:st?.mtimeMs??row.file_mtime_ms,status:"error",error:e.message,engine_version:null,model_version:null,reported_bpm:null,observable:null,acoustic_ok:null,power_json:null,features_json:null,analysed_at:new Date().toISOString(),analysis_window:analysisWindow,excerpt_path:analyseAll?null:(existsSync(excerpt)?excerpt:null)});console.error(`[${++done}/${rows.length}] ${basename(row.full_path)}: ${e.message}`)}}};
 await Promise.all(Array.from({length:Math.min(8,Math.max(1,Number(option("concurrency",2))||2))},worker));score(db,analyseAll,analysisWindow);db.close();
}
function score(db,all=false,analysisWindow=PASSAGE_WINDOW){
 const selected=all?null:new Set(db.prepare("select track_id from energy_collection").all().map(r=>r.track_id));
 const rows=db.prepare("select track_id,reported_bpm,power_json from energy_features where status='ok' and analysis_window=?").all(analysisWindow).filter(r=>!selected||selected.has(r.track_id)).map(r=>({...r,p:JSON.parse(r.power_json)}));
 const median=a=>{a=[...a].filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:0};
 const robustStats=values=>{const m=median(values),mad=median(values.map(x=>Math.abs(x-m)))||1;return{m,mad}};
 const kineticNames=["power.pulseExcessOn.mean","power.repeat.mean","power.anticipation.mean","power.bassPulseModulation.mean"];
 const kineticStats=Object.fromEntries(kineticNames.map(n=>[n,robustStats(rows.map(r=>r.p[n]))]));
 const expressiveValue=(r,n)=>n.endsWith(".range")?(r.p[n.replace(".range",".p90")]??0)-(r.p[n.replace(".range",".p10")]??0):(r.p[n]??0);
 const expressiveNames=["power.activitySpread","power.beatCv.mean","power.bassCv.mean","power.periodVariation","power.pulseModulation.range","power.anticipation.range","power.repeat.range","power.tripleContrast.mean"];
 const expressiveStats=Object.fromEntries(expressiveNames.map(n=>[n,robustStats(rows.map(r=>expressiveValue(r,n)))]));
 const raw=rows.map(r=>{const kz=n=>Math.max(-3,Math.min(3,((r.p[n]??kineticStats[n].m)-kineticStats[n].m)/(1.4826*kineticStats[n].mad))),ez=n=>Math.max(-3,Math.min(3,(expressiveValue(r,n)-expressiveStats[n].m)/(1.4826*expressiveStats[n].mad))),tempo=Math.max(-2,Math.min(2,((r.reported_bpm??90)-90)/25));return{track_id:r.track_id,kinetic:.08*tempo+.38*kz(kineticNames[0])+.27*kz(kineticNames[1])+.17*kz(kineticNames[2])+.1*kz(kineticNames[3]),expressive:.28*ez(expressiveNames[0])+.18*ez(expressiveNames[1])+.12*ez(expressiveNames[2])+.12*ez(expressiveNames[3])+.1*ez(expressiveNames[4])+.08*ez(expressiveNames[5])+.07*ez(expressiveNames[6])+.05*ez(expressiveNames[7])}});
 const scale=key=>{const centre=median(raw.map(r=>r[key])),spread=1.4826*median(raw.map(r=>Math.abs(r[key]-centre)))||1;return{centre,spread,score:value=>Math.max(0,Math.min(100,50+20*(value-centre)/spread))}},kineticScale=scale("kinetic"),expressiveScale=scale("expressive");
 const put=db.prepare("insert into energy_scores(track_id,method,score,computed_at,kinetic_score,expressive_score) values(?,?,?,?,?,?) on conflict(track_id) do update set method=excluded.method,score=excluded.score,computed_at=excluded.computed_at,kinetic_score=excluded.kinetic_score,expressive_score=excluded.expressive_score");
 db.transaction(()=>{if(all)db.prepare("delete from energy_scores").run();raw.forEach(r=>{const kinetic=kineticScale.score(r.kinetic),expressive=expressiveScale.score(r.expressive);put.run(r.track_id,"pilot-dual-v2-propulsion",kinetic,new Date().toISOString(),kinetic,expressive)})})();
 set(db,"scaling",JSON.stringify({method:"pilot-dual-v2-propulsion",population:all?"all-music-tracks":"fixed-selected-collection",kineticScale,expressiveScale,kineticStats,expressiveStats},(key,value)=>typeof value==="function"?undefined:value));
}

function rescore(){const db=open();schema(db);score(db,true,WHOLE_TRACK_WINDOW);db.close();console.log("Rescored cached whole-track analyses")}

function serve(){const db=open();let session=db.prepare("select id from energy_sessions order by created_at desc limit 1").get()?.id;if(!session){session=randomUUID();db.prepare("insert into energy_sessions values(?,?,?,0)").run(session,"default",new Date().toISOString())}
 const send=(res,status,body,type="application/json")=>{res.writeHead(status,{"content-type":type,"cache-control":"no-store"});res.end(type==="application/json"?JSON.stringify(body):body)};
 const server=createServer((req,res)=>{const url=new URL(req.url,"http://localhost");if(url.pathname==="/")return send(res,200,readFileSync(join(here,"web.html")),"text/html; charset=utf-8");if(url.pathname==="/api/tracks"){const rows=db.prepare(`select c.position,t.id,t.title,t.artist_summary,t.artist,t.singer,t.year,t.genre,t.bpm,t.duration_ms,f.status,f.reported_bpm,f.analysis_window,s.score,s.method,a.judgement from energy_collection c join tracks t on t.id=c.track_id left join energy_features f on f.track_id=t.id left join energy_scores s on s.track_id=t.id left join energy_annotations a on a.session_id=? and a.second_track_id=t.id order by c.position`).all(session);return send(res,200,{session,tracks:rows,passage:{excerptSourceStart:15,auditionStart:10,auditionEnd:20}})}if(url.pathname.startsWith("/audio/")){const id=decodeURIComponent(url.pathname.slice(7)),row=db.prepare("select excerpt_path from energy_features where track_id=? and analysis_window=?").get(id,PASSAGE_WINDOW);if(!row?.excerpt_path||!existsSync(row.excerpt_path))return send(res,404,{error:"passage unavailable"});const st=statSync(row.excerpt_path),match=/bytes=(\d*)-(\d*)/.exec(req.headers.range||""),start=match&&match[1]?Number(match[1]):0,end=match&&match[2]?Number(match[2]):st.size-1;res.writeHead(match?206:200,{"content-type":"audio/wav","accept-ranges":"bytes","content-length":end-start+1,"content-range":`bytes ${start}-${end}/${st.size}`});return createReadStream(row.excerpt_path,{start,end}).pipe(res)}if(req.method==="POST"&&url.pathname==="/api/annotation"){let raw="";req.on("data",x=>raw+=x);return req.on("end",()=>{try{const x=JSON.parse(raw);if(!["lower","same","higher","unsure"].includes(x.judgement))throw Error("invalid judgement");db.prepare("insert into energy_annotations values(?,?,?,?,?) on conflict(session_id,first_track_id,second_track_id) do update set judgement=excluded.judgement,created_at=excluded.created_at").run(session,x.first,x.second,x.judgement,new Date().toISOString());send(res,200,{ok:true})}catch(e){send(res,400,{error:e.message})}})}send(res,404,{error:"not found"})});
 server.listen(Number(option("port",4317)),"127.0.0.1",()=>console.log(`Energy pilot: http://127.0.0.1:${option("port",4317)}`));process.on("SIGINT",()=>server.close(()=>{db.close();process.exit()}));}

try{if(command==="init")await init();else if(command==="select")select();else if(command==="scan")await scan();else if(command==="rescore")rescore();else if(command==="serve")serve();else fail("Usage: init|select|scan|rescore|serve")}catch(e){console.error(e.message);process.exitCode=1}
