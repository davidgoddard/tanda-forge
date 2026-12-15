import {test,expect} from "@playwright/test";
import {launchSeededApp,relaunchSeededApp} from "./support/electron-app";
import fs from "fs";
import path from "path";

const createMockEngine = (directory: string) => {
  const engine = path.join(directory, "mock éngine");
  fs.writeFileSync(engine,`#!/bin/sh
if [ "$1" = "--version" ]; then
  echo 'tango-audio-engine 0.52.0 (native-only)'
elif [ "$(head -c 4 "$1")" = RIFF ]; then
  case "$1" in
    *pulsé.wav) label=review ;;
    *) label=tango ;;
  esac
  echo '{"schema":1,"engineVersion":"0.52.0","modelVersion":"test","policy":"cap-5","candidate":"math-fusion","label":"'"$label"'","reason":"fixture","reportedBpm":120}'
else
  echo '{"error":"Invalid fixture audio"}'
  exit 1
fi
`,{mode:0o755});
  return engine;
};

const pulseWav = () => {
  const rate=11025, frames=rate*40;
  const buffer=Buffer.alloc(44+frames*2);
  buffer.write("RIFF",0);buffer.writeUInt32LE(buffer.length-8,4);buffer.write("WAVEfmt ",8);
  buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);
  buffer.writeUInt32LE(rate,24);buffer.writeUInt32LE(rate*2,28);buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);
  buffer.write("data",36);buffer.writeUInt32LE(frames*2,40);
  for(let t=.3;t<40;t+=.5) for(let j=0;j<250;j++) {
    const frame=Math.round(t*rate)+j;
    if(frame<frames)buffer.writeInt16LE(Math.round(24000*Math.sin(j*.7)*Math.exp(-j/40)),44+frame*2);
  }
  return buffer;
};

