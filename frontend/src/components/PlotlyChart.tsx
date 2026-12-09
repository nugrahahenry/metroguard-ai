import { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import { chartInk, useTheme, type RenderPalette } from "../theme";

interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  config?: Partial<Plotly.Config>;
  height?: number;
}

const COLOR_KEYS = new Set(["color", "colorscale", "fillcolor", "gridcolor", "zerolinecolor", "linecolor", "bordercolor", "bgcolor", "tickcolor", "paper_bgcolor", "plot_bgcolor"]);

/** Adapt rendering colors only; data, timestamps, scores, labels and gaps are unchanged. */
function themeColors<T>(value: T, palette: RenderPalette, colorContext = false, key = ""): T {
  if (typeof value === "string" && colorContext) {
    if ((key === "gridcolor" || key === "zerolinecolor") && /rgba\(\s*220\s*,\s*228\s*,\s*234/i.test(value)) {
      return (key === "gridcolor" ? palette.grid : palette.zero) as T;
    }
    return chartInk(value, palette) as T;
  }
  if (Array.isArray(value)) {
    // Numeric/time-series arrays are not presentation colors; avoid copying them on each replay tick.
    if (!colorContext && value.every((item) => item == null || typeof item !== "object")) return value;
    return value.map((item) => themeColors(item, palette, colorContext, key)) as T;
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, themeColors(item, palette, COLOR_KEYS.has(name), name)])) as T;
  }
  return value;
}

export function PlotlyChart({ data, layout, config, height = 340 }: PlotlyChartProps) {
  const divRef = useRef<HTMLDivElement | null>(null);
  const { palette } = useTheme();

  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    const axisDefaults = { gridcolor: palette.grid, zerolinecolor: palette.zero, linecolor: palette.grid, tickfont: { color: palette.muted } };
    const mergedLayout: Partial<Plotly.Layout> = {
      paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: palette.plot,
      font: { family: "Inter, sans-serif", size: 11, color: palette.text },
      margin: { t: 28, r: 18, b: 42, l: 56 },
      legend: { orientation: "h", y: 1.12, x: 0, bgcolor: "rgba(0,0,0,0)" },
      ...themeColors(layout ?? {}, palette),
      xaxis: { ...axisDefaults, ...themeColors(layout?.xaxis ?? {}, palette) },
      yaxis: { ...axisDefaults, ...themeColors(layout?.yaxis ?? {}, palette) },
      hoverlabel: { bgcolor: palette.hover, bordercolor: palette.grid, font: { color: palette.text, size: 12 } },
    };
    // Additional axes may be provided by the chart. Preserve all domain/range/overlay settings.
    const axes = mergedLayout as unknown as Record<string, unknown>;
    for (const key of Object.keys(axes)) {
      if (/^[xy]axis\d+$/.test(key) && axes[key] && typeof axes[key] === "object") {
        axes[key] = { ...axisDefaults, ...(axes[key] as object) };
      }
    }
    let cancelled = false;
    void Plotly.react(el, themeColors(data, palette), mergedLayout, {
      responsive: true, displaylogo: false, modeBarButtonsToRemove: ["lasso2d", "select2d"],
      ...config,
    }).catch(() => {
      if (!cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [data, layout, config, palette]);

  // One observer per mounted chart, rather than a new observer for every telemetry update.
  useEffect(() => {
    const el = divRef.current;
    if (!el) return;
    let rafId = 0;
    const obs = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const gd = el as unknown as { _fullLayout?: unknown };
        if (el.isConnected && el.clientWidth > 0 && el.clientHeight > 0 && gd._fullLayout) {
          void Plotly.Plots.resize(el);
        }
      });
    });
    obs.observe(el);
    return () => {
      cancelAnimationFrame(rafId);
      obs.disconnect();
      Plotly.purge(el);
    };
  }, []);

  return <div ref={divRef} className="plotly-viewport" style={{ width: "100%", height }} />;
}

/** Insert null breaks wherever continuity breaks so Plotly never interpolates across gaps. */
export function buildGapAwareSeries<T extends { window_end: string; gap_before?: boolean }>(
  rows: T[], extractor: (row: T) => number | null | undefined,
): { x: Array<string | null>; y: Array<number | null> } {
  const x: Array<string | null> = [];
  const y: Array<number | null> = [];
  for (const r of rows) {
    if (r.gap_before) { x.push(null); y.push(null); }
    x.push(r.window_end);
    const val = extractor(r);
    y.push(val === undefined ? null : val);
  }
  return { x, y };
}
