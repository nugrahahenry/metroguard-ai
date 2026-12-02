import { useEffect, useRef } from "react";
import Plotly from "plotly.js-dist-min";
import { TOKENS } from "../tokens";

interface PlotlyChartProps {
  data: Plotly.Data[];
  layout?: Partial<Plotly.Layout>;
  height?: number;
}

export function PlotlyChart({ data, layout, height = 340 }: PlotlyChartProps) {
  const divRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = divRef.current;
    if (!el) return;

    const mergedLayout: Partial<Plotly.Layout> = {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "#0D1E2D",
      font: {
        family: "Inter, sans-serif",
        size: 11,
        color: TOKENS.brand.metallic_silver,
      },
      margin: { t: 28, r: 18, b: 42, l: 56 },
      xaxis: {
        gridcolor: "rgba(220, 228, 234, 0.10)",
        zerolinecolor: "rgba(220, 228, 234, 0.16)",
      },
      yaxis: {
        gridcolor: "rgba(220, 228, 234, 0.10)",
        zerolinecolor: "rgba(220, 228, 234, 0.16)",
      },
      legend: {
        orientation: "h",
        y: 1.12,
        x: 0,
        bgcolor: "rgba(0,0,0,0)",
      },
      ...layout,
    };

    Plotly.react(el, data, mergedLayout, {
      responsive: true,
      displaylogo: false,
      modeBarButtonsToRemove: ["lasso2d", "select2d"],
    });

    const obs = new ResizeObserver(() => {
      if (divRef.current) {
        Plotly.Plots.resize(divRef.current);
      }
    });
    obs.observe(el);
    return () => {
      obs.disconnect();
    };
  }, [data, layout]);

  useEffect(() => {
    const el = divRef.current;
    return () => {
      if (el) Plotly.purge(el);
    };
  }, []);

  return <div ref={divRef} style={{ width: "100%", height }} />;
}

/** Insert null breaks wherever continuity breaks so Plotly never interpolates across gaps. */
export function buildGapAwareSeries<T extends { window_end: string; gap_before?: boolean }>(
  rows: T[],
  extractor: (row: T) => number | null | undefined
): { x: Array<string | null>; y: Array<number | null> } {
  const x: Array<string | null> = [];
  const y: Array<number | null> = [];
  for (const r of rows) {
    if (r.gap_before) {
      x.push(null);
      y.push(null);
    }
    x.push(r.window_end);
    const val = extractor(r);
    y.push(val === undefined ? null : val);
  }
  return { x, y };
}