test("analysis panels, editor provenance, three policies and restart preserve manual values",async({},testInfo)=>{
  let launched=await launchSeededApp("full");
  try {
    let {page}=launched;
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="system"]').click();
    await page.locator("#bpm-preference").selectOption("prefer-user");
    await page.locator("#bpm-enabled").check();
    await expect(page.locator("#bpm-analyse")).toBeEnabled();
    await expect(page.locator("#style-enabled")).toBeDisabled();
    await expect(page.locator("#style-preference")).toBeDisabled();
    await page.evaluate(async()=>{
      const config=await window.tanda!.getStyleStatus();
      await window.tanda!.configureStyle({...config,enabled:true,preference:"prefer-user"});
    });
    await page.locator("#close-settings").click();
    await page.locator("#search-input").fill("Alberto Gomez Tango Uno");
    await page.locator("#search-button").click();
    const row=page.locator('#search-tracks [data-track-id="t1"]').first();
    await expect(row).toBeVisible();
    const openEditor = async () => {
      await expect(async () => {
        const edit = page.locator('.row-menu button[data-action="edit-track"]:visible');
        if (!(await edit.isVisible())) {
          await row.locator('button[data-action="row-menu"]').click({ timeout: 1000 });
        }
        await edit.click({ timeout: 1000 });
      }).toPass({ timeout: 10_000 });
    };
    await openEditor();
    await expect(page.locator("#track-editor-bpm")).toHaveValue("66");
    await expect(page.locator("#track-editor-genre")).toHaveValue("Tango");
    const readEditorColors = () => page.evaluate(() => ({
      label: getComputedStyle(document.querySelector('label[for="track-editor-title"]')!).color,
      field: getComputedStyle(document.querySelector("#track-editor-title")!).color,
      hint: getComputedStyle(document.querySelector("#track-editor-style-details")!).color,
    }));
    const darkColors = await readEditorColors();
    const originalClasses = await page.locator("body").getAttribute("class");
    await page.evaluate(() => {
      for (const name of [...document.body.classList]) {
        if (name.startsWith("theme-")) document.body.classList.remove(name);
      }
    });
    const lightColors = await readEditorColors();
    await page.locator("body").evaluate((body, classes) => { body.className = classes ?? ""; }, originalClasses);
    for (const colors of [darkColors, lightColors]) {
      expect(colors.label).not.toBe(colors.field);
      expect(colors.hint).not.toBe(colors.field);
    }
    expect(darkColors).not.toEqual(lightColors);
    await expect(page.locator("#track-editor-derived-section")).toBeHidden();
    await page.locator("#track-editor-notes").fill("Metadata-only edit");
    await page.locator("#track-editor-save").click();
    await expect.poll(()=>page.evaluate(()=>window.tanda!.getTrackBpm("t1"))).toMatchObject({bpm:66,bpm_override:null});
    expect(await page.evaluate(()=>window.tanda!.getTrackStyle("t1"))).toMatchObject({genre:"Tango",user_style:null});
    await openEditor();
    for(const kind of ["style"]) {
      const header=page.locator(`#track-editor-${kind}-details`).locator("..");
      const label=await header.locator("label").boundingBox();
      const details=await header.locator("p").boundingBox();
      expect(Math.abs(label!.y-details!.y)).toBeLessThan(10);
      expect(details!.x).toBeGreaterThan(label!.x);
    }
    const styleWidth=await page.locator("#track-editor-genre").evaluate(el=>el.getBoundingClientRect().width/el.parentElement!.getBoundingClientRect().width);
    expect(styleWidth).toBeGreaterThan(.8);
    await page.locator("#track-editor-tap").click();await page.waitForTimeout(500);await page.locator("#track-editor-tap").click();
    await expect(page.locator("#track-editor-bpm")).not.toHaveValue("");
    await page.locator("#track-editor-bpm").fill("73");
    await page.locator("#track-editor-genre").selectOption("Milonga");
    await expect(page.locator("#track-editor-style-details")).toContainText("User: Milonga");
    await expect(page.locator("#track-editor-style-details")).not.toContainText("Imported:");
    await page.screenshot({path:testInfo.outputPath("analysis-editor.png")});
    await page.locator("#track-editor-save").click();
    await expect.poll(()=>page.evaluate(()=>window.tanda!.getTrackBpm("t1"))).toMatchObject({user_bpm:73,bpm_override:73,bpm:73});
    expect(await page.evaluate(()=>window.tanda!.getTrackStyle("t1"))).toMatchObject({user_style:"Milonga",genre:"Milonga"});
    await page.evaluate(async()=>{
      await window.tanda!.configureBpm({...await window.tanda!.getBpmStatus(),enabled:false});
      await window.tanda!.configureStyle({...await window.tanda!.getStyleStatus(),enabled:false});
      await window.tanda!.configureBpm({...await window.tanda!.getBpmStatus(),enabled:true,preference:"derived-only"});
      await window.tanda!.configureStyle({...await window.tanda!.getStyleStatus(),enabled:true,preference:"derived-only"});
    });
    expect(await page.evaluate(()=>window.tanda!.getTrackBpm("t1"))).toMatchObject({bpm_override:73,bpm:null});
    expect(await page.evaluate(()=>window.tanda!.getTrackStyle("t1"))).toMatchObject({user_style:"Milonga",genre:"Milonga"});
    await page.evaluate(async()=>{
      await window.tanda!.configureBpm({...await window.tanda!.getBpmStatus(),preference:"default-only",enabled:false});
      await window.tanda!.configureStyle({...await window.tanda!.getStyleStatus(),preference:"default-only",enabled:false});
    });
    const root=launched.tempRoot;await launched.close({cleanup:false});launched=await relaunchSeededApp(root);page=launched.page;
    expect(await page.evaluate(()=>window.tanda!.getTrackBpm("t1"))).toMatchObject({user_bpm:73,bpm_override:73,bpm:73});
    expect(await page.evaluate(()=>window.tanda!.getTrackStyle("t1"))).toMatchObject({user_style:"Milonga",genre:"Milonga"});
  } finally {await launched.close();}
});

