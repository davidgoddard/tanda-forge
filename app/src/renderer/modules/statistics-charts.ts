import { computeScaledPercent } from "../../shared/chart-scale.js";
import { normalizeStyleName } from "../../shared/tanda-utils.js";
import { splitStyleLabel } from "../../shared/style-families.js";
import { aggregateOrchestraDurations, type TandaVocalMix } from "../../shared/playlist-diversity.js";
import { toDisplayStyleLabel } from "../../shared/now-playing.js";
import { energyColour } from "./playlist-energy-bar.js";

export type VocalTimelineEntry = {
  playlistIndex: number;
  title: string;
  mix: TandaVocalMix;
  startSeconds: number;
  endSeconds: number;
};

export type StyleTimelineEntry = {
  playlistIndex: number;
  startSeconds: number;
  endSeconds: number;
  styles: string[];
  title: string;
};

export type EnergyTimelineEntry = {
  playlistIndex: number;
  trackId: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  kineticScore: number | null;
  expressiveScore: number | null;
};

type TimelineSelection = { playlistIndex: number; trackId?: string };

export const createStatisticsCharts = (
  t: (key: string, params?: Record<string, string | number>) => string,
  formatTime: (seconds: number) => string,
) => {
  type TempoTimelinePoint = {
    elapsedSeconds: number;
    bpm: number;
    style: string;
    title: string;
    orchestra: string;
    playlistIndex: number;
    trackId: string;
  };
  const renderMiniChart = (
    root: HTMLDivElement | null,
    rows: { label: string; value: number }[],
    options?: {
      maxBars?: number;
      includeZero?: boolean;
      className?: string;
    },
  ) => {
    if (!root) {
      return;
    }
    root.innerHTML = "";
    root.style.removeProperty("--mini-chart-columns");
    root.classList.remove("orchestra", "compact");
    if (options?.className) {
      root.classList.add(options.className);
    }
    const includeZero = options?.includeZero ?? false;
    const maxBars = options?.maxBars ?? Number.POSITIVE_INFINITY;
    const data = rows
      .filter((row) =>
        includeZero
          ? Number.isFinite(row.value) && row.value >= 0
          : Number.isFinite(row.value) && row.value > 0,
      )
      .slice(0, maxBars);
    if (data.length === 0) {
      const empty = document.createElement("div");
      empty.className = "mini-chart-empty";
      empty.textContent = t("playlistStatsNoData");
      root.appendChild(empty);
      return;
    }
    const maxValue = Math.max(...data.map((row) => row.value));
    if (options?.className === "compact") {
      root.style.setProperty("--mini-chart-columns", `${Math.max(1, data.length)}`);
    }
    const ORCHESTRA_LABEL_MAX = "Enrique Rodrigues".length;
    data.forEach((row) => {
      const item = document.createElement("div");
      item.className = "mini-chart-item";
      const bar = document.createElement("div");
      bar.className = "mini-chart-bar";
      if (row.value <= 0) {
        bar.classList.add("is-zero");
        bar.style.height = "0";
      } else {
        bar.style.height = `${computeScaledPercent(row.value, maxValue, {
          minPercent: 4,
        })}%`;
      }
      const label = document.createElement("div");
      label.className = "mini-chart-label";
      const labelText =
        options?.className === "orchestra" && row.label.length > ORCHESTRA_LABEL_MAX
          ? `${row.label.slice(0, ORCHESTRA_LABEL_MAX - 1)}...`
          : row.label;
      label.textContent = labelText;
      label.title =
        options?.className === "orchestra"
          ? `${row.label}: ${formatTime(row.value)}`
          : `${row.label}: ${Math.round(row.value)}`;
      item.append(bar, label);
      root.appendChild(item);
    });
  };

  const resolveStyleColorGroup = (styleKey: string) => {
    const key = normalizeStyleName(styleKey).toLowerCase();
    const base = normalizeStyleName(splitStyleLabel(styleKey).base || "").toLowerCase();
    const source = `${base} ${key}`.trim();
    if (
      source.includes("milonga") ||
      base === "m" ||
      key === "m" ||
      key.startsWith("m - ")
    ) {
      return "milonga";
    }
    if (
      source.includes("vals") ||
      source.includes("waltz") ||
      base === "w" ||
      key === "w" ||
      key.startsWith("w - ")
    ) {
      return "waltz";
    }
    if (
      source.includes("tango") ||
      base === "t" ||
      key === "t" ||
      key.startsWith("t - ")
    ) {
      return "tango";
    }
    return "other";
  };

  const colorForStyleKey = (styleKey: string) => {
    const group = resolveStyleColorGroup(styleKey);
    if (group === "milonga") {
      return "#1fbf75";
    }
    if (group === "waltz") {
      return "#3d7dff";
    }
    if (group === "tango") {
      return "#ff7847";
    }
    return "#8f9aad";
  };

  const patternForStyleKey = (styleKey: string) => {
    const group = resolveStyleColorGroup(styleKey);
    if (group === "milonga") {
      // Diagonal hatch
      return "repeating-linear-gradient(45deg, rgba(0,0,0,0.26) 0 2px, rgba(255,255,255,0) 2px 6px)";
    }
    if (group === "waltz") {
      // Opposite diagonal hatch
      return "repeating-linear-gradient(-45deg, rgba(0,0,0,0.26) 0 2px, rgba(255,255,255,0) 2px 6px)";
    }
    if (group === "tango") {
      // Vertical hatch
      return "repeating-linear-gradient(90deg, rgba(0,0,0,0.2) 0 2px, rgba(255,255,255,0) 2px 6px)";
    }
    // Dot-ish checker for unknown
    return "repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0 2px, rgba(255,255,255,0) 2px 5px), repeating-linear-gradient(90deg, rgba(0,0,0,0.12) 0 2px, rgba(255,255,255,0) 2px 5px)";
  };

  const renderTempoTimeline = (
    root: HTMLDivElement | null,
    points: TempoTimelinePoint[],
    totalSeconds: number,
    onSelect: (selection: TimelineSelection) => void,
    { startSeconds, formatClockTime, vocalTimeline, styleTimeline, energyTimeline }: {
      startSeconds: number;
      formatClockTime: (minutes: number) => string;
      vocalTimeline: VocalTimelineEntry[];
      styleTimeline: StyleTimelineEntry[];
      energyTimeline: EnergyTimelineEntry[];
    },
  ) => {
    if (!root) return;
    root.replaceChildren();
    const data = points.filter((point) =>
      Number.isFinite(point.elapsedSeconds) && Number.isFinite(point.bpm) && point.bpm > 0,
    );
    if (vocalTimeline.length > 0) {
      const summary = document.createElement("div");
      summary.className = "vocal-mix-summary";
      const label = document.createElement("strong");
      label.textContent = t("playlistStatsVocalMix");
      summary.append(label);
      const categories: TandaVocalMix[] = ["Sung", "Instrumental", "Mixed", "Unknown"];
      for (const mix of categories) {
        const count = vocalTimeline.filter((entry) => entry.mix === mix).length;
        if (!count && (mix === "Mixed" || mix === "Unknown")) continue;
        const item = document.createElement("span");
        const swatch = document.createElement("span");
        swatch.className = "vocal-mix-swatch";
        swatch.dataset.mix = mix;
        swatch.setAttribute("aria-hidden", "true");
        item.append(swatch, `${t(`playlistStatsVocal${mix}`)} ${count} (${Math.round(count * 100 / vocalTimeline.length)}%)`);
        summary.append(item);
      }
      root.append(summary);
    }
    const showVocalStrip = vocalTimeline.some((entry) => entry.endSeconds > entry.startSeconds);
    const showEnergyStrips = energyTimeline.some((entry) => entry.endSeconds > entry.startSeconds);
    if (totalSeconds <= 0 || (data.length === 0 && !showVocalStrip && !showEnergyStrips && styleTimeline.length === 0)) {
      const empty = document.createElement("div");
      empty.className = "mini-chart-empty";
      empty.textContent = t("playlistStatsNoData");
      root.appendChild(empty);
      return;
    }

    const svgNs = "http://www.w3.org/2000/svg";
    const width = 1000;
    const energyStripSpace = showEnergyStrips ? 36 : 0;
    const vocalStripSpace = showVocalStrip ? 24 : 0;
    const stripSpace = energyStripSpace + vocalStripSpace;
    const height = (data.length > 0 ? 230 : 54) + stripSpace;
    const plot = { left: 58, right: 18, top: 16, bottom: 38 + stripSpace };
    const bpms = data.map((point) => point.bpm);
    const rawMin = bpms.length ? Math.min(...bpms) : 0;
    const rawMax = bpms.length ? Math.max(...bpms) : 0;
    const padding = Math.max(5, Math.round((rawMax - rawMin) * 0.1));
    const minBpm = Math.max(0, Math.floor((rawMin - padding) / 5) * 5);
    const maxBpm = Math.ceil((rawMax + padding) / 5) * 5 || minBpm + 10;
    const x = (seconds: number) =>
      plot.left + Math.min(1, Math.max(0, seconds / totalSeconds)) * (width - plot.left - plot.right);
    const y = (bpm: number) =>
      plot.top + (1 - (bpm - minBpm) / Math.max(1, maxBpm - minBpm)) * (height - plot.top - plot.bottom);
    const svg = document.createElementNS(svgNs, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", t("playlistStatsTempoTimeline"));
    svg.classList.add("tempo-timeline-svg");

    for (let tick = 0; data.length > 0 && tick <= 4; tick += 1) {
      const bpm = minBpm + ((maxBpm - minBpm) * tick) / 4;
      const tickY = y(bpm);
      const line = document.createElementNS(svgNs, "line");
      line.setAttribute("x1", `${plot.left}`);
      line.setAttribute("x2", `${width - plot.right}`);
      line.setAttribute("y1", `${tickY}`);
      line.setAttribute("y2", `${tickY}`);
      line.classList.add("tempo-timeline-grid-line");
      const label = document.createElementNS(svgNs, "text");
      label.setAttribute("x", `${plot.left - 10}`);
      label.setAttribute("y", `${tickY + 4}`);
      label.setAttribute("text-anchor", "end");
      label.classList.add("tempo-timeline-tick-label");
      label.textContent = `${Math.round(bpm)}`;
      svg.append(line, label);
    }

    const startLabel = document.createElementNS(svgNs, "text");
    startLabel.setAttribute("x", `${plot.left}`);
    startLabel.setAttribute("y", `${height - 10}`);
    startLabel.setAttribute("text-anchor", "start");
    startLabel.textContent = formatClockTime(Math.floor(startSeconds / 60));
    svg.appendChild(startLabel);

    const quarterHour = 15 * 60;
    const hour = 4 * quarterHour;
    const endSeconds = startSeconds + totalSeconds;
    const firstTick = (Math.floor(startSeconds / quarterHour) + 1) * quarterHour;
    for (let seconds = firstTick; seconds <= endSeconds; seconds += quarterHour) {
      const tickX = x(seconds - startSeconds);
      const line = document.createElementNS(svgNs, "line");
      line.setAttribute("x1", `${tickX}`);
      line.setAttribute("x2", `${tickX}`);
      line.setAttribute("y1", `${plot.top}`);
      line.setAttribute("y2", `${height - plot.bottom}`);
      line.classList.add("tempo-timeline-time-line");
      svg.appendChild(line);
      if (seconds % hour === 0 && tickX - plot.left >= 35) {
        const label = document.createElementNS(svgNs, "text");
        label.setAttribute("x", `${tickX}`);
        label.setAttribute("y", `${height - 10}`);
        label.setAttribute("text-anchor", tickX > width - 35 ? "end" : "middle");
        label.textContent = formatClockTime(seconds / 60);
        svg.appendChild(label);
      }
    }
    const endLabel = document.createElementNS(svgNs, "text");
    endLabel.setAttribute("x", `${width - plot.right}`);
    endLabel.setAttribute("y", `${height - 10}`);
    endLabel.setAttribute("text-anchor", "end");
    endLabel.textContent = formatClockTime(Math.floor(endSeconds / 60));
    const lastHour = Math.max(startSeconds, Math.floor(endSeconds / hour) * hour);
    if (x(totalSeconds) - x(lastHour - startSeconds) >= 55) svg.appendChild(endLabel);

    const tempoMarkers: SVGCircleElement[] = [];
    data.forEach((point, index) => {
      if (index > 0) {
        const previous = data[index - 1]!;
        const segment = document.createElementNS(svgNs, "line");
        segment.setAttribute("x1", `${x(previous.elapsedSeconds)}`);
        segment.setAttribute("y1", `${y(previous.bpm)}`);
        segment.setAttribute("x2", `${x(point.elapsedSeconds)}`);
        segment.setAttribute("y2", `${y(point.bpm)}`);
        segment.classList.add("tempo-timeline-segment");
        svg.appendChild(segment);
      }
      const marker = document.createElementNS(svgNs, "circle");
      marker.setAttribute("cx", `${x(point.elapsedSeconds)}`);
      marker.setAttribute("cy", `${y(point.bpm)}`);
      marker.setAttribute("r", "6");
      marker.setAttribute("fill", colorForStyleKey(point.style));
      marker.classList.add("tempo-timeline-point");
      tempoMarkers.push(marker);
      marker.addEventListener("click", (event) => {
        event.stopPropagation();
        onSelect(point);
      });
      const title = document.createElementNS(svgNs, "title");
      title.textContent = `${point.title} — ${Math.round(point.bpm)} BPM — ${formatClockTime(Math.floor((startSeconds + point.elapsedSeconds) / 60))}`;
      marker.appendChild(title);
      svg.appendChild(marker);
    });

    if (showEnergyStrips) {
      const stripTop = height - plot.bottom + 16;
      const dimensions = [
        { key: "kineticScore", label: t("energyKineticShort"), title: t("energyKineticLabel") },
        { key: "expressiveScore", label: t("energyExpressiveShort"), title: t("energyExpressiveLabel") },
      ] as const;
      dimensions.forEach((dimension, dimensionIndex) => {
        const yPosition = stripTop + dimensionIndex * 10;
        const label = document.createElementNS(svgNs, "text");
        label.setAttribute("x", `${plot.left - 10}`);
        label.setAttribute("y", `${yPosition + 7}`);
        label.setAttribute("text-anchor", "end");
        label.classList.add("energy-timeline-label");
        label.textContent = dimension.label;
        svg.append(label);
        const strip = document.createElementNS(svgNs, "g");
        strip.setAttribute("class", `energy-timeline-strip energy-timeline-${dimension.key}`);
        strip.addEventListener("click", (event) => event.stopPropagation());
        energyTimeline.forEach((entry) => {
          const startX = x(entry.startSeconds);
          const span = x(entry.endSeconds) - startX;
          if (span <= 0) return;
          const score = entry[dimension.key];
          const inset = Math.min(0.5, span / 4);
          const block = document.createElementNS(svgNs, "rect");
          block.setAttribute("x", String(startX + inset));
          block.setAttribute("width", String(span - inset * 2));
          block.setAttribute("y", String(yPosition));
          block.setAttribute("height", "8");
          block.setAttribute("fill", energyColour(score));
          block.setAttribute("role", "button");
          block.setAttribute("tabindex", "0");
          block.addEventListener("click", (event) => {
            event.stopPropagation();
            onSelect(entry);
          });
          block.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelect(entry);
            }
          });
          const title = document.createElementNS(svgNs, "title");
          title.textContent = `${entry.title} · ${dimension.title} ${score === null ? t("energyUnavailable") : Math.round(score)}`;
          block.setAttribute("aria-label", title.textContent);
          block.append(title);
          strip.append(block);
        });
        svg.append(strip);
      });
    }

    if (showVocalStrip) {
      const defs = document.createElementNS(svgNs, "defs");
      const hatch = document.createElementNS(svgNs, "pattern");
      hatch.setAttribute("id", "playlist-vocal-mixed-hatch");
      hatch.setAttribute("patternUnits", "userSpaceOnUse");
      hatch.setAttribute("width", "5");
      hatch.setAttribute("height", "5");
      hatch.setAttribute("patternTransform", "rotate(45)");
      const stripe = document.createElementNS(svgNs, "rect");
      stripe.setAttribute("width", "2");
      stripe.setAttribute("height", "5");
      stripe.setAttribute("fill", "currentColor");
      hatch.append(stripe);
      defs.append(hatch);
      svg.append(defs);
      const strip = document.createElementNS(svgNs, "g");
      strip.setAttribute("class", "vocal-mix-strip");
      strip.addEventListener("click", (event) => event.stopPropagation());
      for (const entry of vocalTimeline) {
        const startX = x(entry.startSeconds);
        const span = x(entry.endSeconds) - startX;
        if (span <= 0) continue;
        const block = document.createElementNS(svgNs, "rect");
        block.dataset.mix = entry.mix;
        block.setAttribute("role", "button");
        block.setAttribute("tabindex", "0");
        block.addEventListener("click", (event) => {
          event.stopPropagation();
          onSelect(entry);
        });
        block.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect(entry);
          }
        });
        const inset = Math.min(0.5, span / 4);
        block.setAttribute("x", String(startX + inset));
        block.setAttribute("width", String(span - inset * 2));
        block.setAttribute("y", String(height - plot.bottom + energyStripSpace + 8));
        block.setAttribute("height", "10");
        const title = document.createElementNS(svgNs, "title");
        title.textContent = [entry.title, t(`playlistStatsVocal${entry.mix}`)].filter(Boolean).join(" · ");
        block.setAttribute("aria-label", title.textContent);
        block.append(title);
        strip.append(block);
      }
      svg.append(strip);
    }
    if (data.length > 0) {
      svg.classList.add("interactive");
      svg.addEventListener("click", (event) => {
        const transform = svg.getScreenCTM();
        if (!transform) return;
        const { x: viewX } = new DOMPoint(event.clientX, event.clientY)
          .matrixTransform(transform.inverse());
        const clickedSeconds = Math.min(
          1,
          Math.max(0, (viewX - plot.left) / (width - plot.left - plot.right)),
        ) * totalSeconds;
        const closest = data.reduce((best, point) =>
          Math.abs(point.elapsedSeconds - clickedSeconds) < Math.abs(best.elapsedSeconds - clickedSeconds)
            ? point
            : best,
        );
        onSelect(closest);
      });
    }
    root.appendChild(svg);
    if (styleTimeline.length) {
      const styles = renderStyleLane(styleTimeline, totalSeconds,
        (offset) => formatClockTime(Math.floor((startSeconds + offset) / 60)),
        onSelect);
      styles.style.marginLeft = `${100 * plot.left / width}%`;
      styles.style.marginRight = `${100 * plot.right / width}%`;
      root.append(styles);
    }
    return (orchestra: string | null) => {
      const hasMatches = orchestra !== null && data.some((point) => point.orchestra === orchestra);
      svg.classList.toggle("orchestra-highlight", hasMatches);
      tempoMarkers.forEach((marker, index) => {
        marker.classList.toggle("orchestra-match", hasMatches && data[index]?.orchestra === orchestra);
      });
    };
  };

  const renderStyleLane = (
    entries: StyleTimelineEntry[],
    totalSeconds: number,
    clock: (offset: number) => string,
    onSelect: (selection: TimelineSelection) => void,
  ) => {
    const timeline = document.createElement("div");
    timeline.id = "playlist-stats-style-timeline";
    timeline.className = "style-timeline";
    timeline.setAttribute("role", "group");
    timeline.setAttribute("aria-label", t("playlistStatsStyleTimeline"));
    const toPercent = (seconds: number) => 100 * Math.max(0, Math.min(1, seconds / totalSeconds));
    for (const entry of entries) {
      const block = document.createElement("button");
      block.type = "button";
      block.className = "style-timeline-entry";
      block.addEventListener("click", () => onSelect(entry));
      const left = toPercent(entry.startSeconds);
      block.style.marginLeft = `${left}%`;
      block.style.width = `${toPercent(entry.endSeconds) - left}%`;

      const bar = document.createElement("span");
      bar.className = "style-timeline-bar";
      bar.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.className = "mini-chart-label style-timeline-label";
      const styles = entry.styles.length ? entry.styles : [""];
      const styleLabels = styles.map((style) => toDisplayStyleLabel(style) || t("nowPlayingUnknown"));
      const [firstStyle, ...otherStyles] = styleLabels;
      label.textContent = otherStyles.length > 0
        ? `${firstStyle} +${otherStyles.length}`
        : firstStyle ?? "";
      const families = new Set(styles.map(resolveStyleColorGroup));
      const colorStyle = families.size === 1 ? styles[0] ?? "" : "";
      const mark = document.createElement("span");
      mark.style.backgroundColor = colorForStyleKey(colorStyle);
      mark.style.backgroundImage = patternForStyleKey(colorStyle);
      bar.append(mark);
      block.title = [entry.title, styleLabels.join(" / "), `${clock(entry.startSeconds)}–${clock(entry.endSeconds)}`]
        .filter(Boolean).join(" · ");
      block.setAttribute("aria-label", block.title);
      block.append(bar, label);
      timeline.append(block);
    }
    return timeline;
  };

  const renderOrchestraChart = (
    root: HTMLDivElement | null,
    rows: ReturnType<typeof aggregateOrchestraDurations>,
    maxBars = Number.POSITIVE_INFINITY,
    onSelectOrchestra?: (orchestra: string) => void,
    onHighlightOrchestra?: (orchestra: string | null) => void,
  ) => {
    if (!root) {
      return;
    }
    root.innerHTML = "";
    root.classList.remove("compact");
    root.classList.add("orchestra");
    const data = rows.filter((row) => row.totalSeconds > 0).slice(0, maxBars);
    if (data.length === 0) {
      const empty = document.createElement("div");
      empty.className = "mini-chart-empty";
      empty.textContent = t("playlistStatsNoData");
      root.appendChild(empty);
      return;
    }
    const maxValue = Math.max(...data.map((row) => row.totalSeconds));
    const ORCHESTRA_LABEL_MAX = "Enrique Rodrigues".length;
    let hoveredOrchestra: string | null = null;
    let focusedOrchestra: string | null = null;
    const updateHighlight = () => onHighlightOrchestra?.(hoveredOrchestra ?? focusedOrchestra);
    data.forEach((row, index) => {
      const item = document.createElement("div");
      item.className = "mini-chart-item orchestra-item";
      const upper = document.createElement("div");
      upper.className = "mini-chart-upper";
      const count = document.createElement("div");
      count.className = "mini-chart-top";
      count.textContent = `${Math.round(row.tandaCount)}`;
      const barWrap = document.createElement("div");
      barWrap.className = "mini-chart-stack-wrap";
      barWrap.style.height = `${computeScaledPercent(row.totalSeconds, maxValue, {
        minPercent: 4,
      })}%`;
      const stack = document.createElement("div");
      stack.className = "mini-chart-stack";
      const styleRows = Object.entries(row.styleSeconds)
        .map(([style, seconds]) => ({ style, seconds }))
        .filter((entry) => entry.seconds > 0)
        .sort((a, b) => b.seconds - a.seconds);
      styleRows.forEach((styleRow) => {
        const segment = document.createElement("div");
        segment.className = "mini-chart-segment";
        const segmentRatio = styleRow.seconds / row.totalSeconds;
        segment.style.height = `${Math.max(4, Math.round(segmentRatio * 100))}%`;
        segment.style.backgroundColor = colorForStyleKey(styleRow.style);
        segment.style.backgroundImage = patternForStyleKey(styleRow.style);
        stack.appendChild(segment);
      });
      barWrap.appendChild(stack);
      upper.append(count, barWrap);
      const label = document.createElement("div");
      label.className = "mini-chart-label";
      label.textContent =
        row.label.length > ORCHESTRA_LABEL_MAX
          ? `${row.label.slice(0, ORCHESTRA_LABEL_MAX - 1)}...`
          : row.label;
      const styleDetail = styleRows
        .map((styleRow) => `${styleRow.style}: ${formatTime(styleRow.seconds)}`)
        .join(", ");
      item.title = `${row.label}: ${formatTime(row.totalSeconds)} (${row.tandaCount})\n${styleDetail}`;
      if (onHighlightOrchestra) {
        item.addEventListener("pointerenter", () => {
          hoveredOrchestra = row.label;
          updateHighlight();
        });
        item.addEventListener("pointerleave", () => {
          hoveredOrchestra = null;
          updateHighlight();
        });
        item.addEventListener("focus", () => {
          focusedOrchestra = row.label;
          updateHighlight();
        });
        item.addEventListener("blur", () => {
          focusedOrchestra = null;
          updateHighlight();
        });
      }
      if (onSelectOrchestra) {
        item.classList.add("interactive");
        item.setAttribute("role", "button");
        item.setAttribute("tabindex", "0");
        item.addEventListener("click", () => {
          onSelectOrchestra(row.label);
        });
        item.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelectOrchestra(row.label);
          }
        });
      }
      item.append(upper, label);
      root.appendChild(item);
    });
  };

  const renderStyleDistributionChart = (
    root: HTMLDivElement | null,
    rows: Array<{ label: string; value: number; styleValues: Record<string, number> }>,
    options?: {
      maxBars?: number;
      includeZero?: boolean;
      className?: string;
    },
  ) => {
    if (!root) {
      return;
    }
    root.innerHTML = "";
    root.style.removeProperty("--mini-chart-columns");
    root.classList.remove("orchestra", "compact");
    if (options?.className) {
      root.classList.add(options.className);
    }
    const includeZero = options?.includeZero ?? false;
    const maxBars = options?.maxBars ?? Number.POSITIVE_INFINITY;
    const data = rows
      .filter((row) =>
        includeZero
          ? Number.isFinite(row.value) && row.value >= 0
          : Number.isFinite(row.value) && row.value > 0,
      )
      .slice(0, maxBars);
    if (data.length === 0) {
      const empty = document.createElement("div");
      empty.className = "mini-chart-empty";
      empty.textContent = t("playlistStatsNoData");
      root.appendChild(empty);
      return;
    }
    const maxValue = Math.max(...data.map((row) => row.value), 1);
    if (options?.className === "compact") {
      root.style.setProperty("--mini-chart-columns", `${Math.max(1, data.length)}`);
    }
    data.forEach((row) => {
      const item = document.createElement("div");
      item.className = "mini-chart-item";
      const upper = document.createElement("div");
      upper.className = "mini-chart-upper";
      upper.classList.add("single-bar");
      const barWrap = document.createElement("div");
      barWrap.className = "mini-chart-stack-wrap";
      const stack = document.createElement("div");
      stack.className = "mini-chart-stack";
      if (row.value <= 0) {
        barWrap.style.height = "0";
        stack.classList.add("is-zero");
      } else {
        barWrap.style.height = `${computeScaledPercent(row.value, maxValue, {
          minPercent: 4,
        })}%`;
        const styleRows = Object.entries(row.styleValues)
          .filter(([, value]) => value > 0)
          .sort((left, right) => right[1] - left[1]);
        styleRows.forEach(([style, value]) => {
          const segment = document.createElement("div");
          segment.className = "mini-chart-segment";
          segment.style.flex = `${value} 1 0`;
          segment.style.backgroundColor = colorForStyleKey(style);
          segment.style.backgroundImage = patternForStyleKey(style);
          stack.appendChild(segment);
        });
      }
      barWrap.appendChild(stack);
      upper.appendChild(barWrap);
      const label = document.createElement("div");
      label.className = "mini-chart-label";
      label.textContent = row.label;
      const details = Object.entries(row.styleValues)
        .filter(([, value]) => value > 0)
        .sort((left, right) => right[1] - left[1])
        .map(([style, value]) => `${toDisplayStyleLabel(style)}: ${Math.round(value)}`)
        .join(", ");
      item.title = details ? `${row.label}: ${Math.round(row.value)} (${details})` : `${row.label}: ${Math.round(row.value)}`;
      item.append(upper, label);
      root.appendChild(item);
    });
  };

  return { renderMiniChart, renderOrchestraChart, renderStyleDistributionChart, renderTempoTimeline };
};
