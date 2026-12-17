import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensureBpmSchema, setBpmConfig } from "../app/src/main/bpm/store";
import { ensureStyleAnalysisSchema, setStyleConfig } from "../app/src/main/style/store";
import { BpmService, rescoreEnergy } from "../app/src/main/bpm/service";
import { ensureLibrarySettingsSchema, setLibrarySetting } from "../app/src/main/library/settings-store";

const workerState=vi.hoisted(()=>({calls:[] as any[],result:{} as any,beforeReply:undefined as (()=>void)|undefined}));
vi.mock("worker_threads",async()=>{
  const {EventEmitter}=await import("node:events");
  return {Worker:class extends EventEmitter {
    constructor(_path:string,options:any) {
      super();workerState.calls.push(options.workerData);
      queueMicrotask(()=>{workerState.beforeReply?.();this.emit("message",workerState.result);});
    }
    terminate(){return Promise.resolve(0);}
  }};
});
const directories:string[]=[];
const database=()=>{
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"tanda-analysis-queue-"));directories.push(directory);
  const filename=path.join(directory,"track.wav");fs.writeFileSync(filename,"audio");
  const file=path.join(directory,"test.db");
  const execute=(sql:string)=>execFileSync("sqlite3",["-json",file,sql],{encoding:"utf8"}).trim();
  const bind=(sql:string,values:unknown[])=>{let i=0;return sql.replace(/'(?:[^']|'')*'|\?/g,(token)=>{
    if(token!=="?") return token;
    const value=values[i++];return value==null?"null":typeof value==="number"?String(value):`'${String(value).replace(/'/g,"''")}'`;
  });};
  const db:any={exec:(sql:string)=>execute(sql),transaction:(fn:()=>unknown)=>fn,prepare:(sql:string)=>({
    run:(...values:unknown[])=>JSON.parse(execute(bind(sql,values)+";select changes() as changes;")||"[]")[0],
    all:(...values:unknown[])=>JSON.parse(execute(bind(sql,values))||"[]"),
    get:(...values:unknown[])=>JSON.parse(execute(bind(sql,values))||"[]")[0],
  })};
  db.exec(`create table library_roots(id text,kind text); insert into library_roots values('music','music'),('cortina','cortina');
    create table hidden_tracks(track_id text);
    create table tracks(id text primary key,root_id text,full_path text,bpm real,genre text,file_hash text,file_size integer,file_mtime_ms integer,deleted_at text,created_at text);
    create table styles(name text,normalized text unique);create table style_aliases(style_name text,alias_normalized text);`);
  ensureBpmSchema(db);ensureStyleAnalysisSchema(db);ensureLibrarySettingsSchema(db);
  db.exec(`create table energy_scores(track_id text primary key,method text not null,score real,computed_at text not null,
    kinetic_score real,expressive_score real);`);
  db.prepare("insert into tracks(id,root_id,full_path,bpm,genre,file_hash,created_at) values('a','music',?,66,'Tango','hash','now')").run(filename);
  return db;
};
const config={enabled:true,preference:"prefer-user" as const,configured:true,paused:false};
const serviceFor=(db:any,blocked=()=>false)=>new BpmService(()=>db,()=>"ffmpeg",blocked,()=>{},
  ()=>"/engine",async(_engine,_file,_ffmpeg,_signal,_timeout,includeDiagnostics)=>{
    workerState.calls.push({style:true,includeDiagnostics});
    workerState.beforeReply?.();
    const result=workerState.result;
    if(result.error) throw Error(result.error);
    return {schema:1,engineVersion:"0.53.0",modelVersion:"test",
      reportedBpm:result.bpm,label:result.style.toLowerCase(),reason:"test",diagnostics:result.diagnostics};
  });
beforeEach(()=>{vi.useFakeTimers();workerState.calls=[];workerState.result={bpm:64,style:"Vals",warnings:[]};workerState.beforeReply=undefined;});
afterEach(()=>{vi.clearAllTimers();vi.useRealTimers();directories.splice(0).forEach(dir=>fs.rmSync(dir,{recursive:true,force:true}));});