test("external engine supplies BPM and style, reanalyses, and handles future imports",async()=>{
  const realEngine=process.env.TANDA_E2E_ENGINE;
  test.skip(process.platform==="win32"&&!realEngine,"The executable fixture uses a POSIX shebang");
  let launched=await launchSeededApp("full");
  let {page}=launched;
  try {
    const engine=realEngine||createMockEngine(launched.tempRoot);
    if(realEngine) {
      expect(await page.evaluate(()=>window.tanda!.getDiagnosticsPaths()))
        .toMatchObject({ffmpegSource:"bundled"});
    }
    await page.evaluate(file=>window.tanda!.setE2eDialogResponses({openFilePaths:[file]}),engine);
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="system"]').click();
    await expect(page.locator("#style-engine-test")).toBeDisabled();
    await expect(page.locator("#style-open-review")).toBeDisabled();
    await expect(page.locator('[data-collection-id="style-review"]')).toHaveCount(0);
    await page.locator("#style-engine-browse").click();
    await expect(page.locator("#style-engine-status")).toContainText("Installed: 0.52.0");
    await expect(page.locator("#style-engine-downloads")).toBeVisible();
    await expect(page.locator("#style-engine-check-release")).toBeEnabled();
    await expect(page.locator("#style-engine-test")).toBeEnabled();
    await page.locator("#style-engine-test").click();
    await expect(page.locator("#style-engine-test-result")).toContainText("Test passed. Tango Audio Engine 0.52.0 and FFmpeg are ready.");
    await expect(page.locator("#style-open-review")).toHaveText("Review");
    await page.locator("#language-select").selectOption("fr");
    await expect(page.locator("#style-open-review")).toHaveText("Vérifier");
    await expect(page.locator("#style-engine-test-result")).toContainText("Test réussi");
    await page.locator("#language-select").selectOption("en");
    await expect(page.locator("#style-open-review")).toHaveText("Review");
    await expect(page.locator("#style-enabled")).toBeEnabled();
    await expect(page.locator("#style-preference")).toBeEnabled();
    await page.locator("#style-enabled").check();
    await expect(page.locator("#style-analyse")).toHaveText("Analyse unstyled tracks");
    await page.locator("#style-preference").selectOption("prefer-user");
    await expect(page.locator("#style-analyse")).toHaveText("Analyse all tracks");
    await page.locator("#close-settings").click();
    const existing=await page.evaluate(async()=> (await window.tanda!.getTracksByIds(["t1"]))[0]);
    fs.writeFileSync(existing.full_path,pulseWav());
    await page.evaluate(async()=>{
      const config=await window.tanda!.getBpmStatus();
      await window.tanda!.configureBpm({...config,enabled:true,preference:"derived-only",paused:false});
      await window.tanda!.configureStyle({...await window.tanda!.getStyleStatus(),enabled:true,preference:"prefer-user",paused:false});
      await window.tanda!.analyseBpm();await window.tanda!.analyseStyle();
    });
    await expect.poll(()=>page.evaluate(()=>window.tanda!.getTrackBpm("t1").then(t=>t?.derived_bpm)),{timeout:30000}).toBeGreaterThan(0);
    const analysed=await page.evaluate(()=>window.tanda!.getTrackBpm("t1"));
    expect(analysed?.user_bpm).toBe(66);
    await expect.poll(()=>page.evaluate(()=>window.tanda!.getTrackStyle("t1").then(t=>t?.engine_label)),{timeout:30000})
      .toMatch(/^(tango|vals|milonga|review)$/);
    await expect(page.locator("#style-status")).toContainText(/\d+ of \d+ processed/);
    const beforeStyle=await page.evaluate(()=>window.tanda!.getTrackStyle("t1"));
    expect(beforeStyle?.style_error).toBeNull();
    // Later deliberate edits take priority even in Always mode and survive reanalysis.
    await page.evaluate(async()=>{
      const track=(await window.tanda!.getTracksByIds(["t1"]))[0];
      await window.tanda!.updateTrack({...track,bpm:undefined,derivedBpm:77,genre:"Milonga"});
      await window.tanda!.analyseBpm();await window.tanda!.analyseStyle();
    });
    await expect.poll(()=>page.evaluate(()=>window.tanda!.getStyleStatus().then(s=>s.completed+s.failed)),{timeout:30000}).toBeGreaterThan(0);
    expect(await page.evaluate(()=>window.tanda!.getTrackStyle("t1"))).toMatchObject({user_style:"Milonga",genre:"Milonga"});
    expect(analysed?.bpm).toBe(analysed?.derived_bpm);
    expect(await page.evaluate(()=>window.tanda!.getTrackBpm("t1"))).toMatchObject({bpm:77,bpm_override:77});
    expect(Number.isInteger(analysed?.derived_bpm)).toBe(true);
    const addedPath=path.join(path.dirname(existing.full_path),"new BPM pulsé.wav");
    fs.writeFileSync(addedPath,pulseWav());
    await page.evaluate(()=>window.tanda!.scanKind("music"));
    const added=await page.evaluate(async file=>(await window.tanda!.listTracks()).find(t=>t.full_path===file),addedPath);
    expect(added).toBeTruthy();
    await expect.poll(()=>page.evaluate(id=>window.tanda!.getTrackBpm(id).then(t=>t?.derived_bpm),added!.id),{timeout:30000}).toBeGreaterThan(0);
    expect(await page.evaluate(id=>window.tanda!.getTrackBpm(id),added!.id)).toMatchObject({user_bpm:null,bpm_error:null});
    await expect.poll(()=>page.evaluate(id=>window.tanda!.getTrackStyle(id).then(t=>t?.engine_label),added!.id),{timeout:30000})
      .toMatch(/^(tango|vals|milonga|review)$/);
    const fresh=await page.evaluate(id=>window.tanda!.getTrackStyle(id),added!.id);
    expect(fresh?.genre).toBe(fresh?.derived_style);
    if (!realEngine) {
      expect(await page.evaluate(()=>window.tanda!.listUnstyledTrackIds())).toContain(added!.id);
      expect(await page.evaluate(()=>window.tanda!.listStyleReviewTrackIds())).toContain(added!.id);
      await page.locator("#open-settings").click();
      await page.locator('button[data-tab="system"]').click();
      await page.locator("#style-open-review").click();
      await expect(page.locator("#mode-select")).toHaveValue("edit");
      await expect(page.locator('[data-collection-id="style-review"]')).toHaveClass(/active/);
      const reviewRow=page.locator(`#clip-tracks [data-track-id="${added!.id}"]`).first();
      await reviewRow.click();
      await expect(page.locator("#track-editor")).toHaveClass(/open/);
      await expect(page.locator("#now-playing-track")).toContainText(added!.title);
      await expect(page.locator("#track-editor-style-details")).toContainText("Needs review");
      await page.locator("#track-editor-genre").selectOption("Tango");
      await page.locator("#track-editor-save").click();
      await expect.poll(()=>page.evaluate(()=>window.tanda!.listStyleReviewTrackIds())).not.toContain(added!.id);
      expect(await page.evaluate(()=>window.tanda!.listUnstyledTrackIds())).not.toContain(added!.id);
      await expect(page.locator(`#clip-tracks [data-track-id="${added!.id}"]`)).toHaveCount(0);
      await expect(page.locator('[data-collection-id="style-review"]')).toHaveCount(0);
      await expect(page.locator('[data-collection-id="general"]')).toHaveClass(/active/);
      await expect(page.locator("#style-open-review")).toBeDisabled();
    }
    // Invalid seed audio must leave derived style unset and remain retryable.
    await expect.poll(()=>page.evaluate(()=>window.tanda!.getStyleStatus().then(s=>s.failed)),{timeout:30000}).toBeGreaterThan(0);
    const root=launched.tempRoot;
    await launched.close({cleanup:false});
    launched=await relaunchSeededApp(root);page=launched.page;
    expect(await page.evaluate(()=>window.tanda!.testStyleEngine())).toMatchObject({filename:engine,version:"0.52.0"});
  } finally {await launched.close();}
});

