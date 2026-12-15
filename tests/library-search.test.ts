import { describe, expect, it } from "vitest";
import {
  filterAndScoreTracks,
  normalizeSearchQuery,
  parseScopedSearchQuery,
  scoreTrackAgainstQuery,
} from "../app/src/main/library/fuzzy-search";
import type { TrackRow } from "../app/src/shared/types";
import { buildEnergySearchWhere } from "../app/src/main/library/search";

const buildTrack = (overrides: Partial<TrackRow>): TrackRow => ({
  id: "1",
  full_path: "/tmp/file.mp3",
  relative_path: "file.mp3",
  title: "",
  artist: "",
  artist_summary: "",
  singer: null,
  album: "",
  album_artist: "",
  year: "",
  genre: "",
  bpm: null,
  notes: "",
  instrumental: false,
  duration_ms: 0,
  start_offset_ms: 0,
  end_trim_ms: 0,
  analysis_json: "",
  loudness_db: null,
  gain_db: null,
  tag_error: "",
  analysis_error: "",
  ...overrides,
});

describe("fuzzy search helpers", () => {
  it("builds bounded kinetic and expressive score predicates", () => {
    expect(buildEnergySearchWhere({ energyDimension: "kinetic", energyMin: 45, energyMax: 55 }))
      .toEqual({
        sql: " and (select kinetic_score from energy_scores where track_id=t.id) >= ? and (select kinetic_score from energy_scores where track_id=t.id) <= ?",
        values: [45, 55],
      });
    expect(buildEnergySearchWhere({ energyDimension: "expressive", energyMin: 120 }))
      .toEqual({
        sql: " and (select expressive_score from energy_scores where track_id=t.id) >= ?",
        values: [100],
      });
  });

  it("normalizes text to ASCII lowercase tokens", () => {
    expect(normalizeSearchQuery("Ángel D'Árienzo"))
      .toBe("angel d arienzo");
  });

  it("scores year queries against year ranges", () => {
    const track = buildTrack({ year: "1931-1932" });
    const score = scoreTrackAgainstQuery("1932", track, 5);
    expect(score).toBeGreaterThan(0.5);
  });

  it("matches common misspellings via trigrams", () => {
    const track = buildTrack({ title: "La Cumparsita" });
    const result = filterAndScoreTracks([track], {
      query: "cumprasita",
      minScore: 0.2,
      bpmRange: 5,
    });
    expect(result.length).toBe(1);
    expect(result[0].score).toBeGreaterThan(0.2);
  });

  it("keeps title variants in a full three-word lookup", () => {
    const tracks = [
      buildTrack({ id: "exact", title: "El distinguido ciudadano" }),
      buildTrack({ id: "extra-letter", title: "El distinguido ciuidadano (1932)" }),
      buildTrack({ id: "transposed", title: "El distinguido cuidadano (1946) EU" }),
    ];
    const result = filterAndScoreTracks(tracks, {
      query: "El distinguido ciudadano",
      minScore: 0.19,
      bpmRange: 5,
    });
    expect(result.map((entry) => entry.track.id)).toEqual([
      "exact",
      "extra-letter",
      "transposed",
    ]);
  });

  it("matches a one-letter substitution in a six-letter artist token", () => {
    const troilo = buildTrack({ artist: "Aníbal Troilo", title: "Toda mi vida" });
    const result = filterAndScoreTracks([troilo], {
      query: "anibel",
      minScore: 0.19,
      bpmRange: 5,
    });
    expect(result.map((entry) => entry.track.artist)).toEqual(["Aníbal Troilo"]);
  });

  it("ranks a close artist typo above incidental short and scattered metadata fragments", () => {
    const troilo = buildTrack({
      id: "troilo",
      artist: "Aníbal Troilo",
      title: "Toda mi vida",
    });
    const shortAlbumFragment = buildTrack({
      id: "ani-album",
      artist: "Alberto Castillo y su Orquesta",
      title: "La Vieja Serenata",
      album: "Ani Tango 1",
    });
    const titleFragment = buildTrack({
      id: "marisabel",
      artist: "Ricardo Tanturi",
      title: "Marisabel",
    });
    const result = filterAndScoreTracks(
      [shortAlbumFragment, titleFragment, troilo],
      {
        query: "anibel",
        minScore: 0.19,
        bpmRange: 5,
        sortBy: "score",
        sortDir: "desc",
      },
    );
    expect(result[0]?.track.id).toBe("troilo");
    expect(result.map((entry) => entry.track.id)).not.toContain("ani-album");
    expect(result.map((entry) => entry.track.id)).not.toContain("marisabel");
  });

  it("does not turn a single-token typo into hundreds of weak metadata matches", () => {
    const troilo = buildTrack({
      id: "troilo",
      artist: "Aníbal Troilo",
      title: "Toda mi vida",
    });
    const noise = Array.from({ length: 250 }, (_, index) => buildTrack({
      id: `noise-${index}`,
      artist: `Unrelated Orchestra ${index}`,
      title: `Unrelated title ${index}`,
      album: `Ani compilation ${index}`,
      notes: index % 2 === 0 ? "interesting tanda" : "bright tango",
    }));
    const result = filterAndScoreTracks([...noise, troilo], {
      query: "anibel",
      minScore: 0.19,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual(["troilo"]);
  });

  it("treats cumpasita as a close Cumparsita deletion without admitting Así fragments", () => {
    const cumparsita = buildTrack({
      id: "cumparsita",
      title: "La Cumparsita",
      artist: "Rodolfo Biagi",
    });
    const weakAsiRows = Array.from({ length: 50 }, (_, index) => buildTrack({
      id: `asi-${index}`,
      title: index % 2 === 0 ? "Si Soy Así" : "Déjame así",
      artist: `Unrelated Orchestra ${index}`,
    }));
    const result = filterAndScoreTracks([...weakAsiRows, cumparsita], {
      query: "cumpasita",
      minScore: 0.19,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual(["cumparsita"]);
  });

  it("treats a known orchestra name as an exact artist lookup", () => {
    const calo = buildTrack({ id: "calo", artist: "Miguel Caló", title: "Al compás del corazón" });
    const remote = buildTrack({ id: "remote", artist: "Miguel Criso", title: "Calo en la noche" });
    const results = filterAndScoreTracks([remote, calo], {
      query: "Miguel Calo",
      minScore: 0.19,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(results.map((entry) => entry.track.id)).toEqual(["calo"]);
  });

  it("matches notes text in search", () => {
    const track = buildTrack({ notes: "Great for early milonga set" });
    const result = filterAndScoreTracks([track], {
      query: "milonga",
      minScore: 0.2,
      bpmRange: 5,
    });
    expect(result.length).toBe(1);
  });

  it("matches singer text in search", () => {
    const track = buildTrack({ singer: "Ada Falcon" });
    const result = filterAndScoreTracks([track], {
      query: "falcon",
      minScore: 0.2,
      bpmRange: 5,
    });
    expect(result.length).toBe(1);
  });

  it("keeps an exact two-token title match at the default threshold", () => {
    const track = buildTrack({ title: "Tango with Tea" });
    const result = filterAndScoreTracks([track], {
      query: "with tea",
      minScore: 0.19,
      bpmRange: 5,
    });
    expect(result).toHaveLength(1);
  });

  it("does not dilute exact multi-word title matches with populated metadata", () => {
    const tracks = ["La Cumparsita", "El distinguido ciudadano"].map((title, index) =>
      buildTrack({
        id: `title-${index}`,
        title,
        artist: "Orquesta típica con cantor invitado",
        artist_summary: "Orquesta típica",
        singer: "Cantor Invitado",
        album: "Complete collection",
        album_artist: "Various artists",
        genre: "Tango",
        notes: "Restored historical recording",
      }));
    for (const track of tracks) {
      const result = filterAndScoreTracks(tracks, {
        query: track.title,
        minScore: 0.5,
        bpmRange: 5,
      });
      expect(result.map((entry) => entry.track.id)).toContain(track.id);
    }
  });

  it("keeps a full singer name found inside the artist field", () => {
    const track = buildTrack({
      artist: "Francisco Canaro con Roberto Maida",
      singer: "",
      title: "Poema",
      album: "Complete collection",
      notes: "Restored historical recording",
    });
    const result = filterAndScoreTracks([track], {
      query: "Roberto Maida",
      minScore: 0.5,
      bpmRange: 5,
    });
    expect(result).toHaveLength(1);
  });

  it("ranks an exact single-word title above longer title and fuzzy metadata matches", () => {
    const exactTitle = buildTrack({
      id: "exact-title",
      title: "Domino",
      artist: "Elvino Vardaro",
    });
    const longerTitle = buildTrack({
      id: "longer-title",
      title: "Domino a la noche",
      artist: "Miguel Calo",
    });
    const fuzzyMetadata = buildTrack({
      id: "fuzzy-metadata",
      title: "Remolino",
      artist: "Carlos Vidal, Oscar Larroca, Domingo Federico",
      album: "Domingo Federico collection",
    });
    const result = filterAndScoreTracks([fuzzyMetadata, longerTitle, exactTitle], {
      query: "Domino",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual([
      "exact-title",
      "longer-title",
      "fuzzy-metadata",
    ]);
  });

  it("ranks complete exact-token coverage in any order above partial coverage", () => {
    const compactReordered = buildTrack({ id: "compact", title: "Hotel Victoria" });
    const longerReordered = buildTrack({ id: "longer", title: "Hotel Gran Victoria" });
    const partial = buildTrack({ id: "partial", title: "Victoria" });
    const result = filterAndScoreTracks([partial, longerReordered, compactReordered], {
      query: "Victoria Hotel",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual(["compact", "longer", "partial"]);
  });

  it("uses field compactness to order equally complete token matches", () => {
    const short = buildTrack({ id: "short", title: "A B" });
    const long = buildTrack({ id: "long", title: "B A C" });
    const result = filterAndScoreTracks([long, short], {
      query: "A",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual(["short", "long"]);
  });

  it("orders partial token matches by closeness before fuzzy-only matches", () => {
    const closer = buildTrack({ id: "closer", title: "Domino" });
    const longer = buildTrack({ id: "longer", title: "Dominante" });
    const fuzzy = buildTrack({ id: "fuzzy", title: "Domain" });
    const result = filterAndScoreTracks([fuzzy, longer, closer], {
      query: "domin",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual(["closer", "longer", "fuzzy"]);
  });

  it("keeps exact multi-token singer matches above the default threshold", () => {
    const singerMatch = buildTrack({
      singer: "Alberto Podesta",
      artist: "Carlos Di Sarli",
      artist_summary: "Carlos Di Sarli",
      title: "Milonga sentimental",
    });
    const result = filterAndScoreTracks([singerMatch], {
      query: "Alberto Podestá",
      minScore: 0.25,
      bpmRange: 5,
    });
    expect(result).toHaveLength(1);
  });

  it("prefers closer token matches when trigrams tie", () => {
    const francisco = buildTrack({ artist: "Francisco Canaro", title: "Test A" });
    const francini = buildTrack({ artist: "Francini - Pontier", title: "Test B" });
    const result = filterAndScoreTracks([francisco, francini], {
      query: "francico",
      minScore: 0,
      bpmRange: 5,
    });
    expect(result[0].track.artist).toBe("Francisco Canaro");
  });

  it("sorts by score before title when sortBy is score", () => {
    const closer = buildTrack({ artist: "Julio De Caro", title: "Todo Corazon" });
    const farther = buildTrack({ artist: "Random Artist", title: "A Song" });
    const result = filterAndScoreTracks([farther, closer], {
      query: "Julio De Caro Todo Corazon",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.artist).toBe("Julio De Caro");
  });

  it("prioritizes exact artist+title+year+bpm match over partial artist matches", () => {
    const exact = buildTrack({
      id: "exact",
      artist: "Enrique Alessio",
      singer: "Alberto Castillo",
      title: "Recuerdo",
      year: "1937",
      bpm: 62,
    });
    const partial = buildTrack({
      id: "partial",
      artist: "Enrique Alessio",
      singer: "Alberto Castillo",
      title: "Remolino",
      year: "2013",
      bpm: 88,
    });
    const result = filterAndScoreTracks([partial, exact], {
      query: "Enrique Alessio Alberto Castillo Recuerdo 1937 62",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("exact");
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("prioritizes style/artist/singer/year/bpm over title-only matches", () => {
    const styleArtistMatch = buildTrack({
      id: "style-artist",
      genre: "Tango",
      artist: "Enrique Alessio",
      singer: "Alberto Castillo",
      year: "1937",
      bpm: 62,
      notes: "session favorite",
      title: "Remolino",
    });
    const titleOnly = buildTrack({
      id: "title-only",
      genre: "Tango",
      artist: "Another Artist",
      singer: "Another Singer",
      year: "2012",
      bpm: 91,
      notes: "different session",
      title: "Recuerdo",
    });
    const result = filterAndScoreTracks([titleOnly, styleArtistMatch], {
      query: "Tango Enrique Alessio Alberto Castillo 62 1937 session Recuerdo",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("style-artist");
  });

  it("uses lookup mode when query has only text and favors exact title matches", () => {
    const titleMatch = buildTrack({
      id: "title-match",
      title: "Misterio",
      artist: "Francisco Canaro",
    });
    const artistOnly = buildTrack({
      id: "artist-only",
      title: "Otra Cosa",
      artist: "Francisco Canaro",
    });
    const result = filterAndScoreTracks([artistOnly, titleMatch], {
      query: "mistero canaro",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("title-match");
  });

  it("prioritizes exact multi-token artist coverage over title and genre partials", () => {
    const artistExact = buildTrack({
      id: "artist-exact",
      artist: "Orquesta Color Tango",
      artist_summary: "Color Tango",
      title: "Emancipacion",
      genre: "Tango",
    });
    const titleExact = buildTrack({
      id: "title-exact",
      artist: "One Hundred Tandas",
      title: "Yunta de oro Color Tango",
      genre: "Tango",
    });
    const partial = buildTrack({
      id: "partial",
      artist: "Julio De Caro",
      title: "Color De Rosa",
      genre: "Tango",
    });
    const result = filterAndScoreTracks([partial, titleExact, artistExact], {
      query: "Color Tango",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("artist-exact");
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("keeps exact artist token coverage above partial title matches with extra words", () => {
    const exactArtist = buildTrack({
      id: "exact-artist",
      title: "La mariposa",
      artist: "Color Tango",
    });
    const partialTitle = buildTrack({
      id: "partial-title",
      title: "Pasion Y Tango",
      artist: "Sexteto Mayor",
      album: "Tango Soho",
    });
    const result = filterAndScoreTracks([partialTitle, exactArtist], {
      query: "color tango",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("exact-artist");
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("penalizes single-token partial matches strongly for two-token queries", () => {
    const exactArtist = buildTrack({
      id: "exact-artist",
      title: "La mariposa",
      artist: "Color Tango",
    });
    const partialTitle = buildTrack({
      id: "partial-title",
      title: "Pasion Y Tango",
      artist: "Sexteto Mayor",
      album: "Tango Soho",
    });
    const result = filterAndScoreTracks([partialTitle, exactArtist], {
      query: "color tango",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("exact-artist");
    expect(result[1].track.id).toBe("partial-title");
    expect(result[0].score).toBeGreaterThan(0.35);
    expect(result[1].score).toBeLessThan(0.15);
  });

  it("rewards full multi-token title coverage over partial title matches", () => {
    const exactTitle = buildTrack({
      id: "exact-title",
      title: "Nada Mas Corazon",
      artist: "Some Artist",
    });
    const partialTitle = buildTrack({
      id: "partial-title",
      title: "Nada de Ayer",
      artist: "Different Artist",
    });
    const result = filterAndScoreTracks([partialTitle, exactTitle], {
      query: "Nada Mas Corazon",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("exact-title");
  });

  it("does not let short article tokens overwhelm an exact title match", () => {
    const exactTitle = buildTrack({
      id: "exact-title",
      title: "A La Gran Muñeca",
      artist: "Carlos Di Sarli",
      genre: "Tango",
    });
    const unrelatedA = buildTrack({
      id: "unrelated-a",
      title: "Lullaby",
      artist: "Sigala & Paloma Faith",
      album: "Lullaby - Single",
    });
    const unrelatedLa = buildTrack({
      id: "unrelated-la",
      title: "Alexanderplatz Tango",
      artist: "Tanghetto",
      genre: "Tango",
    });
    const result = filterAndScoreTracks([unrelatedA, unrelatedLa, exactTitle], {
      query: "A La Gran Muñeca",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("exact-title");
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("treats typed style words as normal text terms, not hidden style intent", () => {
    const textualMatch = buildTrack({
      id: "textual-match",
      title: "Yunta de oro",
      artist: "Color Tango",
      genre: "Milonga",
    });
    const genreOnly = buildTrack({
      id: "genre-only",
      title: "Color De Rosa",
      artist: "Julio De Caro",
      genre: "Tango",
    });
    const result = filterAndScoreTracks([genreOnly, textualMatch], {
      query: "color tango",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("textual-match");
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("does not let a metadata-only single-word partial dominate a two-word query", () => {
    const exactArtist = buildTrack({
      id: "exact-artist",
      title: "La mariposa",
      artist: "Color Tango",
      genre: "Milonga",
    });
    const genreOnly = buildTrack({
      id: "genre-only",
      title: "El Choclo",
      artist: "Julio Iglesias",
      genre: "Tango",
    });
    const result = filterAndScoreTracks([genreOnly, exactArtist], {
      query: "color tango",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("exact-artist");
    expect(result[0].score).toBeGreaterThan(result[1].score);
    expect(result[1].score).toBeLessThan(0.1);
  });

  it("keeps one-word artist searches precise enough to exclude broad n-gram partials", () => {
    const deCaro = buildTrack({
      id: "de-caro",
      title: "Boedo",
      artist: "Julio De Caro",
      artist_summary: "Julio De Caro",
    });
    const carlos = buildTrack({
      id: "carlos",
      title: "Bahia Blanca",
      artist: "Carlos Di Sarli",
      artist_summary: "Carlos Di Sarli",
    });
    const corazon = buildTrack({
      id: "corazon",
      title: "Todo Corazon",
      artist: "Random Artist",
    });
    const result = filterAndScoreTracks([carlos, corazon, deCaro], {
      query: "Caro",
      minScore: 0.25,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });

    expect(result.map((entry) => entry.track.id)).toEqual(["de-caro"]);
  });

  it("matches separated and collapsed De Caro queries against artist tokens", () => {
    const deCaro = buildTrack({
      id: "de-caro",
      title: "Boedo",
      artist: "Julio De Caro",
      artist_summary: "Julio De Caro",
    });
    const carlos = buildTrack({
      id: "carlos",
      title: "Bahia Blanca",
      artist: "Carlos Di Sarli",
      artist_summary: "Carlos Di Sarli",
    });

    const separated = filterAndScoreTracks([carlos, deCaro], {
      query: "de caro",
      minScore: 0.25,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    const collapsed = filterAndScoreTracks([carlos, deCaro], {
      query: "decaro",
      minScore: 0.25,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });

    expect(separated.map((entry) => entry.track.id)).toEqual(["de-caro"]);
    expect(collapsed.map((entry) => entry.track.id)).toEqual(["de-caro"]);
  });

  it("keeps cross-field title and singer terms above the default threshold", () => {
    const parsedSinger = buildTrack({
      id: "parsed-singer",
      title: "Tormenta",
      artist: "Carlos Di Sarli",
      artist_summary: "Carlos Di Sarli",
      singer: "Mario Pomar",
    });
    const artistCreditSinger = buildTrack({
      id: "artist-credit-singer",
      title: "Tormenta",
      artist: "Carlos Di Sarli canta Mario Pomar",
      artist_summary: "Carlos Di Sarli",
      singer: null,
    });
    const unrelated = buildTrack({
      id: "unrelated",
      title: "Mario",
      artist: "Random Artist",
      artist_summary: "Random Artist",
    });

    const result = filterAndScoreTracks(
      [unrelated, artistCreditSinger, parsedSinger],
      {
        query: "mario tormenta",
        minScore: 0.25,
        bpmRange: 5,
        sortBy: "score",
        sortDir: "desc",
      },
    );

    expect(result.map((entry) => entry.track.id)).toEqual([
      "parsed-singer",
      "artist-credit-singer",
    ]);
  });

  it("treats DJ notes as first-class lookup text above album metadata", () => {
    const notesMatch = buildTrack({
      id: "notes-match",
      title: "Track A",
      artist: "Orchestra A",
      notes: "Floor clearer",
    });
    const albumMatch = buildTrack({
      id: "album-match",
      title: "Track B",
      artist: "Orchestra B",
      album: "Floor Clearer Collection",
      album_artist: "Various Artists",
    });

    const result = filterAndScoreTracks([albumMatch, notesMatch], {
      query: "floor clearer",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });

    expect(result.map((entry) => entry.track.id)).toEqual([
      "notes-match",
      "album-match",
    ]);
    expect(result[0].score).toBeGreaterThan(result[1].score);
  });

  it("matches the complete album tag regardless of title or search threshold", () => {
    const tracks = [
      buildTrack({ id: "one", title: "Red, Yellow, Blue", album: 'The "Tango" Lesson' }),
      buildTrack({ id: "two", title: "Milonga Triste", album: 'the "tango" lesson' }),
      buildTrack({ id: "title-only", title: 'The "Tango" Lesson', album: "Another album" }),
      buildTrack({ id: "partial", album: 'The "Tango" Lesson Live' }),
    ];
    const config = { query: 'album:' + JSON.stringify('The "Tango" Lesson'), bpmRange: 5 };
    for (const minScore of [0, 0.19, 1]) {
      expect(filterAndScoreTracks(tracks, { ...config, minScore })
        .map(({ track }) => track.id).sort()).toEqual(["one", "two"]);
    }
  });

  it.each([60, 120])("ranks bare and scoped BPM searches for %i by tempo distance", (bpm) => {
    const exact = buildTrack({ id: "exact", title: "Z", bpm });
    const near = buildTrack({ id: "near", title: "B", bpm: bpm - 1 });
    const far = buildTrack({ id: "far", title: "A", bpm: bpm + 4 });
    const config = {
      minScore: 0.19,
      bpmRange: 5,
    };
    const tracks = [far, near, exact];
    const scoped = filterAndScoreTracks(tracks, { ...config, query: `bpm:${bpm}` });
    const bare = filterAndScoreTracks(tracks, { ...config, query: String(bpm) });
    expect(bare).toEqual(scoped);
    expect(bare.map(({ track }) => track.id)).toEqual(["exact", "near", "far"]);
  });

  it.each(["1945 arienzo", "arienzo year:1945"])("ranks the exact recording year for %s", (query) => {
    const artist = "Juan D'Arienzo";
    const tracks = [
      buildTrack({ id: "near", title: "Color Cielo", artist, year: "1944", album: "1944 DTOTY" }),
      buildTrack({ id: "exact", title: "Don Alfonso", artist, artist_summary: artist, year: "1945", album: "Corrientes Y Esmeralda" }),
      buildTrack({ id: "far", title: "Consejos", artist, year: "1942", album: "1942 DTOTY" }),
    ];
    expect(filterAndScoreTracks(tracks, { query, minScore: 0.19, bpmRange: 5 })
      .map(({ track }) => track.id)).toEqual(["exact", "near", "far"]);
  });

  it("uses similarity mode when numeric tokens are present and favors close year/tempo", () => {
    const close = buildTrack({
      id: "close",
      artist: "Juan D'Arienzo",
      year: "1942",
      bpm: 65,
      genre: "Tango",
    });
    const far = buildTrack({
      id: "far",
      artist: "Juan D'Arienzo",
      year: "1958",
      bpm: 88,
      genre: "Tango",
    });
    const result = filterAndScoreTracks([far, close], {
      query: "darienzo 1942 65",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("close");
  });

  it("keeps exact artist and instrumental text primary in Search Similar queries", () => {
    const victorMatch = buildTrack({
      id: "victor-match",
      title: "La Cumparsita",
      artist: "Orquesta Tipica Victor",
      artist_summary: "Victor Orquesta Tipica",
      instrumental: true,
      year: "2011",
      bpm: 59,
    });
    const unrelatedNumericMatch = buildTrack({
      id: "unrelated-numeric",
      title: "Dance Me to the End of Love",
      artist: "Madeleine Peyroux",
      instrumental: true,
      year: "2011",
      bpm: 59,
    });
    const victorDifferentYear = buildTrack({
      id: "victor-different-year",
      title: "Adios Muchachos",
      artist: "Orquesta Tipica Victor",
      artist_summary: "Victor Orquesta Tipica",
      instrumental: true,
      year: "1930",
      bpm: 67,
    });
    const result = filterAndScoreTracks(
      [unrelatedNumericMatch, victorDifferentYear, victorMatch],
      {
        query: "Víctor Orquesta Típica instrumental:true bpm:59 year:2011",
        minScore: 0.19,
        bpmRange: 5,
        sortBy: "score",
        sortDir: "desc",
      },
    );
    expect(result.map((entry) => entry.track.id)).toEqual([
      "victor-match",
      "victor-different-year",
      "unrelated-numeric",
    ]);
  });

  it("ranks the Search Similar seed above looser artist matches with more distant BPM", () => {
    const seed = buildTrack({
      id: "seed",
      title: "Estrellita del sur",
      artist: "Alberto Castillo",
      artist_summary: "Alberto Castillo",
      bpm: 61,
      genre: "Waltz - Traditional",
    });
    const expandedArtist = buildTrack({
      id: "expanded-artist",
      title: "Recuerdo",
      artist: "Enrique Alessio canta Alberto Castillo",
      artist_summary: "Enrique Alessio canta Alberto Castillo",
      bpm: 69,
      genre: "Waltz - Traditional",
    });
    const result = filterAndScoreTracks([expandedArtist, seed], {
      query: "Alberto Castillo bpm:61",
      minScore: 0.19,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result.map((entry) => entry.track.id)).toEqual(["seed", "expanded-artist"]);
  });

  it("keeps generated instrumental intent separate from ordinary text", () => {
    const metadataMatch = buildTrack({
      id: "metadata-match",
      title: "Adios Bardi",
      artist: "Anibal Troilo",
      instrumental: true,
      bpm: 59,
    });
    const titleOnly = buildTrack({
      id: "title-only",
      title: "Instrumental Study",
      artist: "Anibal Troilo",
      instrumental: false,
      bpm: 59,
    });
    const scoped = filterAndScoreTracks([titleOnly, metadataMatch], {
      query: "Anibal Troilo instrumental:true bpm:59",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    const ordinary = filterAndScoreTracks([metadataMatch, titleOnly], {
      query: "instrumental",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(scoped[0].track.id).toBe("metadata-match");
    expect(ordinary[0].track.id).toBe("title-only");
  });

  it("matches SQLite integer values for instrumental metadata filters", () => {
    const instrumental = buildTrack({ id: "instrumental", instrumental: 1 as unknown as boolean });
    const sung = buildTrack({ id: "sung", instrumental: 0 as unknown as boolean });

    expect(filterAndScoreTracks([sung, instrumental], {
      query: "instrumental:true",
      minScore: 0.19,
      bpmRange: 5,
    }).map((entry) => entry.track.id)).toEqual(["instrumental"]);
    expect(filterAndScoreTracks([instrumental, sung], {
      query: "instrumental:false",
      minScore: 0.19,
      bpmRange: 5,
    }).map((entry) => entry.track.id)).toEqual(["sung"]);
  });

  it("keeps generated singer intent scoped to singer metadata", () => {
    const singerMatch = buildTrack({
      id: "singer-match",
      title: "Adios Bardi",
      artist: "Anibal Troilo",
      singer: "Francisco Fiorentino",
      bpm: 66,
    });
    const titleOnly = buildTrack({
      id: "title-only",
      title: "Francisco Fiorentino",
      artist: "Anibal Troilo",
      singer: "Raul Beron",
      bpm: 66,
    });
    const result = filterAndScoreTracks([titleOnly, singerMatch], {
      query: 'Anibal Troilo singer:"Francisco Fiorentino" bpm:66',
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("singer-match");
  });

  it("keeps exact numeric titles above the default threshold", () => {
    const exact = buildTrack({
      id: "exact",
      title: "Tempo 72 Test",
      artist: "Ricardo Tanturi",
      bpm: 72,
      year: "1942",
    });
    const result = filterAndScoreTracks([exact], {
      query: "Tempo 72 Test",
      minScore: 0.25,
      bpmRange: 5,
    });
    expect(result).toHaveLength(1);
  });

  it("treats short orchestra-like text queries as similarity searches", () => {
    const close = buildTrack({
      id: "close",
      artist: "Francisco Canaro",
      title: "A",
      year: "1942",
      bpm: 65,
      genre: "Tango",
    });
    const far = buildTrack({
      id: "far",
      artist: "Francisco Canaro",
      title: "B",
      year: "1958",
      bpm: 88,
      genre: "Tango",
    });
    const result = filterAndScoreTracks([far, close], {
      query: "canaro 65",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("close");
  });

  it("boosts quoted title phrase matching in lookup queries", () => {
    const phrase = buildTrack({
      id: "phrase",
      title: "Recuerdo de Copas",
      artist: "Orquesta X",
      year: "1940",
      bpm: 64,
    });
    const artistOnly = buildTrack({
      id: "artist",
      title: "Otra",
      artist: "Orquesta X",
      year: "1940",
      bpm: 64,
    });
    const result = filterAndScoreTracks([artistOnly, phrase], {
      query: "\"recuerdo de copas\" orquesta x",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("phrase");
  });

  it("keeps plain two-token text queries in lookup mode and promotes notes matches", () => {
    const notesMatch = buildTrack({
      id: "notes-match",
      title: "Para Ti Madre",
      artist: "Osmar Maderna",
      notes: "Guitar modern",
    });
    const artistOnly = buildTrack({
      id: "artist-only",
      title: "Otra",
      artist: "Osmar Maderna",
      notes: "",
    });
    const result = filterAndScoreTracks([artistOnly, notesMatch], {
      query: "Guitar modern",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("notes-match");
  });

  it("boosts quoted notes phrases in lookup queries", () => {
    const notesPhrase = buildTrack({
      id: "notes-phrase",
      title: "Track A",
      artist: "Artist One",
      notes: "Guitar modern color in the intro",
    });
    const noPhrase = buildTrack({
      id: "no-phrase",
      title: "Track B",
      artist: "Artist One",
      notes: "Traditional arrangement",
    });
    const result = filterAndScoreTracks([noPhrase, notesPhrase], {
      query: "\"guitar modern\" artist",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("notes-phrase");
  });

  it("matches canonical orchestra query against alias-only artist metadata", () => {
    const canonicalQueryAliasTrack = buildTrack({
      id: "alias-track",
      artist: "Pacho",
      title: "Track A",
    });
    const unrelated = buildTrack({
      id: "other-track",
      artist: "Random Artist",
      title: "Track B",
    });
    const result = filterAndScoreTracks([unrelated, canonicalQueryAliasTrack], {
      query: "Juan Maglio",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("alias-track");
  });

  it("matches alias query against canonical orchestra artist metadata", () => {
    const canonicalTrack = buildTrack({
      id: "canonical-track",
      artist: "Juan Maglio",
      title: "Track A",
    });
    const unrelated = buildTrack({
      id: "other-track",
      artist: "Random Artist",
      title: "Track B",
    });
    const result = filterAndScoreTracks([unrelated, canonicalTrack], {
      query: "Pacho",
      minScore: 0,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result[0].track.id).toBe("canonical-track");
  });

  it("parses artist-scoped queries and normalizes the scoped part", () => {
    const parsed = parseScopedSearchQuery("artist: D'Aríenzo");
    expect(parsed.scope).toBe("artist");
    expect(normalizeSearchQuery("artist: D'Aríenzo")).toBe("d arienzo");
  });

  it("removes editor-added quotes from artist-scoped queries", () => {
    expect(parseScopedSearchQuery('artist: "Alberto Gomez"')).toEqual({
      scope: "artist",
      query: "Alberto Gomez",
    });
  });

  it("limits artist-scoped search to artist field (not title)", () => {
    const artistMatch = buildTrack({
      id: "artist-match",
      artist: "Juan D'Arienzo",
      title: "Random Title",
    });
    const titleOnly = buildTrack({
      id: "title-only",
      artist: "Different Orchestra",
      title: "Juan D'Arienzo Special",
    });
    const result = filterAndScoreTracks([titleOnly, artistMatch], {
      query: "artist: darienzo",
      minScore: 0.2,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result).toHaveLength(1);
    expect(result[0].track.id).toBe("artist-match");
  });

  it("matches alias-equivalent artists in artist-scoped search", () => {
    const aliasTrack = buildTrack({
      id: "alias-track",
      artist: "Pacho",
      title: "Track A",
    });
    const unrelated = buildTrack({
      id: "other-track",
      artist: "Random Artist",
      title: "Track B",
    });
    const result = filterAndScoreTracks([unrelated, aliasTrack], {
      query: "artist: Juan Maglio",
      minScore: 0.2,
      bpmRange: 5,
      sortBy: "score",
      sortDir: "desc",
    });
    expect(result).toHaveLength(1);
    expect(result[0].track.id).toBe("alias-track");
  });
});
