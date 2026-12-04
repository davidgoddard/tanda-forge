export const computeTrackStartOffsetsMs = (durationsMs: number[], gapMs: number) => {
  let start = 0;
  return durationsMs.map((duration, index) => {
    const offset = start;
    start += duration + (index < durationsMs.length - 1 ? Math.max(-duration, gapMs) : 0);
    return offset;
  });
};

// The media element's cortina cutoff is a source position, and its fade
// normally completes inside that cutoff. The closing cortina plays to its end.
export const computeCortinaDurationMs = (
  durationMs: number,
  startOffsetMs: number,
  endTrimMs: number,
  cutoffMs: number | null,
) => {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return cutoffMs ?? 0;
  const endMs = Math.max(startOffsetMs, durationMs - endTrimMs);
  return Math.max(0, (cutoffMs !== null && cutoffMs > startOffsetMs
    ? Math.min(endMs, cutoffMs)
    : endMs) - startOffsetMs);
};

type ScheduledItem = {
  index: number;
  durationMs: number;
  lastTrackDurationMs: number;
  cortinaDurationsMs: number[];
};

export const buildPlaylistTiming = (
  items: ScheduledItem[],
  {
    gapBetweenTracksMs,
    gapBeforeTandaMs,
    gapBeforeCortinaMs,
    closingIndex,
    closingDurationsMs,
    leadingCortinaDurationsMs,
  }: {
    gapBetweenTracksMs: number;
    gapBeforeTandaMs: number;
    gapBeforeCortinaMs: number;
    closingIndex: number;
    closingDurationsMs: number[];
    leadingCortinaDurationsMs: number[];
  },
) => {
  const cortinaOffsets = new Map<number, number[]>();
  let end = 0;
  const addCortinas = (index: number, durationsMs: number[]) => {
    cortinaOffsets.set(index, durationsMs.map((duration) => {
      const start = end;
      end += duration;
      return start;
    }));
  };
  if (items.length > 0 && items[0]?.index !== 0 && leadingCortinaDurationsMs.length) {
    addCortinas(0, leadingCortinaDurationsMs);
    end += Math.max(0, gapBeforeTandaMs);
  }
  const offsets = items.map((item, position) => {
    const previous = items[position - 1];
    // Playback only attempts an overlap into the immediately following slot.
    const previousTail = previous?.index === item.index - 1 ? previous.lastTrackDurationMs : 0;
    if (item.cortinaDurationsMs.length) {
      if (item.index !== 0) end += Math.max(-previousTail, gapBeforeCortinaMs);
      addCortinas(item.index, item.cortinaDurationsMs);
      const lastCortina = item.cortinaDurationsMs[item.cortinaDurationsMs.length - 1] ?? 0;
      end += Math.max(-lastCortina, gapBeforeTandaMs);
    } else if (item.index !== 0) {
      end += Math.max(-previousTail, gapBetweenTracksMs);
    }
    const start = end;
    end += item.durationMs;
    return start;
  });
  const last = items[items.length - 1];
  if (last && closingDurationsMs.length) {
    const previousTail = last.index === closingIndex - 1 ? last.lastTrackDurationMs : 0;
    end += Math.max(-previousTail, gapBeforeCortinaMs);
    addCortinas(closingIndex, closingDurationsMs);
  }
  return { offsets, cortinaOffsets, totalMs: end };
};