describe("shared playback-safe analysis queue",()=>{
  it("piggybacks enabled energy analysis on one engine rescan without enabling style",async()=>{
    const db=database();
    setStyleConfig(db,{...config,enabled:false});
    setLibrarySetting(db,"track-energy-enabled",true);
    workerState.result={bpm:64,style:"Tango",diagnostics:{observable:true,acousticOK:true,power:Array(133).fill(1)}};
    const service=serviceFor(db);service.permit(true);service.analyse("style");await service.tick();
    expect(workerState.calls).toEqual([{style:true,includeDiagnostics:true}]);
    expect(db.prepare("select method,kinetic_score,expressive_score from energy_scores where track_id='a'").get())
      .toEqual({method:"engine-dual-v1",kinetic_score:50,expressive_score:50});
    expect(db.prepare("select derived_style from tracks where id='a'").get()).toEqual({derived_style:null});
    service.stop();
  });
  it("reports and retries the whole style queue when energy analysis is enabled",()=>{
    const db=database();
    setStyleConfig(db,{...config,preference:"default-only"});
    setLibrarySetting(db,"track-energy-enabled",true);
    const service=serviceFor(db);
    service.analyse("style");
    expect(service.status("style")).toMatchObject({pending:1,queueProgress:{processed:0,total:1,failed:0}});
    db.exec("update tracks set style_pending=0,style_error='failed'");
    service.retry("style");
    expect(service.status("style")).toMatchObject({pending:1,queueProgress:{processed:0,total:1,failed:0}});
    service.stop();
  });
  it("calibrates energy once after the shared scan queue becomes idle",async()=>{
    const db=database();
    db.exec(`insert into tracks(id,root_id,full_path,file_hash,created_at)
      select 'b',root_id,full_path,'hash-b','later' from tracks where id='a'`);
    setStyleConfig(db,{...config,enabled:false});
    setLibrarySetting(db,"track-energy-enabled",true);
    const jobs:Array<(value:any)=>void>=[];
    const service=new BpmService(()=>db,()=>"ffmpeg",()=>false,()=>{},()=>"/engine",
      () => new Promise(resolve=>jobs.push(resolve)));
    service.permit(true);service.analyse("style");
    const running=service.tick();
    await vi.waitFor(()=>expect(jobs).toHaveLength(2));
    const result={schema:1,engineVersion:"0.53.0",modelVersion:"test",reportedBpm:64,label:"tango",reason:"test",
      diagnostics:{observable:true,acousticOK:true,power:Array(133).fill(1)}};
    jobs[0]!(result);
    await vi.waitFor(()=>expect(db.prepare("select sum(style_pending) as pending from tracks").get()).toEqual({pending:1}));
    expect(db.prepare("select count(*) as count from energy_scores").get()).toEqual({count:0});
    jobs[1]!(result);await running;
    expect(db.prepare("select count(*) as count from energy_scores").get()).toEqual({count:2});
    service.stop();
  });
  it("replaces the style queue with visible unstyled music and keeps the BPM queue",async()=>{
    const db=database();
    setStyleConfig(db,{...config,preference:"default-only"});
    db.exec(`insert into tracks(id,root_id,full_path,file_hash,genre,deleted_at)
      select 'b','music',full_path,'b','?',null from tracks where id='a';
      insert into tracks(id,root_id,genre) values ('hidden','music',null),('cortina','cortina',null);
      insert into hidden_tracks values('hidden');
      update tracks set bpm_pending=3,style_pending=2,style_analysis_key='previous-run' where id='a';`);
    const service=serviceFor(db);
    service.analyse("style");
    expect(service.status("style").queueProgress).toEqual({processed:0,total:1,failed:0});
    expect(db.prepare("select id,style_pending,bpm_pending from tracks order by id").all()).toEqual([
      {id:"a",style_pending:0,bpm_pending:3}, {id:"b",style_pending:1,bpm_pending:0},
      {id:"cortina",style_pending:0,bpm_pending:0}, {id:"hidden",style_pending:0,bpm_pending:0},
    ]);
    service.permit(true);
    await service.tick();
    expect(workerState.calls).toHaveLength(1);
    expect(db.prepare("select id,genre from tracks where id in ('a','b') order by id").all())
      .toEqual([{id:"a",genre:"Tango"},{id:"b",genre:"Waltz"}]);
    expect(service.status("style").queueProgress).toEqual({processed:1,total:1,failed:0});
    expect(service.status("style").completed).toBe(2);
    service.stop();
  });
  it("runs eight engine jobs, refills freed slots, and cancels active jobs",async()=>{
    const db=database();
    setStyleConfig(db,config);
    const directory=directories[directories.length-1];
    const files=Array.from({length:10},(_,index)=>path.join(directory,`job-${index}.wav`));
    db.exec("delete from tracks");
    files.forEach((file,index)=>{
      fs.writeFileSync(file,"audio");
      db.prepare("insert into tracks(id,root_id,full_path,file_hash,created_at) values(?,'music',?,'hash','now')")
        .run(String(index),file);
    });
    const jobs=new Map<string,{signal:AbortSignal; finish:()=>void}>();
    const service=new BpmService(()=>db,()=>"ffmpeg",()=>false,()=>{},()=>"/engine",
      (_engine,file,_ffmpeg,signal)=>new Promise((resolve,reject)=>{
        expect(jobs.has(file)).toBe(false);
        jobs.set(file,{signal,finish:()=>resolve({
          schema:1,engineVersion:"0.53.0",modelVersion:"test",reportedBpm:64,label:"tango",reason:"test",
        })});
        signal.addEventListener("abort",()=>reject(new Error("cancelled")),{once:true});
      }));
    service.permit(true);
    const first=service.tick();
    await vi.waitFor(()=>expect(jobs.size).toBe(8));
    await service.tick();
    expect(jobs.size).toBe(8);
    jobs.get(files[0])!.finish();
    await vi.waitFor(()=>expect(jobs.size).toBe(9));
    service.permit(false);
    jobs.get(files[1])!.finish();
    await vi.waitFor(()=>expect(service.status("style").completed).toBe(2));
    await service.tick();
    expect(jobs.size).toBe(9);
    service.stop();
    await first;
    expect([...jobs.values()].filter(job=>job.signal.aborted)).toHaveLength(7);
    expect(service.status("style")).toMatchObject({completed:2,failed:0,pending:8});
  });
  it("records Review as completed and retains confirmed style",async()=>{
    const db=database();
    setStyleConfig(db,config);
    db.exec("update tracks set user_style='Milonga' where id='a'");
    const service=serviceFor(db);
    workerState.result={bpm:64,style:"Review"};
    service.permit(true);service.analyse("style");
    await service.tick();
    expect(service.status("style")).toMatchObject({completed:1,failed:0,pending:0});
    expect(db.prepare("select derived_style,genre,json_extract(style_engine_result,'$.label') as label from tracks where id='a'").get())
      .toEqual({derived_style:null,genre:"Milonga",label:"review"});
    service.stop();
  });
  it("waits for Analyse for existing files, honours the playback lease and maintenance, and shares work",async()=>{
    const db=database();setBpmConfig(db,config);setStyleConfig(db,config);
    let blocked=false;const service=serviceFor(db,()=>blocked);
    service.permit(true);await service.tick();expect(workerState.calls).toHaveLength(0);
    service.analyse();service.analyse("style");service.permit(false);
    await service.tick();expect(workerState.calls).toHaveLength(0);
    service.permit(true);blocked=true;await service.tick();expect(workerState.calls).toHaveLength(0);
    blocked=false;await service.tick();expect(workerState.calls).toHaveLength(1);
    expect(workerState.calls[0].style).toBe(true);
    expect(db.prepare("select bpm,genre,bpm_pending,style_pending from tracks where id='a'").get())
      .toEqual({bpm:64,genre:"Waltz",bpm_pending:0,style_pending:0});
    expect(service.status("style").completed).toBe(1);service.stop();
  });
  it("runs style independently without writing BPM and excludes deleted files and cortinas",async()=>{
    const db=database();setStyleConfig(db,config);
    db.exec("insert into tracks(id,root_id) values('c','cortina'); insert into tracks(id,root_id,deleted_at) values('d','music','deleted')");
    const service=serviceFor(db);service.permit(true);service.analyse("style");
    await service.tick();await service.tick();
    expect(workerState.calls).toHaveLength(1);
    expect(db.prepare("select bpm,derived_bpm,genre from tracks where id='a'").get()).toEqual({bpm:66,derived_bpm:null,genre:"Waltz"});
    service.stop();
  });
  it("does not consume a newer reanalysis request with a result already in flight",async()=>{
    const db=database();setStyleConfig(db,config);
    const service=serviceFor(db);service.permit(true);service.analyse("style");
    workerState.beforeReply=()=>service.analyse("style");await service.tick();
    expect(db.prepare("select derived_style,style_pending from tracks where id='a'").get()).toEqual({derived_style:null,style_pending:2});
    workerState.beforeReply=undefined;await service.tick();
    expect(db.prepare("select derived_style,style_pending from tracks where id='a'").get()).toEqual({derived_style:"Waltz",style_pending:0});service.stop();
  });
  it("clears previous derived results on failure, retains manual values, and retries explicitly",async()=>{
    const db=database();setBpmConfig(db,config);setStyleConfig(db,config);
    db.exec("update tracks set bpm_override=72,user_style='Milonga',derived_bpm=64,derived_style='Waltz'");
    const service=serviceFor(db);service.permit(true);service.analyse();service.analyse("style");
    workerState.result={error:"Invalid audio"};await service.tick();
    expect(db.prepare("select bpm,genre,derived_bpm,derived_style from tracks where id='a'").get()).toEqual({bpm:72,genre:"Milonga",derived_bpm:64,derived_style:null});
    expect(service.status("style").failed).toBe(1);
    expect(service.status("style").queueProgress).toEqual({processed:1,total:1,failed:1});
    await service.tick();expect(workerState.calls).toHaveLength(2);
    workerState.result={bpm:65,style:"Tango"};service.retry();service.retry("style");await service.tick();
    expect(service.status("style").queueProgress).toEqual({processed:1,total:1,failed:0});
    expect(service.status().failed).toBe(0);expect(service.status("style").completed).toBe(1);
    expect(db.prepare("select bpm,genre from tracks where id='a'").get()).toEqual({bpm:72,genre:"Milonga"});service.stop();
  });
});

