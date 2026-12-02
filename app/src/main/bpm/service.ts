import { Worker } from "worker_threads";
import path from "path";
import { stat } from "fs/promises";
import type Database from "better-sqlite3";
import { getBpmConfig } from "./store";
import { getStyleConfig, mapDerivedStyle } from "../style/store";
import { roundBpm } from "../../shared/bpm";
import type { AudioAnalysisResult } from "./pipeline";
import type { BpmPreference, BpmStatus } from "../../shared/bpm";
import type { StyleStatus } from "../../shared/style-analysis";
import { runEngine, type EngineResult } from "../style/engine";
import { replaceStyleQueueWithUnstyled, unstyledAnalysisScopeSql } from "../library/unstyled-tracks";

export const bpmWorkerPath = (directory: string) => path.join(
  directory.split(path.sep).map(part => part === "app.asar" ? "app.asar.unpacked" : part).join(path.sep),
  "worker.js",
);
export const BPM_ALGORITHM = "stft-windowed-recurrence-v3";
export const STYLE_ALGORITHM = "tango-audio-engine/cap-5";
type Kind = "bpm" | "style";
type Item = {id:string; full_path:string; file_hash:string; file_size:number; file_mtime_ms:number; bpm_pending:number;style_pending:number};
export const analysisKey = (item:Pick<Item,"file_hash"|"file_size"|"file_mtime_ms">,kind:Kind="bpm") =>
  JSON.stringify([kind==="bpm"?BPM_ALGORITHM:STYLE_ALGORITHM,item.file_hash,item.file_size,item.file_mtime_ms]);
