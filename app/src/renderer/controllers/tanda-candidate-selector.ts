import {
findExactOrderedTandaMatch,
filterForArtistDiversity,
getTandaGenerationPhaseRules,
groupGenerationSeedsByArtist,
hasFineGrainedStyleCapacity,
orderTandaTracksByBpm,
scoreTandaTrackCohesion,
scoreTandaEnergySpread,
scoreTrackEnergyDistance,
TANDA_GENERATION_PHASES,
} from "../../shared/playlist-auto-generation.js";
import { areArtistsGapSatisfied,filterByArtistRepeatGap } from "../../shared/playlist-diversity.js";
import { tandaCompletionCombinationKey } from "../../shared/tanda-completion.js";
import { collectStylesFromTracks } from "../../shared/tanda-utils.js";
import type { TrackRow } from "../../shared/types.js";
import type { TandaDraft } from "../domain.js";

const singerKey = (track: TrackRow) => (track.singer ?? "").trim().toLowerCase();

interface TandaCandidateDependencies {
  getTandaTracks: (tanda: TandaDraft) => TrackRow[];
  artistKey: (track: TrackRow) => string;
  yearValue: (track: TrackRow) => number | null;
  isAutofillTrackUsed: (track: TrackRow, used: Set<string>) => boolean;
  validateTandaForSlot: (tanda: TandaDraft, slot: number) => { ok: boolean };
  getDefaultTandaSize: () => number;
  getDefaultPlaylistTandaSize: (slot: number) => number;
  getDefaultPlaylistStyles: (slot: number) => string[];
  styleMatchesFilter: (style: string, targets: string[]) => boolean;
  normalizeTrackTitleForAutofill: (track: TrackRow) => string;
  canonicalizeStyleForMatching: (style: string) => string;
  cacheTrack: (track: TrackRow) => void;
  getAvailableStyles: () => string[];
  ensureTandaDraft: (tanda: TandaDraft, origin: TandaDraft["origin"]) => void;
  isEnergyEnabled: () => boolean;
}

