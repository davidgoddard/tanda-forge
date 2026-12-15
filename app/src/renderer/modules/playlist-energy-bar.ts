type EnergyTrack = {
  id: string;
  energy_score?: number | null;
  kinetic_energy_score?: number | null;
  expressive_energy_score?: number | null;
};

export const energyColour = (score: number | null | undefined) => {
  if (typeof score !== "number" || !Number.isFinite(score)) return "#777";
  const bounded = Math.max(0, Math.min(100, score));
  const hue = bounded <= 50 ? 220 - bounded * 3.2 : 60 - (bounded - 50) * 1.2;
  return `hsl(${hue} 75% 52%)`;
};

export const energyColoursForTracks = (trackIds: string[], tracks: ReadonlyMap<string, EnergyTrack>) =>
  (trackIds.length ? trackIds : [""]).map((id) => ({
    kinetic: energyColour(tracks.get(id)?.kinetic_energy_score ?? tracks.get(id)?.energy_score),
    expressive: energyColour(tracks.get(id)?.expressive_energy_score),
  }));

export const createPlaylistEnergyBar = (
  trackIds: string[], tracks: ReadonlyMap<string, EnergyTrack>, t: (key: string) => string,
) => {
  const bar = document.createElement("span");
  bar.className = "playlist-energy-bar";
  bar.setAttribute("aria-label", t("energyBarLabel"));
  const ids = trackIds.length ? trackIds : [""];
  const colours = energyColoursForTracks(ids, tracks);
  for (const dimension of ["kinetic", "expressive"] as const) {
    const lane = document.createElement("span");
    lane.className = `playlist-energy-lane playlist-energy-${dimension}`;
    const label = t(dimension === "kinetic" ? "energyKineticLabel" : "energyExpressiveLabel");
    lane.setAttribute("aria-label", label);
    ids.forEach((id, index) => {
      const track = tracks.get(id);
      const score = dimension === "kinetic"
        ? track?.kinetic_energy_score ?? track?.energy_score
        : track?.expressive_energy_score;
      const segment = document.createElement("i");
      segment.className = "playlist-energy-segment";
      segment.style.backgroundColor = colours[index][dimension];
      segment.title = typeof score === "number"
        ? `${label} ${Math.round(score)}`
        : `${label} — ${t("energyUnavailable")}`;
      lane.append(segment);
    });
    bar.append(lane);
  }
  return bar;
};

export const createTrackEnergyBar = (track: EnergyTrack, t: (key: string) => string) =>
  createPlaylistEnergyBar([track.id], new Map([[track.id, track]]), t);

export const buildEnergySearchRange = (
  score: number,
  direction: "lower" | "similar" | "higher",
  band = 5,
) => direction === "similar"
  ? { energyMin: score - band, energyMax: score + band }
  : direction === "lower"
    ? { energyMax: score - band }
    : { energyMin: score + band };

export const buildEnergySpectrumBand = (score: number) => {
  const bounded = Math.max(0, Math.min(100, score));
  const energyMin = Math.min(80, Math.floor(bounded / 20) * 20);
  return { energyMin, energyMax: Math.min(100, energyMin + 20) };
};

export const buildEnergyColourNeighbourhood = (target: number) => {
  const band = buildEnergySpectrumBand(target);
  return {
    energyMin: Math.max(0, band.energyMin - 20),
    energyMax: Math.min(100, band.energyMax + 20),
  };
};
