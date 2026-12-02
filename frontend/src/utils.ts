/** Null-safe numeric formatter; never throws on null, undefined, or NaN. */
export function formatNum(
  val: number | null | undefined,
  decimals = 2,
  fallback = "Unavailable"
): string {
  if (val === null || val === undefined || typeof val !== "number" || !Number.isFinite(val)) {
    return fallback;
  }
  return val.toFixed(decimals);
}

/** Null-safe percentage formatter for [0, 1] ratios. */
export function formatPct(
  ratio: number | null | undefined,
  decimals = 2,
  fallback = "Unavailable"
): string {
  if (ratio === null || ratio === undefined || typeof ratio !== "number" || !Number.isFinite(ratio)) {
    return fallback;
  }
  return `${(ratio * 100).toFixed(decimals)}%`;
}