export const createTandaCandidateSelector = ({
  getTandaTracks,
  artistKey,
  yearValue,
  isAutofillTrackUsed,
  validateTandaForSlot,
  getDefaultTandaSize,
  getDefaultPlaylistTandaSize,
  getDefaultPlaylistStyles,
  styleMatchesFilter,
  normalizeTrackTitleForAutofill,
  canonicalizeStyleForMatching,
  cacheTrack,
  getAvailableStyles,
  ensureTandaDraft,
  isEnergyEnabled,
}: TandaCandidateDependencies) => {
  const scoreAutofillTanda = (
    tanda: TandaDraft,
    artistCounts: Map<string, number>,
    recentYears: number[],
    recentBpms: number[],
  ) => {
    const tracks = getTandaTracks(tanda);
    if (tracks.length === 0) {
      return Number.POSITIVE_INFINITY;
    }
    const artists = Array.from(
      new Set(tracks.map(artistKey).filter((value) => value.length > 0)),
    );
    const artistPenalty = artists.reduce(
      (sum, value) => sum + (artistCounts.get(value) ?? 0),
      0,
    );
    const years = tracks.map(yearValue).filter((value): value is number => value !== null);
    const bpms = tracks
      .map((track) =>
        track.bpm !== null && track.bpm !== undefined ? Math.round(track.bpm) : null,
      )
      .filter((value): value is number => value !== null);
    const yearCenter =
      years.length > 0
        ? years.reduce((sum, value) => sum + value, 0) / years.length
        : null;
    const bpmCenter =
      bpms.length > 0 ? bpms.reduce((sum, value) => sum + value, 0) / bpms.length : null;
    const yearPenalty =
      yearCenter === null || recentYears.length === 0
        ? 0
        : Math.min(...recentYears.map((value) => Math.abs(value - yearCenter))) / 8;
    const bpmPenalty =
      bpmCenter === null || recentBpms.length === 0
        ? 0
        : Math.min(...recentBpms.map((value) => Math.abs(value - bpmCenter))) / 12;
    const energyPenalty = isEnergyEnabled() ? scoreTandaEnergySpread(tracks) : 0;
    return artistPenalty * 3 + yearPenalty + bpmPenalty + energyPenalty + Math.random();
  };

  const pickAutofillTandaForSlot = (
    slotIndex: number,
    candidates: TandaDraft[],
    usedTrackTitles: Set<string>,
    usedTandaIds: Set<string>,
    artistCounts: Map<string, number>,
    recentYears: number[],
    recentBpms: number[],
    currentTotalMs: number,
    repeatGapMs: number,
    artistLastPlayedAtMs: Map<string, number>,
  ) => {
    const asScored = candidates
      .filter((candidate) => !usedTandaIds.has(candidate.id))
      .map((candidate) => {
        const tracks = getTandaTracks(candidate);
        if (tracks.length === 0) {
          return null;
        }
        if (
          tracks.some((track) => isAutofillTrackUsed(track, usedTrackTitles))
        ) {
          return null;
        }
        const validation = validateTandaForSlot(candidate, slotIndex);
        if (!validation.ok) {
          return null;
        }
        return {
          tanda: candidate,
          score: scoreAutofillTanda(candidate, artistCounts, recentYears, recentBpms),
        };
      })
      .filter(Boolean) as { tanda: TandaDraft; score: number }[];
    if (asScored.length === 0) {
      return null;
    }
    const respectsGap = (tanda: TandaDraft) =>
      areArtistsGapSatisfied({
        items: getTandaTracks(tanda),
        getArtistKey: artistKey,
        currentTotalMs,
        repeatGapMs,
        artistLastPlayedAtMs,
      });
    const usable = filterByArtistRepeatGap({
      items: asScored,
      repeatGapMs,
      isGapSatisfied: (entry) => respectsGap(entry.tanda),
    });
    if (usable.length === 0) {
      return null;
    }
    const diverse = filterForArtistDiversity({
      items: usable,
      getArtistKeys: (entry) => getTandaTracks(entry.tanda).map(artistKey),
      getArtistUsage: (artist) => artistCounts.get(artist) ?? 0,
    });
    diverse.sort((left, right) => left.score - right.score);
    const top = diverse.slice(0, Math.min(8, diverse.length));
    return top[Math.floor(Math.random() * top.length)]?.tanda ?? null;
  };

  const pickGeneratedTandaForSlot = (
    slotIndex: number | null,
    allTracks: TrackRow[],
    savedTandas: TandaDraft[],
    usedTrackTitles: Set<string>,
    artistCounts: Map<string, number>,
    currentTotalMs: number,
    repeatGapMs: number,
    artistLastPlayedAtMs: Map<string, number>,
    options?: {
      targetCount?: number;
      targetStyles?: string[];
      excludedArtists?: Set<string>;
      origin?: TandaDraft["origin"];
      reconcileSavedMatch?: boolean;
      registerDraft?: boolean;
      anchorTrackIds?: string[];
      triedGeneratedCombinations?: Set<string>;
      preferAnchorOrchestra?: boolean;
    },
  ) => {
    const targetCount = Math.max(
      1,
      options?.targetCount
        ?? (slotIndex === null ? getDefaultTandaSize() : getDefaultPlaylistTandaSize(slotIndex)),
    );
    const targetStyles = options?.targetStyles
      ?? (slotIndex === null ? [] : getDefaultPlaylistStyles(slotIndex));
    const styleRequired = targetStyles.length > 0;
    const anchorIds = new Set(options?.anchorTrackIds ?? []);
    const anchorTracks = (options?.anchorTrackIds ?? [])
      .map((trackId) => allTracks.find((track) => track.id === trackId) ?? null)
      .filter((track): track is TrackRow => Boolean(track));
    if (anchorIds.size > 0 && anchorTracks.length !== anchorIds.size) {
      return null;
    }
    const anchorArtists = new Set(anchorTracks.map(artistKey).filter(Boolean));
    const pool = allTracks.filter((track) => {
      if (!anchorIds.has(track.id) && isAutofillTrackUsed(track, usedTrackTitles)) {
        return false;
      }
      const artist = artistKey(track);
      if (!anchorIds.has(track.id) && options?.excludedArtists?.has(artist)
        && !(options.preferAnchorOrchestra && anchorArtists.has(artist))) {
        return false;
      }
      if (!styleRequired) {
        return true;
      }
      // Sequence slots select a base family; subtype-tagged tracks are eligible
      // too. Explicit subtype targets remain exact, as in the shared UI filter.
      return styleMatchesFilter(track.genre ?? "", targetStyles);
    });
    if (pool.length < targetCount) {
      return null;
    }
    for (const phase of TANDA_GENERATION_PHASES) {
      const phaseRules = getTandaGenerationPhaseRules(phase);
      const seedGroups = anchorTracks.length > 0
        ? [anchorTracks]
        : groupGenerationSeedsByArtist({
          items: pool,
          getArtistKey: artistKey,
          getTitleKey: normalizeTrackTitleForAutofill,
          getArtistUsage: (artist) => artistCounts.get(artist) ?? 0,
          targetCount,
          requireViableSingleArtist: phaseRules.requireSameArtist,
        });
      for (const seedGroup of seedGroups) {
        for (const seed of seedGroup) {
          const seedArtist = artistKey(seed);
          const anchorStyles = Array.from(new Set(
            anchorTracks
              .map((track) => canonicalizeStyleForMatching(track.genre ?? ""))
              .filter(Boolean),
          ));
          const fineStyle = anchorStyles.length === 1
            ? anchorStyles[0] ?? ""
            : canonicalizeStyleForMatching(seed.genre ?? "");
          const styleCandidates = options?.preferAnchorOrchestra && seedArtist && phaseRules.requireSameArtist
            ? pool.filter((track) => anchorIds.has(track.id) || artistKey(track) === seedArtist)
            : pool;
          const requireFineStyle = hasFineGrainedStyleCapacity({
            items: styleCandidates,
            targetStyle: fineStyle,
            targetCount,
            getStyle: (track) => canonicalizeStyleForMatching(track.genre ?? ""),
            getTitleKey: normalizeTrackTitleForAutofill,
          });
          const seedYear = yearValue(seed);
        const seedBpm = seed.bpm ?? null;
        const seedSinger = singerKey(seed);
        const seedInstrumental = seed.instrumental;
        const sameArtistPreferred = phaseRules.requireSameArtist;
        const matchYearBpm = phaseRules.matchYearAndBpm;
        const matchSinger = phaseRules.matchVocalCharacter;
        const candidates = pool
          .filter((track) => !anchorIds.has(track.id) && track.id !== seed.id)
          .filter((track) => normalizeTrackTitleForAutofill(track) !== normalizeTrackTitleForAutofill(seed))
          .filter((track) => !requireFineStyle
            || canonicalizeStyleForMatching(track.genre ?? "") === fineStyle)
          .filter((track) => {
            if (sameArtistPreferred && seedArtist && artistKey(track) !== seedArtist) {
              return false;
            }
            return true;
          })
          .filter((track) => {
            if (!matchYearBpm) {
              return true;
            }
            const candidateYear = yearValue(track);
            if (seedYear !== null && candidateYear !== null && Math.abs(candidateYear - seedYear) > 6) {
              return false;
            }
            if (
              seedBpm !== null &&
              track.bpm !== null &&
              track.bpm !== undefined &&
              Math.abs(track.bpm - seedBpm) > 8
            ) {
              return false;
            }
            return true;
          })
          .filter((track) => {
            if (!matchSinger) {
              return true;
            }
            if (
              seedInstrumental !== null &&
              track.instrumental !== null &&
              track.instrumental !== seedInstrumental
            ) {
              return false;
            }
            if (seedSinger && singerKey(track) && singerKey(track) !== seedSinger) {
              return false;
            }
            return true;
          })
          .sort((left, right) => {
            const seedTraits = {
              artist: seedArtist,
              singer: seedSinger,
              instrumental: seedInstrumental,
              year: seedYear,
              bpm: seedBpm,
            };
            const score = (track: TrackRow) => scoreTandaTrackCohesion(
              seedTraits,
              {
                artist: artistKey(track),
                singer: singerKey(track),
                instrumental: track.instrumental,
                year: yearValue(track),
                bpm: track.bpm,
              },
              artistCounts.get(artistKey(track)) ?? 0,
            );
            const withEnergy = (track: TrackRow) => score(track)
              + (isEnergyEnabled() ? scoreTrackEnergyDistance(seed, track) : 0);
            const difference = withEnergy(left) - withEnergy(right);
            return difference !== 0 ? difference : left.id.localeCompare(right.id);
          });
          const randomOffset = !isEnergyEnabled()
            && !options?.preferAnchorOrchestra && anchorTracks.length > 0 && candidates.length > 0
            ? Math.floor(Math.random() * candidates.length)
            : 0;
          const randomizedCandidates = randomOffset > 0
            ? [...candidates.slice(randomOffset), ...candidates.slice(0, randomOffset)]
            : candidates;
          const attemptCount = anchorTracks.length > 0 ? Math.max(1, candidates.length) : 1;
          for (let attempt = 0; attempt < attemptCount; attempt += 1) {
            const orderedCandidates = attempt === 0
              ? randomizedCandidates
              : [
                ...randomizedCandidates.slice(attempt),
                ...randomizedCandidates.slice(0, attempt),
              ];
            const chosen: TrackRow[] = anchorTracks.length > 0 ? [...anchorTracks] : [seed];
            for (const candidate of orderedCandidates) {
          if (chosen.length >= targetCount) {
            break;
          }
          const duplicateTitle = chosen.some(
            (track) =>
              normalizeTrackTitleForAutofill(track) ===
              normalizeTrackTitleForAutofill(candidate),
          );
          if (duplicateTitle) {
            continue;
          }
          chosen.push(candidate);
        }
        if (chosen.length < targetCount) {
          continue;
        }
        chosen.splice(
          0,
          chosen.length,
          ...orderTandaTracksByBpm(chosen, (track) => track.bpm),
        );
        const generatedTrackIds = chosen
          .filter((track) => !anchorIds.has(track.id))
          .map((track) => track.id);
        const combinationKey = tandaCompletionCombinationKey(generatedTrackIds);
        if (options?.triedGeneratedCombinations?.has(combinationKey)) {
          continue;
        }
        if (
          repeatGapMs > 0 &&
          !areArtistsGapSatisfied({
            items: chosen,
            getArtistKey: artistKey,
            currentTotalMs,
            repeatGapMs,
            artistLastPlayedAtMs,
          })
        ) {
          continue;
        }
        chosen.forEach(cacheTrack);
        const generated: TandaDraft = {
          id: crypto.randomUUID(),
          name: "",
          styles: Array.from(
            new Set(
              collectStylesFromTracks(chosen, getAvailableStyles()).concat(
                targetStyles,
              ),
            ),
          ),
          rating: 0,
          trackSlots: chosen.map((track) => track.id),
          origin: options?.origin ?? "playlist",
          playlistUnsaved: (options?.origin ?? "playlist") === "playlist",
          autoGenerated: true,
          manualTrackIds: anchorTracks.length > 0 ? anchorTracks.map((track) => track.id) : undefined,
          generatedTrackIds: anchorTracks.length > 0 ? generatedTrackIds : undefined,
        };
        while (generated.trackSlots.length < targetCount) {
          generated.trackSlots.push(null);
        }
        if (slotIndex !== null && !validateTandaForSlot(generated, slotIndex).ok) {
          continue;
        }
        if (options?.reconcileSavedMatch !== false && slotIndex !== null) {
          const savedMatch = findExactOrderedTandaMatch(
            generated.trackSlots,
            savedTandas,
            (tanda) => tanda.trackSlots,
          );
          if (savedMatch && validateTandaForSlot(savedMatch, slotIndex).ok) {
            return savedMatch;
          }
        }
        if (options?.registerDraft !== false) {
          ensureTandaDraft(generated, options?.origin ?? "playlist");
        }
            return generated;
          }
        }
      }
    }
    return null;
  };

  return { pickAutofillTandaForSlot, pickGeneratedTandaForSlot };
};