test("classifies only unstyled tracks and resolves a review through the editor", async () => {
  test.skip(process.platform === "win32", "The deterministic engine fixture uses a POSIX shebang");
  const launched = await launchSeededApp("full");
  const { page } = launched;
  try {
    const [tagged] = await page.evaluate(() => window.tanda!.getTracksByIds(["t1"]));
    const musicDir = path.dirname(tagged.full_path);
    const classifiedPath = path.join(musicDir, "Unstyled classification.wav");
    const reviewPath = path.join(musicDir, "Unstyled review pulsé.wav");
    const audio = pulseWav();
    for (const file of [classifiedPath, reviewPath]) fs.writeFileSync(file, audio);
    await page.evaluate(() => window.tanda!.scanKind("music"));
    fs.writeFileSync(tagged.full_path, audio);
    const tracks = await page.evaluate(() => window.tanda!.listTracks());
    const classified = tracks.find(track => track.full_path === classifiedPath)!;
    const review = tracks.find(track => track.full_path === reviewPath)!;
    expect(await page.evaluate(() => window.tanda!.listUnstyledTrackIds()))
      .toEqual(expect.arrayContaining([classified.id, review.id]));

    const engine = createMockEngine(launched.tempRoot);
    await page.evaluate(file => window.tanda!.setE2eDialogResponses({ openFilePaths: [file] }), engine);
    await page.locator("#mode-select").selectOption("prep");
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="system"]').click();
    await page.locator("#style-engine-browse").click();
    await page.locator("#style-engine-test").click();
    await expect(page.locator("#style-engine-test-result")).toContainText("Test passed");
    await page.locator("#style-enabled").check();
    await expect(page.locator("#style-preference")).toHaveValue("default-only");
    await page.locator("#style-pause").click();
    await expect(page.locator("#style-pause")).toHaveText("Resume analysis");
    await expect(page.locator("#style-analyse")).toHaveText("Analyse unstyled tracks");
    await page.locator("#style-analyse").click();
    await expect(page.locator("#style-status")).toContainText("2 of 2 processed · 0 unsuccessful");
    expect(await page.evaluate(() => window.tanda!.getTrackStyle("t1")))
      .toMatchObject({ genre: tagged.genre, engine_label: null });
    expect(await page.evaluate(id => window.tanda!.getTrackStyle(id), classified.id))
      .toMatchObject({ genre: "Tango", engine_label: "tango" });
    expect(await page.evaluate(() => window.tanda!.listStyleReviewTrackIds())).toEqual([review.id]);
    expect(await page.evaluate(() => window.tanda!.listUnstyledTrackIds())).toEqual([review.id]);

    await page.locator("#style-open-review").click();
    await expect(page.locator("#mode-select")).toHaveValue("edit");
    await expect(page.locator('[data-collection-id="style-review"]')).toHaveClass(/active/);
    await page.locator(`#clip-tracks [data-track-id="${review.id}"]`).first().click();
    await expect(page.locator("#now-playing-track")).toContainText(review.title);
    await expect(page.locator("#track-editor-style-details")).toContainText("Needs review");
    await page.locator("#track-editor-genre").selectOption("Milonga");
    await page.locator("#track-editor-save").click();
    await expect(page.locator('[data-collection-id="style-review"]')).toHaveCount(0);
    await expect(page.locator('[data-collection-id="general"]')).toHaveClass(/active/);
    expect(await page.evaluate(id => window.tanda!.getTrackStyle(id), review.id))
      .toMatchObject({ genre: "Milonga", user_style: "Milonga" });
    expect(await page.evaluate(() => window.tanda!.listUnstyledTrackIds())).toEqual([]);
  } finally {
    await launched.close();
  }
});

