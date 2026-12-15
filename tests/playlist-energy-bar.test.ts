import { describe, expect, it } from "vitest";
import { buildEnergyColourNeighbourhood, buildEnergySearchRange, buildEnergySpectrumBand, energyColour, energyColoursForTracks } from "../app/src/renderer/modules/playlist-energy-bar";

describe("experimental playlist energy bar", () => {
  it("uses neutral grey for unavailable analysis", () => expect(energyColour(null)).toBe("#777"));
  it("orders gentle and energetic hues", () => expect(energyColour(10)).not.toBe(energyColour(90)));
  it("creates one segment per tanda track", () => {
    const colours = energyColoursForTracks(["a", "b"], new Map([
      ["a", { id: "a", kinetic_energy_score: 20, expressive_energy_score: 90 }],
      ["b", { id: "b", kinetic_energy_score: 80, expressive_energy_score: 30 }],
    ]));
    expect(colours).toHaveLength(2);
    expect(colours[0].kinetic).not.toBe(colours[1].kinetic);
    expect(colours[0].expressive).not.toBe(colours[1].expressive);
  });
  it("builds distinct lower, similar, and higher search bands", () => {
    expect(buildEnergySearchRange(50, "lower")).toEqual({ energyMax: 45 });
    expect(buildEnergySearchRange(50, "similar")).toEqual({ energyMin: 45, energyMax: 55 });
    expect(buildEnergySearchRange(50, "higher")).toEqual({ energyMin: 55 });
  });
  it("groups slider targets into broad fifths of the energy spectrum", () => {
    expect(buildEnergySpectrumBand(0)).toEqual({ energyMin: 0, energyMax: 20 });
    expect(buildEnergySpectrumBand(39)).toEqual({ energyMin: 20, energyMax: 40 });
    expect(buildEnergySpectrumBand(67)).toEqual({ energyMin: 60, energyMax: 80 });
    expect(buildEnergySpectrumBand(100)).toEqual({ energyMin: 80, energyMax: 100 });
  });
  it("admits the selected colour fifth and its neighbouring colour fifths", () => {
    expect(buildEnergyColourNeighbourhood(10)).toEqual({ energyMin: 0, energyMax: 40 });
    expect(buildEnergyColourNeighbourhood(35)).toEqual({ energyMin: 0, energyMax: 60 });
    expect(buildEnergyColourNeighbourhood(55)).toEqual({ energyMin: 20, energyMax: 80 });
    expect(buildEnergyColourNeighbourhood(70)).toEqual({ energyMin: 40, energyMax: 100 });
    expect(buildEnergyColourNeighbourhood(90)).toEqual({ energyMin: 60, energyMax: 100 });
  });
});
