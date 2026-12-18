import { diaryTransitService, type TransitLeg } from "../../shared/diary";
import { serviceIsLoop } from "../../shared/service-master";
import { diaryRailStations } from "../../shared/diary-rail-master";
import { RIDDEN_LINE_GEOMETRIES } from "./assets/visited-lines";
import {
  buildServicePath,
  clipServicePath,
  type ApproximateReason,
  type LngLat,
  type ServicePath,
} from "./line-geometry";

const paths = new Map<string, ServicePath>();

function drawnLength(lines: LngLat[][]) {
  let length = 0;
  for (const part of lines) {
    for (let i = 1; i < part.length; i++) {
      const previous = part[i - 1]!;
      const point = part[i]!;
      length += Math.hypot((point[0] - previous[0]) * Math.cos(point[1] * Math.PI / 180),
        point[1] - previous[1]);
    }
  }
  return length;
}

export function diaryTransitLineColor(leg: TransitLeg) {
  const service = diaryTransitService(leg);
  const key = service?.paintColorKey ?? service?.segments[0]?.formalLineKey;
  return key ? RIDDEN_LINE_GEOMETRIES[key]?.color : undefined;
}

/* The drawable shape of one diary transit leg (subtask 4066).
   `approximateReasons` carries why the shape is approximate and
   `partial` says part of it is absent: a known stand-in shape
   (the Saikyo freight stretch on the Yamanote shape) draws in
   full with partial=false, while missing shape (the Chuo shape
   ends at Kanda) keeps only the surviving legs and the map
   bridges the rest as an unknown connector instead of painting
   a routed line over geometry that does not exist. Undefined
   when nothing drawable survives; the map then falls back to
   dotted station-to-station connectors. */
export function diaryTransitGeometry(leg: TransitLeg) {
  if (leg.confidence === "unknown") return;
  const service = diaryTransitService(leg);
  if (!service) return;
  const ordered = diaryRailStations(service.id);
  const loop = serviceIsLoop(service.id);
  const stations = loop ? ordered.slice(0, -1) : ordered;
  const selected = [leg.from, ...leg.via, leg.to].map((name) => stations.findIndex((station) => station.name === name));
  if (selected.some((index) => index < 0)) return;

  const from = stations[selected[0]!]!;
  const to = stations[selected.at(-1)!]!;
  const fits = (step: number) => {
    const start = selected[0]!;
    const positions = selected.map((index) => (index - start) * step)
      .map((index) => loop ? (index + stations.length) % stations.length : index);
    return positions.every((index, i) => i === 0 || index > positions[i - 1]!);
  };
  const forward = fits(1);
  const reverse = fits(-1);
  if (!forward && !reverse) return;
  let full = paths.get(service.id);
  if (!full) {
    full = buildServicePath(service, RIDDEN_LINE_GEOMETRIES);
    paths.set(service.id, full);
  }
  const directions = loop
    ? [forward ? "outer" as const : null, reverse ? "inner" as const : null]
    : [undefined];
  const candidates = directions.flatMap(direction => {
    if (direction === null) return [];
    const candidate = clipServicePath(full, from, to, direction);
    if (!candidate) return [];
    const reasons = candidate.approximateReasons;
    const partial = reasons.some(reason => reason !== "stand-in-shape");
    /* Drop legs whose own shape is absent (missing or far
       projection); stand-in and clean legs survive. A shape-gap
       is bridged by the map as unknown, so its legs stay. */
    const kept = candidate.legs.filter(part =>
      !(part.approximateReasons ?? []).some(
        reason => reason === "missing-shape" || reason === "far-projection",
      ) && !(part.approximate && !part.approximateReasons?.length));
    /* This Japanese rail asset can contain missing latitudes
       encoded as 0. Split at them instead of filtering, so the
       map never paints a routed straight across the hole. */
    const parts = kept.flatMap(part => {
      const coords = part.reversed ? [...part.coords].reverse() : part.coords;
      const runs: LngLat[][] = [];
      let run: LngLat[] = [];
      for (const point of coords) {
        if (point[1] === 0) {
          if (run.length) runs.push(run);
          run = [];
        } else {
          run.push(point);
        }
      }
      if (run.length) runs.push(run);
      return runs;
    }).filter(part => part.length > 0);
    return parts.some(part => part.length > 1)
      ? [{ lines: parts, partial, approximateReasons: reasons }]
      : [];
  }).sort((a, b) =>
    Number(a.partial) - Number(b.partial) ||
    drawnLength(a.lines) - drawnLength(b.lines));
  const chosen = candidates[0];
  if (!chosen) return;
  const directed = !loop && reverse
    ? [...chosen.lines].reverse().map((line) => [...line].reverse())
    : chosen.lines;
  const points: LngLat[] = selected.map((index) => [stations[index]!.lng, stations[index]!.lat]);
  return {
    serviceId: service.id,
    lines: directed,
    points,
    partial: chosen.partial,
    approximateReasons: chosen.approximateReasons as ApproximateReason[],
  };
}
