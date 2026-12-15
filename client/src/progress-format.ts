/* Display formatting for the 制覇グラフ progress figures
   (subtask 1561). Every number the charts show keeps one decimal
   at most — the rule the donut and the operator chips already
   follow — so a distance never renders as the raw float sum the
   coverage geometry produces (155.5461723571229). The per-operator
   bar labels interpolated the raw values and overflowed into
   garbage (5461723571229/6960.6); the aggregation itself was
   always right, only the formatting was missing. Integer counts
   pass through unchanged, so the municipality bars (12/63) are
   unaffected. */

export function formatProgressValue(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

/* The fraction half of the tick label （乗車済み/全体）, on its
   own so the axis tick can set it on a second line under the
   name (subtask 1576): the one-line label （東日本旅客鉄道
   155.5/6,960.6) measures wider than the 124px label column,
   and recharts right-anchors the tick, so the overflow ran off
   the chart's left edge and the name's head was clipped on
   device （旅客鉄道 155.5/6,960.6). Split in two, the name
   (≤8 full-width glyphs) and the fraction (≈13 half-width
   glyphs) each fit a ~100px column. */
export function progressTickFraction(
  row: { done: number; total: number } | undefined,
): string | undefined {
  if (!row) return undefined;
  return `${formatProgressValue(row.done)}/${formatProgressValue(row.total)}`;
}

/* The stacked bars' axis tick label: the group name plus its
   exact fraction (東日本旅客鉄道 155.5/6,960.6), so the numbers
   survive without hovering. A name with no matching row keeps
   the bare name. */
export function progressTickLabel(
  name: string,
  row: { done: number; total: number } | undefined,
): string {
  const fraction = progressTickFraction(row);
  return fraction ? `${name} ${fraction}` : name;
}

/* Rows rescaled so every bar spans the full width (sub 2392).
   The per-operator chart plots operators whose networks differ
   by orders of magnitude (JR East 6,960.6 km vs Keio 85.1 km);
   on a shared km axis every non-JR bar collapses to a sliver and
   reads as if its denominator had been folded into JR's, even
   though each row's total is its own operator's. Normalising
   each row to 100 makes the bar show that operator's own
   completion rate; the exact km stay in the tick fraction and
   in doneValue/restValue for the tooltip. A row with no total
   (or done past the total) clamps instead of dividing by zero
   or overflowing the axis. */
export function normalizeProgressRows<
  T extends { done: number; total: number; rest: number },
>(rows: readonly T[]): (T & { doneValue: number; restValue: number })[] {
  return rows.map((row) => {
    const donePct =
      row.total > 0 ? Math.min(100, Math.max(0, (row.done / row.total) * 100)) : 0;
    return {
      ...row,
      done: donePct,
      rest: 100 - donePct,
      doneValue: row.done,
      restValue: row.rest,
    };
  });
}
