import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("perceived energy research isolation", () => {
  const source = readFileSync("research/perceived-energy/cli.mjs", "utf8");
  const web = readFileSync("research/perceived-energy/web.html", "utf8");
  it("opens the source database read-only and clones through SQLite backup", () => {
    expect(source).toContain("readonly:true,fileMustExist:true");
    expect(source).toContain("await sourceDb.backup(dbFile)");
  });
  it("does not turn failed analysis into a low score", () => {
    expect(source).toContain("where status='ok'");
    expect(source).toContain('status:"error"');
  });
  it("defines kinetic energy as rhythmic propulsion without expressive spread", () => {
    expect(source).toContain('const kineticNames=["power.pulseExcessOn.mean","power.repeat.mean","power.anticipation.mean","power.bassPulseModulation.mean"]');
    expect(source).toContain('kinetic:.08*tempo+.38*kz(kineticNames[0])+.27*kz(kineticNames[1])+.17*kz(kineticNames[2])+.1*kz(kineticNames[3])');
    expect(source).toContain('"pilot-dual-v2-propulsion"');
  });
  it("stores ordered recording identifiers in annotations", () => {
    expect(source).toContain("first_track_id text not null,second_track_id text not null");
  });
  it("selects one exact style without deleting annotations", () => {
    expect(source).toContain('"Tango - Traditional"');
    expect(source).toContain("trim(coalesce(t.genre,''))=?");
    expect(source).not.toContain('delete from energy_annotations');
  });
  it("resumes each clicked track at its remembered playback position", () => {
    expect(web).toContain("const positions=new Map()");
    expect(web).toContain("positions.set(loadedTrackId,player.currentTime)");
    expect(web).toContain("switchingTrack=false");
    expect(web).toContain("player.currentTime=initial");
    expect(web).toContain("select(Number(row.dataset.i),true)");
  });
  it("aligns listening with the centre of the analysed passage", () => {
    expect(source).toContain('PASSAGE_WINDOW="source-15-45s-v1"');
    expect(source).toContain('["-v","error","-y","-ss","15"');
    expect(web).toContain("DEFAULT_START_SECONDS=10,AUDITION_END_SECONDS=20");
    expect(web).toContain("player.currentTime>=AUDITION_END_SECONDS");
  });
});
