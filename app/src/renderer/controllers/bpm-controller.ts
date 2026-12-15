import { analysisValueSource, resolveAnalysisValue, roundBpm } from "../../shared/bpm.js";
import type { AppApi } from "../../shared/types.js";
import type { BpmStatus, BpmTrack, BpmPreference } from "../../shared/bpm.js";
import { normalizeStyleValue } from "../../shared/style-analysis.js";
import type { StyleEngineStatus, StyleStatus, StyleTrack } from "../../shared/style-analysis.js";

export const createBpmController = (options: {
  api:AppApi;
  t:(key:string,params?:Record<string,string|number>)=>string;
  confirm:(message:string)=>Promise<boolean>;
  permitted:()=>boolean;
  refresh:()=>Promise<void>;
  error:(message:string)=>void;
  styleBaselineChanged?:(style:string)=>void;
  energyEnabled?:()=>boolean;
}) => {
  const {api,t}=options;
  let track:BpmTrack|null=null;
  let trackId:string|null=null;
  let styleTrack:StyleTrack|null=null;
  let baseline="";
  let editorEnabled=false;
  let baselineStyle="";
  let polling=false;
  let configuring=false;
  let lastPermit:boolean|undefined;
  let refreshedRevision:number|undefined;
  const derived=document.querySelector<HTMLInputElement>("#track-editor-derived-bpm")!;
  const derivedSection=document.querySelector<HTMLElement>("#track-editor-derived-section")!;
  const styleInput=document.querySelector<HTMLSelectElement>("#track-editor-genre")!;
  const report=(error:unknown)=>options.error(t("analysisFailed",{message:error instanceof Error?error.message:String(error)}));
  const engineLabel=document.querySelector<HTMLElement>("#style-engine-status");
  const engineTest=document.querySelector<HTMLButtonElement>("#style-engine-test");
  const translatedMessages=new Map<HTMLElement,()=>string>();
  const showMessage=(element:HTMLElement,render:()=>string)=>{
    translatedMessages.set(element,render);
    element.textContent=render();
  };
  let engineReady=false;
  const showEngine=(status:StyleEngineStatus|null)=>{
    if(!status||!engineLabel)return;
    engineReady=Boolean(status.version&&!status.error);
    if(engineTest) engineTest.disabled=!status.filename;
    showMessage(engineLabel,()=>status.filename
      ? [status.version&&t("styleEngineInstalled",{version:status.version}),status.filename,
        status.error?t("analysisFailed",{message:status.error}):engineReady&&t("bpmReady")].filter(Boolean).join(" · ")
      : t("styleEngineUnconfigured"));
    panels[1].render();
  };
  const checkEngine=(probe:()=>Promise<StyleEngineStatus|null>)=>void probe().then(showEngine).catch(report);
  const engineBrowse=document.querySelector<HTMLButtonElement>("#style-engine-browse");
  const engineTestResult=document.querySelector<HTMLElement>("#style-engine-test-result");
  engineBrowse?.addEventListener("click",()=>{
    if(engineTestResult) engineTestResult.hidden=true;
    checkEngine(api.browseStyleEngine);
  });
  engineTest?.addEventListener("click",async()=>{
    if(!engineTestResult)return;
    engineTest.disabled=true;
    if(engineBrowse) engineBrowse.disabled=true;
    engineTestResult.hidden=false;
    showMessage(engineTestResult,()=>t("styleEngineTesting"));
    try {
      const status=await api.testStyleEngine();
      showEngine(status);
      showMessage(engineTestResult,()=>status.error
        ? t("styleEngineTestFailed",{message:status.error})
        : status.version
          ? t("styleEngineTestPassed",{version:status.version})
          : t("styleEngineUnconfigured"));
    } catch(error) {
      showMessage(engineTestResult,()=>t("styleEngineTestFailed",{message:error instanceof Error?error.message:String(error)}));
      engineTest.disabled=false;
    } finally {
      if(engineBrowse) engineBrowse.disabled=false;
    }
  });
  if(engineLabel&&api.testStyleEngine) checkEngine(api.testStyleEngine);
  for(const [id,page] of [["repo","repo"],["downloads","releases"]] as const) {
    document.querySelector(`#style-engine-${id}`)?.addEventListener("click",()=>{
      void api.openStyleEngineGitHub(page).catch(report);
    });
  }
  const releaseCheck=document.querySelector<HTMLButtonElement>("#style-engine-check-release");
  const releaseLabel=document.querySelector<HTMLElement>("#style-engine-release");
  releaseCheck?.addEventListener("click",async()=>{
    if(!releaseLabel)return;
    releaseCheck.disabled=true;
    releaseLabel.hidden=false;
    try {
      const release=await api.getStyleEngineRelease();
      showMessage(releaseLabel,()=>release
        ? [t("styleEngineAvailable",{version:release.version}),
          !release.compatible&&t("styleEngineUnsupported"),
          !release.hasDownloads&&t("styleEngineNoAssets")].filter(Boolean).join(" · ")
        : t("styleEngineReleaseUnknown"));
    } catch {
      showMessage(releaseLabel,()=>t("styleEngineReleaseUnknown"));
    } finally { releaseCheck.disabled=false; }
  });
  const panels=(["bpm","style"] as const).map(kind=>{
    const enabled=document.querySelector<HTMLInputElement>(`#${kind}-enabled`)!;
    const preference=document.querySelector<HTMLSelectElement>(`#${kind}-preference`)!;
    const pause=document.querySelector<HTMLButtonElement>(`#${kind}-pause`)!;
    const retry=document.querySelector<HTMLButtonElement>(`#${kind}-retry`)!;
    const analyse=document.querySelector<HTMLButtonElement>(`#${kind}-analyse`)!;
    const label=document.querySelector<HTMLElement>(`#${kind}-status`)!;
    const get=()=>kind==="bpm"?api.getBpmStatus():api.getStyleStatus();
    let status:BpmStatus|StyleStatus;
    const render=()=>{
      if(!status)return;
      enabled.checked=status.enabled;preference.value=status.preference;
      const needsEngine=kind==="style"&&!!engineLabel&&!engineReady;
      const sharedEnabled=status.enabled||(kind==="style"&&options.energyEnabled?.()===true);
      enabled.disabled=needsEngine&&!status.enabled;
      preference.disabled=needsEngine;
      pause.disabled=retry.disabled=analyse.disabled=!sharedEnabled||needsEngine;
      if(kind==="style") {
        const key=status.preference==="default-only"&&options.energyEnabled?.()!==true?"analysisUnstyled":"analysisAll";
        analyse.setAttribute("data-i18n",key);
        analyse.textContent=t(key);
      }
      pause.textContent=t(status.paused?"bpmResume":"bpmPause");
      const state=!sharedEnabled?"analysisDisabled":status.paused?"bpmPaused":status.suspended?"bpmSuspended":status.running?"bpmRunning":"bpmReady";
      const progress="queueProgress" in status
        ? t("styleQueueProgress",status.queueProgress)
        : t("bpmProgress",{completed:status.completed,total:status.total,failed:status.failed});
      label.textContent=(needsEngine?"":t(state)+" · ")+progress;
      if (status.pending) label.textContent += " · "+t("analysisQueued",{count:status.pending});
    };
    const action=(fn:()=>Promise<BpmStatus>)=>async()=>{
      if(configuring)return;configuring=true;
      try { status=await fn();render();await options.refresh();await refreshTrackDetails();renderDetails(); }
      catch(error){report(error);} finally{configuring=false;render();}
    };
    const configure=(next:BpmStatus)=>kind==="bpm"?api.configureBpm(next):api.configureStyle(next);
    enabled.addEventListener("change",action(()=>configure({...status,enabled:enabled.checked})));
    preference.addEventListener("change",action(()=>configure({...status,preference:preference.value as BpmPreference})));
    pause.addEventListener("click",action(()=>configure({...status,paused:!status.paused})));
    retry.addEventListener("click",action(()=>kind==="bpm"?api.retryBpm():api.retryStyle()));
    analyse.addEventListener("click",action(async()=>{
      // Apply the selected scope before resuming a paused queue.
      const queued=await (kind==="bpm"?api.analyseBpm():api.analyseStyle());
      return queued.paused?configure({...queued,paused:false}):queued;
    }));
    return {get,render,status:()=>status,set:(next:BpmStatus)=>{status=next;render();}};
  });
  const showDetails=<T>(kind:string,config:BpmStatus|undefined,imported:T|null,derived:T|null,user:T|null,error:string|null,manualActive:boolean)=>{
    if(!config)return;
    const source=analysisValueSource(config,imported,derived,user,manualActive);
    const value=resolveAnalysisValue(config,imported,derived,user,manualActive);
    document.querySelector<HTMLElement>(`#track-editor-${kind}-details`)!.textContent=t("analysisValues",{
      entered: user != null ? t("analysisUserValue",{user:String(user)})+" · "
        : imported != null ? t("analysisImportedValue",{imported:String(imported)})+" · " : "",
      derived:String(derived??"—"),
      effective:String(value??"—"),source:t(`analysisSource_${source}`),
    })+(error?" · "+t("analysisFailed",{message:error}):"");
  };
  const fillStyle=()=>{
    const value=normalizeStyleValue(styleTrack?.genre)??"";
    if(value && !Array.from(styleInput.options).some(option=>option.value===value)) {
      const option=document.createElement("option");
      option.value=option.textContent=value;
      styleInput.appendChild(option);
    }
    styleInput.value=baselineStyle=value;
  };
  const refreshTrackDetails=async()=>{
    const id=trackId;
    if(!id)return;
    const [b,s]=await Promise.all([api.getTrackBpm(id),api.getTrackStyle(id)]);
    if(trackId!==id)return;
    const untouchedStyle=styleInput.value===baselineStyle;
    track=b;styleTrack=s;
    if(untouchedStyle){fillStyle();options.styleBaselineChanged?.(baselineStyle);}
    renderDetails();
  };
  const renderDetails=()=>{
    const user=derived.value !== baseline && derived.value.trim()?roundBpm(Number(derived.value)):track?.bpm_override??null;
    showDetails("bpm",panels[0].status(),roundBpm(track?.user_bpm),roundBpm(track?.derived_bpm),user,track?.bpm_error??null,derived.value !== baseline || track?.bpm_override_active===1);
    showDetails("style",panels[1].status(),normalizeStyleValue(styleTrack?.imported_style),normalizeStyleValue(styleTrack?.derived_style),
      normalizeStyleValue(styleInput.value !== baselineStyle ? styleInput.value : null)||normalizeStyleValue(styleTrack?.user_style),styleTrack?.style_error??null,styleInput.value !== baselineStyle || styleTrack?.user_style_active===1);
    if(styleTrack?.engine_label==="review") {
      document.querySelector<HTMLElement>("#track-editor-style-details")!.textContent +=
        " · "+t("styleEngineReview")+(styleTrack.engine_reason?" · "+styleTrack.engine_reason:"");
    }
  };
  derived.addEventListener("input",renderDetails);
  styleInput.addEventListener("change",renderDetails);
  derived.addEventListener("change",()=>{if(derived.value.trim())derived.value=String(roundBpm(Number(derived.value))??"");renderDetails();});
  const permissionChanged=()=>{
    const allowed=options.permitted();
    if(allowed!==lastPermit){lastPermit=allowed;void api.permitBpm(allowed).catch(report);}
  };
  const poll=async()=>{
    if(polling||configuring)return;polling=true;
    try {
      await api.permitBpm(options.permitted());
      const next=await Promise.all(panels.map(panel=>panel.get()));
      next.forEach((value,i)=>panels[i].set(value));
      const revision=Math.max(...next.map(value=>value.revision));
      if(revision!==refreshedRevision) {
        await options.refresh();
        refreshedRevision=revision;
        await refreshTrackDetails();
      }
    } catch(error){report(error);} finally{polling=false;}
  };
  return {
    refreshLanguage(){
      for(const [element,render] of translatedMessages) element.textContent=render();
      panels.forEach(panel=>panel.render());
      renderDetails();
    },
    permissionChanged,
    async start(){await poll();window.setInterval(()=>{void poll();},2000);},
    async load(id:string){
      trackId=id;
      const [b,s,bs,ss]=await Promise.all([api.getTrackBpm(id),api.getTrackStyle(id),api.getBpmStatus(),api.getStyleStatus()]);
      track=b;styleTrack=s;panels[0].set(bs);panels[1].set(ss);
      editorEnabled=bs.enabled;
    },
    fill(){
      fillStyle();
      derivedSection.hidden=true;
      derived.value=baseline=String(roundBpm(track?.bpm_override??track?.derived_bpm)??"");
      renderDetails();
      return track?.bpm ?? track?.user_bpm;
    },
    dirty(){return editorEnabled&&derived.value!==baseline;},
    editedStyle(){return styleInput.value===baselineStyle?undefined:styleInput.value;},
    async correction(editedBpm?: number | null):Promise<{cancelled:boolean;derivedBpm?:number|null}>{
      if (editorEnabled && editedBpm !== undefined) {
        return { cancelled: false, derivedBpm: editedBpm };
      }
      if(!editorEnabled||derived.value===baseline)return {cancelled:false};
      const raw=derived.value.trim()===""?null:Number(derived.value);
      const value=raw===null?null:Math.round(raw);
      if(value!==null&&(!Number.isFinite(raw)||(raw ?? 0)<1||(raw ?? 0)>1000)){report(Error(t("bpmInvalid")));return {cancelled:true};}
      if(!await options.confirm(t(value===null?"bpmClearConfirm":"bpmCorrectionConfirm",{value:value??""})))return {cancelled:true};
      return {cancelled:false,derivedBpm:value};
    },
  };
};