test("System and Playlist group related controls and use matching dropdown styling",async({},testInfo)=>{
  const launched=await launchSeededApp("empty");
  const {page}=launched;
  try {
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="system"]').click();
    const bpm=page.locator("#bpm-settings");
    await expect(bpm.locator("h4")).toHaveText("BPM");
    const bpmBox=await bpm.boundingBox();
    const styleBox=await page.locator("#style-settings").boundingBox();
    expect(Math.abs(bpmBox!.y-styleBox!.y)).toBeLessThan(2);
    expect(styleBox!.x).toBeGreaterThan(bpmBox!.x+bpmBox!.width);
    expect(await bpm.evaluate(panel=>panel.nextElementSibling?.querySelector("h4")?.textContent)).toBe("Tango Audio Engine");
    await expect(page.locator(".analysis-feature-panel h5")).toHaveCount(2);
    expect(await page.locator(".analysis-feature-panel h5").evaluateAll(headings =>
      headings.every(heading => getComputedStyle(heading).textTransform === "uppercase")
    )).toBe(true);
    const analysisCheckboxStyles=await page.locator("#style-enabled, #energy-enabled").evaluateAll(checkboxes =>
      checkboxes.map(checkbox => {
        const style=getComputedStyle(checkbox);
        return {width:style.width,height:style.height,accentColor:style.accentColor};
      })
    );
    expect(analysisCheckboxStyles[1]).toEqual(analysisCheckboxStyles[0]);
    await expect(page.locator('.settings-tab[data-tab="system"] #tanda-size-input')).toHaveCount(0);
    expect(await page.locator("#clear-play-counts").evaluate(button=>button.closest("section")?.querySelector("h4")?.textContent)).toBe("Collections");
    const selectStyles=await page.evaluate(()=>["language-select","bpm-preference"].map(id=>{
      const style=getComputedStyle(document.getElementById(id)!);
      return {borderRadius:style.borderRadius,padding:style.padding,background:style.backgroundColor,color:style.color};
    }));
    expect(selectStyles[1]).toEqual(selectStyles[0]);
    await bpm.scrollIntoViewIfNeeded();
    await page.screenshot({path:testInfo.outputPath("bpm-system-panel.png")});
    await page.locator('button[data-tab="playlist"]').click();
    const patterns = page.locator('.settings-tab[data-tab="playlist"] #playlist-patterns');
    await expect(patterns.getByRole("heading", { name: "Playlist patterns" })).toBeVisible();
    await expect(patterns.getByRole("textbox", { name: "Tanda sequence" })).toBeVisible();
    await expect(patterns.getByRole("combobox", { name: "Cortina set" })).toBeVisible();
    const size = patterns.getByRole("spinbutton", { name: "Default tanda size" });
    await expect(size).toBeVisible();
    await size.fill("4");
    await size.blur();
    await page.locator('button[data-tab="system"]').click();
    await page.locator('button[data-tab="playlist"]').click();
    await expect(size).toHaveValue("4");
  } finally {await launched.close();}
});