type Result = AudioAnalysisResult;
const MAX_ENGINE_JOBS = 8;
type ActiveJob = { kinds: Kind[]; controller?: AbortController };
export class BpmService {
  private timer:ReturnType<typeof setInterval>|null=null;
  private active = new Map<string, ActiveJob>();
  private refill: ReturnType<typeof setTimeout> | undefined;
  private stopped=false;
  private permittedUntil=0;
  private styleProgress?: { db: Database.Database; preference: BpmPreference; processed: number; failed: number };
  revision=0;
  constructor(private database:()=>Database.Database,private ffmpeg:()=>string,private blocked:()=>boolean,
    private changed:()=>void=()=>{}, private enginePath:()=>string|null=()=>null,
    private analyzeWithEngine=runEngine) {}
  permit(allowed:boolean) { this.permittedUntil=allowed ? Date.now()+5000 : 0; }
  async waitUntilIdle() { while (this.active.size) await new Promise(resolve => setTimeout(resolve,25)); }
  start() { this.timer=setInterval(()=>{void this.tick();},2000); this.timer.unref(); }
  cancelEngine() { for (const job of this.active.values()) job.controller?.abort(); }
  stop() {
    this.stopped=true; this.cancelEngine();
    if(this.timer) clearInterval(this.timer);
    if(this.refill) clearTimeout(this.refill);
  }
  status(kind:"style"):StyleStatus;
  status(kind?:"bpm"):BpmStatus;
  status(kind:Kind="bpm"):BpmStatus | StyleStatus {
    const db=this.database();
    const unavailable=kind==="style"&&!this.enginePath();
    const config=kind==="bpm"?getBpmConfig(db):getStyleConfig(db);
    const scope=kind==="style"&&config.preference==="default-only"?`and (${unstyledAnalysisScopeSql})`:"";
    const counts=db.prepare(`select count(*) total,coalesce(sum(${kind}_pending>0 ${scope}),0) pending,
      coalesce(sum(${kind}_analysis_key is not null and ${kind}_error is null and ${kind}_pending=0),0) completed,
      coalesce(sum(${kind}_error is not null and ${kind}_pending=0),0) failed from tracks t join library_roots r on r.id=t.root_id
      where t.deleted_at is null and r.kind='music'`).get() as any;
    const progress=kind==="style"?this.getStyleProgress(db,config.preference):undefined;
    return {...config,...counts,
      ...(progress&&{queueProgress:{processed:progress.processed,failed:progress.failed,total:progress.processed+counts.pending}}),
      running:[...this.active.values()].some(job=>job.kinds.includes(kind)),suspended:unavailable||this.blocked()||Date.now()>this.permittedUntil,revision:this.revision};
  }
  private getStyleProgress(db:Database.Database,preference:BpmPreference) {
    if(this.styleProgress?.db!==db||this.styleProgress.preference!==preference) {
      this.styleProgress={db,preference,processed:0,failed:0};
    }
    return this.styleProgress;
  }
  retry(kind:Kind="bpm") {
    this.queue(kind,true);
    if(kind==="style") this.styleProgress=undefined;
  }
  analyse(kind:Kind="bpm") {
    if(kind==="style"&&getStyleConfig(this.database()).preference==="default-only") {
      replaceStyleQueueWithUnstyled(this.database());
      this.cancelEngine();
      this.revision++;
    } else this.queue(kind,false);
    if(kind==="style") this.styleProgress=undefined;
  }
  private queue(kind:Kind,failedOnly:boolean) {
    // Incrementing pending also invalidates a result already in flight when reanalysis is requested.
    const db=this.database();
    const scope=kind==="style"&&getStyleConfig(db).preference==="default-only"?`and (${unstyledAnalysisScopeSql})`:"";
    db.exec(`update tracks as t set ${kind}_pending=${kind}_pending+1
      where deleted_at is null and root_id in (select id from library_roots where kind='music')
      ${failedOnly?`and ${kind}_error is not null`:""} ${scope}`);
    this.revision++;
  }
  private canStart() {
    return !this.stopped&&!this.blocked()&&Date.now()<=this.permittedUntil;
  }
  async tick() {
    if(!this.canStart()||this.active.size>=MAX_ENGINE_JOBS) return;
    const db=this.database(),bpm=getBpmConfig(db),style=getStyleConfig(db);
    const enginePath=this.enginePath();
    const bpmEnabled=bpm.enabled&&!bpm.paused,styleEnabled=style.enabled&&!style.paused&&!!enginePath;
    const styleEligible=style.preference==="default-only"
      ? `t.style_pending>0 and (${unstyledAnalysisScopeSql})` : "t.style_pending>0";
    if(!bpmEnabled&&!styleEnabled) return;
    const jobs: Promise<void>[] = [];
    let localBusy=[...this.active.values()].some(job=>!job.controller);
    while(this.active.size<MAX_ENGINE_JOBS&&this.canStart()) {
      if(localBusy&&!styleEnabled) break;
      const ids=[...this.active.keys()];
      const item=db.prepare(`select t.id,t.full_path,t.file_hash,t.file_size,t.file_mtime_ms,t.bpm_pending,t.style_pending,
        (${styleEligible}) as style_eligible from tracks t
        join library_roots r on r.id=t.root_id where t.deleted_at is null and r.kind='music'
        and ((? and t.bpm_pending>0) or (? and (${styleEligible})))
        ${ids.length ? `and t.id not in (${ids.map(()=>"?").join(",")})` : ""}
        order by t.created_at,t.id limit 1`).get(+(bpmEnabled&&!localBusy),+styleEnabled,...ids) as (Item & {style_eligible:number})|undefined;
      if(!item) break;
      const kinds:Kind[]=[];
      if(bpmEnabled&&item.bpm_pending>0) kinds.push("bpm");
      const executable=styleEnabled&&item.style_eligible?enginePath:null;
      if(executable) kinds.push("style");
      else localBusy=true;
      const job={kinds,controller:executable?new AbortController():undefined};
      this.active.set(item.id,job);
      jobs.push(this.runJob(db,item,job,executable));
    }
    await Promise.all(jobs);
  }