describe("energy scoring",()=>{
  it("recognises recurring accented drive without replacing manual scores",()=>{
    const db=database();
    const response=(base:number,accent:number,strongOnset=false)=>{
      const power=Array(133).fill(1);
      for(const index of [83,89,4,26]) power[index]=base;
      power[35]=accent;
      power[87]=0;power[88]=accent;
      power[90]=0;power[91]=accent;
      return JSON.stringify({schema:1,engineVersion:"0.53.0",modelVersion:"test",reportedBpm:90,
        diagnostics:{observable:true,acousticOK:true,power,pulseAttack:{onset:{
          ...(strongOnset
            ? {contrast:.3,sharpness:.25,broadband:.33,coverage:.18}
            : {contrast:.18,sharpness:.16,broadband:.2,coverage:.02}),
        }}}});
    };
    db.exec("delete from energy_scores;delete from tracks");
    for(let index=0;index<11;index++) {
      const id=`track-${index}`;
      db.prepare("insert into tracks(id,root_id,full_path,file_hash,created_at,style_engine_result) values(?,?,?,?,?,?)")
        .run(id,"music","track.wav",id,"now",response(index>=9?0:index,index>=9?10:index,index===10));
      db.prepare("insert into energy_scores values(?,?,?,?,?,?)")
        .run(id,index===0?"user-dual-v1":"engine-dual-v1",index===0?17:50,"before",index===0?17:50,index===0?23:50);
    }

    rescoreEnergy(db);

    const accented=db.prepare("select method,kinetic_score from energy_scores where track_id='track-10'").get();
    const soft=db.prepare("select kinetic_score from energy_scores where track_id='track-9'").get();
    expect(accented.method).toBe("engine-dual-v2-accented-drive");
    expect(accented.kinetic_score).toBeGreaterThan(65);
    expect(accented.kinetic_score).toBeGreaterThan(soft.kinetic_score+25);
    expect(db.prepare("select method,kinetic_score,expressive_score from energy_scores where track_id='track-0'").get())
      .toEqual({method:"user-dual-v1",kinetic_score:17,expressive_score:23});
  });
});