test("Icelandic refreshes static and dynamically rendered editing diagnostics",async()=>{
  const launched=await launchSeededApp("full");
  const {page}=launched;
  try {
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="system"]').click();
    await page.locator("#language-select").selectOption("is");
    await expect(page.locator("#playlist-filter")).toHaveAttribute("placeholder","Sía spilunarlista");
    await expect(page.locator("#track-editor h2")).toHaveText("Breyta lagi");
    await expect(page.locator('label[for="track-editor-artist"]')).toHaveText("Flytjandi");
    await expect(page.locator("#track-editor-save")).toHaveText("Vista");
    await page.locator('button[data-tab="diagnostics"]').click();
    await expect(page.locator("#diagnostics-ffmpeg-tools-result"))
      .toHaveText("Engin sérsniðin FFmpeg verkfærimappa stillt.");
    await expect(page.locator("#diagnostics-track-length-issues")).not.toContainText("Under 1 minute");
    await expect(page.locator("#diagnostics-track-length-issues")).not.toContainText("Excessive trim");
  } finally {
    await launched.close();
  }
});

test("Library setup separates roots, style definitions and optional legacy mapping",async({},testInfo)=>{
  const launched=await launchSeededApp("full");
  const {page}=launched;
  try {
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="library"]').click();
    await page.locator('[data-step-expand="roots"]').click();
    await page.locator("#library-roots-done").click();
    await expect(page.locator("#library-workflow-panel-styles")).toBeVisible();
    await expect(page.locator("#style-families-section")).toBeVisible();
    await expect(page.locator('[data-step="legacy-styles"]')).toBeHidden();
    await expect(page.locator('[data-step="legacy-import"]')).toBeHidden();
    await expect(page.locator("#style-family-list")).toContainText("Traditional");
    await page.screenshot({path:testInfo.outputPath("library-style-step.png")});
    await page.locator("#library-styles-done").click();
    await expect(page.locator("#library-workflow-panel-analysis")).toBeVisible();
  } finally { await launched.close(); }
});

test("renames Waltz from Library settings and migrates the sequence and assignments", async () => {
  const launched = await launchSeededApp("full");
  const { page } = launched;
  try {
    await page.locator("#open-settings").click();
    await page.locator('button[data-tab="library"]').click();
    await page.locator('[data-step-expand="roots"]').click();
    await page.locator("#library-roots-done").click();
    const row = page.locator(".style-family-row").filter({ hasText: "Waltz" });
    await row.getByRole("button", { name: "Rename…" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename style family" });
    await dialog.getByLabel("Base style").fill("Vals");
    await dialog.getByLabel("Code").fill("V");
    await dialog.getByRole("button", { name: "Rename and migrate" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("#style-family-list")).toContainText("Vals");
    await expect(page.locator("#playlist-sequence")).toHaveValue(/\b3v\b/i);
    const styles = await page.evaluate(async () => {
      const tandas = await window.tanda.listTandas();
      return tandas.find((tanda) => tanda.name === "Waltz Trio")?.styles;
    });
    expect(styles).toContain("Vals");
  } finally {
    await launched.close();
  }
});