  private async runJob(db:Database.Database,item:Item,{kinds,controller}:ActiveJob,enginePath:string|null) {
    try {
      await this.analyzeJob(db,item,kinds,controller,enginePath);
    } finally {
      this.active.delete(item.id);
      if(!this.stopped&&!this.refill) this.refill=setTimeout(()=>{
        this.refill=undefined;
        void this.tick();
      },250).unref();
    }
  }

  private async analyzeJob(db:Database.Database,item:Item,kinds:Kind[],controller:AbortController|undefined,enginePath:string|null) {
    let result:Result;
    let engine:EngineResult|undefined;
    try {
      const before=await stat(item.full_path);
      if(!this.canStart()||controller?.signal.aborted) return;
      if(controller&&enginePath) {
        engine=await this.analyzeWithEngine(enginePath,item.full_path,this.ffmpeg(),controller.signal);
        result={bpm:engine.reportedBpm,style:engine.label==="review"?null:engine.label};
      } else result=await new Promise<Result>((resolve,reject)=>{
        const worker=new Worker(bpmWorkerPath(__dirname),{workerData:{filename:item.full_path,ffmpegPath:this.ffmpeg()}});
        const timeout=setTimeout(()=>{void worker.terminate();reject(Error("Audio analysis timed out"));},180000);
        worker.once("message",value=>{clearTimeout(timeout);resolve(value);});
        worker.once("error",error=>{clearTimeout(timeout);reject(error);});
        worker.once("exit",code=>{clearTimeout(timeout);reject(Error(`Analysis worker exited before returning a result (${code})`));});
      });
      const after=await stat(item.full_path);
      if(before.size!==after.size||before.mtimeMs!==after.mtimeMs) throw Error("Audio changed during analysis; retry after scanning");
      if(result.bpm!=null&&(!Number.isFinite(result.bpm)||result.bpm<=0)) throw Error("Invalid analyser result");
    } catch(error) { engine=undefined;result={error:error instanceof Error?error.message:String(error)}; }
    if(this.stopped||controller?.signal.aborted||this.database()!==db) return;
    let styleOutcome: "processed" | "failed" | undefined;
    db.transaction(()=>{
      for(const kind of kinds) {
        // Leave BPM queued for the local worker if external analysis failed.
        if(kind==="bpm"&&controller&&result.error) continue;
        let value:number|string|null=null;
        let error=result.error??null;
        if(!error) {
          if(kind==="bpm") { value=roundBpm(result.bpm);error=value==null?"No tempo found":null; }
          else {
            try { value=!error&&result.style?mapDerivedStyle(db,result.style):null; }
            catch(e) { error=e instanceof Error?e.message:String(e); }
            if(value==null&&!error&&engine?.label!=="review") error="No style found";
          }
        }
        const update = db.prepare(`update tracks set derived_${kind}=?,${kind}_analysis_key=?,${kind}_error=?,${kind}_analyzed_at=?,${kind}_pending=0
          where id=? and file_hash=? and file_size is ? and file_mtime_ms is ? and deleted_at is null and ${kind}_pending=?`)
          .run(value,controller ? JSON.stringify([STYLE_ALGORITHM,item.file_hash,item.file_size,item.file_mtime_ms,
            engine?.engineVersion,engine?.schema,engine?.modelVersion]) : analysisKey(item,kind),
            error,new Date().toISOString(),item.id,item.file_hash,item.file_size,item.file_mtime_ms,item[`${kind}_pending`]);
        if(kind === "style" && update.changes) {
          db.prepare("update tracks set style_engine_result=? where id=?").run(engine ? JSON.stringify(engine) : null,item.id);
          styleOutcome=error?"failed":"processed";
        }
        if(kind === "bpm" && update.changes) db.prepare("update tracks set bpm_warnings=? where id=?")
          .run(JSON.stringify(result.warnings ?? []),item.id);
      }
    })();
    if(styleOutcome) {
      const progress=this.getStyleProgress(db,getStyleConfig(db).preference);
      progress.processed++;
      if(styleOutcome==="failed") progress.failed++;
    }
    this.revision++;this.changed();
  }
}
