import { z } from "zod";
import { DIARY_RAIL_SERVICES, diaryRailStations } from "./diary-rail-master";

export const diaryDateSchema = z.iso.date();
const instant = z.iso.datetime({ offset: true });
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const text = z.string().max(200);

export const diaryModes = ["train", "walk", "road", "bike", "unknown"] as const;
export type DiaryMode = typeof diaryModes[number];

const confidence = z.enum(["confirmed", "inferred", "unknown"]);
const transitLeg = z.object({
  line: text.min(1),
  lineId: text.min(1).optional(),
  from: text.min(1),
  to: text.min(1),
  via: z.array(text.min(1)).max(100),
  confidence,
  /* Adopted section distance from the rail master (item334):
     an inferred ride's distanceKm stays null — no observed
     kilometres are fabricated — but the section it rode has a
     known length, and that is what the ledger counts. */
  km: z.number().nonnegative().optional(),
});

export type TransitLeg = z.infer<typeof transitLeg>;

export function diaryTransitService(leg: TransitLeg) {
  const candidates = DIARY_RAIL_SERVICES.filter(service =>
    (leg.lineId === undefined || leg.lineId === service.id) && service.displayName === leg.line);

  const matching = candidates.filter((service) => {
    if (service.displayName !== leg.line || leg.from === leg.to) return false;
    const names = new Set(diaryRailStations(service.id).map((station) => station.name));
    return [leg.from, ...leg.via, leg.to].every((name) => names.has(name));
  });
  return matching.length === 1 ? matching[0] : undefined;
}

export const diaryTransitSchema = z.object({
  legs: z.array(transitLeg).max(20),
  confidence,
  basis: z.enum(["words", "ledger", "calendar", "pattern", "geo-time", "none"]),
  endpointBasis: z.object({
    from: z.number().int().min(1).max(5),
    to: z.number().int().min(1).max(5),
  }).optional(),
  sources: z.array(z.object({
    /* Notification/chat/mail kinds (subtask 4066): a transit
       notification is first-class evidence for an inferred ride,
       so its kind survives the save round-trip instead of being
       filtered out at synthesis time. */
    kind: z.enum(["conversation", "transcript", "calendar", "pattern", "ledger", "chat", "mail", "notification"]),
    at: instant,
    ref: text.optional(),
  })).max(100),
  version: z.literal(1),
}).refine((route) => {
  const confidenceOrder = ["unknown", "inferred", "confirmed"] as const;
  if (route.legs.length === 0) return route.confidence === "unknown" && route.basis === "none";
  const lowest = Math.min(...route.legs.map((leg) => confidenceOrder.indexOf(leg.confidence)));
  return route.confidence === confidenceOrder[lowest] && route.legs.every((leg) => diaryTransitService(leg));
}, { message: "日記の路線・駅と確からしさを確認してください" });

const roadRoute = z.object({
  geometry: z.array(z.object({
    kind: z.enum(["road", "gap"]),
    coords: z.array(z.tuple([longitude, latitude])).min(2),
  })),
  basis: z.object({ road: z.number().int().nonnegative(), gap: z.number().int().nonnegative(),
    snapped: z.number().int().nonnegative(), dropped: z.number().int().nonnegative(),
    estimated: z.boolean().optional(), partial: z.boolean().optional(),
    partialReason: z.string().max(500).optional() }),
});

/* Provenance of an inferred item (subtask 4066): a stay/move the
   synthesis layer reconstructed inside a recording gap from
   conversation/calendar evidence, as opposed to a measured or
   confirmed record (which carries no basis). Sources are
   references only — kind, time, and an opaque ref — never quoted
   content. `estimated` is always true: an inferred item must
   never be mistaken for a fix or carry a fabricated distance,
   but it counts toward firsts, ride sections, and mode totals
   exactly like a measured item (owner decision 2026-12-18,
   item334). The basis is provenance only — aggregation does
   not exclude inferred items, while the data can still tell
   them apart. `inferredId` is deterministic, so
   re-running the synthesis is idempotent and a hand-edited
   inferred item (locked) is never overwritten. */
export const diaryBasisSchema = z.object({
  kind: z.literal("inferred"),
  estimated: z.literal(true),
  confidence: z.enum(["high", "medium", "low"]),
  /* reported: a source states the time; estimated: placed by
     inference inside the gap; bounded: only the gap bounds are
     known. */
  timeKind: z.enum(["reported", "estimated", "bounded"]),
  inferredId: z.string().min(1).max(100),
  locked: z.boolean().optional(),
  sources: z.array(z.object({
    kind: z.enum(["conversation", "transcript", "calendar", "pattern", "ledger", "chat", "mail", "notification"]),
    at: instant,
    ref: text.optional(),
  })).max(100),
});
export type DiaryBasis = z.infer<typeof diaryBasisSchema>;

const interval = { start: instant, end: instant };
const item = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("stay"),
    ...interval,
    place: text,
    address: z.string().max(500),
    municipality: text,
    isHome: z.boolean(),
    lat: latitude.nullable(),
    lng: longitude.nullable(),
    /* Display label for an inferred stay whose place is unknown
       (an event-only line); measured stays leave it unset. */
    label: text.optional(),
    basis: diaryBasisSchema.optional(),
  }),
  z.object({
    kind: z.literal("move"),
    ...interval,
    mode: z.enum(diaryModes),
    modeSource: z.enum(["intercom", "estimate", "rail", "speed", "none"]),
    /* Null when the distance is unknown (subtask 4066): an
       inferred move must not carry a fabricated kilometre count,
       and totals sum only the known distances. */
    distanceKm: z.number().nonnegative().nullable(),
    lineName: text.optional(),
    label: text.optional(),
    basis: diaryBasisSchema.optional(),
    transit: diaryTransitSchema.optional(),
    roadRoute: roadRoute.optional(),
    fromMunicipality: text.optional(),
    toMunicipality: text.optional(),
    path: z.array(z.tuple([longitude, latitude])).max(1440),
  }),
  z.object({ kind: z.literal("gap"), ...interval }),
]).refine((item) => item.kind !== "move" || item.transit === undefined || item.mode === "train" || item.mode === "road", {
  message: "路線の記録は電車または鉄道を含む道路移動に追加してください",
}).refine(item => item.kind !== "move" || !item.roadRoute || item.mode === "bike" || item.mode === "walk" || item.mode === "road", {
  message: "道路形状は車、バイクまたは徒歩の移動に追加してください",
}).refine(item => {
  /* An inferred item never carries a fabricated fix or distance
     (subtask 4066): no coordinates on a stay, no recorded path
     or kilometre count on a move. Deterministic geometry (rail
     legs, a routed road shape) is the only shape it may carry. */
  if (item.kind === "stay" && item.basis) return item.lat === null && item.lng === null;
  if (item.kind === "move" && item.basis) return item.distanceKm === null && item.path.length === 0;
  return true;
}, {
  message: "推察した区間には座標・記録経路・距離を入れられません",
});

export type DiaryItem = z.infer<typeof item>;
export type DiaryMove = Extract<DiaryItem, { kind: "move" }>;
export type DiaryStay = Extract<DiaryItem, { kind: "stay" }>;

export const diaryModeTimes = z.partialRecord(z.enum(diaryModes), z.number().nonnegative());
export type DiaryModeTimes = z.infer<typeof diaryModeTimes>;

export function itemMinutes(item: DiaryItem): number {
  return (Date.parse(item.end) - Date.parse(item.start)) / 60_000;
}

export function diaryModeMinutes(items: readonly DiaryItem[]): DiaryModeTimes {
  const minutes: DiaryModeTimes = {};
  for (const item of items) {
    if (item.kind === "move") minutes[item.mode] = (minutes[item.mode] ?? 0) + itemMinutes(item);
  }
  return minutes;
}

export const diaryStatus = z.enum(["ok", "failed"]);
/* coveredMin/gapMin describe measured fixes only. restoredMin
   (subtask 4066) is the separate union of gap minutes the
   synthesis layer reconstructed from evidence; a sourceless
   place-unknown line never counts into it, and the two numbers
   are never mixed into one coverage figure. */
const coverage = z.object({ fixes: z.number().int().nonnegative(), coveredMin: z.number().nonnegative(), gapMin: z.number().nonnegative(),
  restoredMin: z.number().nonnegative().optional() });
export type DiaryCoverage = z.infer<typeof coverage>;
const first = z.object({ kind: z.enum(["municipality", "line", "spot"]), label: text, refId: z.string().max(100).optional() });
export type DiaryFirst = z.infer<typeof first>;

// Structured digest of the day's events and conversations (sub 2558):
// one entry per calendar event / DMM lesson / transcript / chat / mail /
// notification item, alongside the free-text markdown. Null on rows
// recorded before the field existed and on imports that do not supply it.
// place is optional so entries recorded before it existed still parse.
export const diaryDigestSources = ["calendar", "dmm", "transcript", "chat", "mail", "notification"] as const;
export type DiaryDigestSource = typeof diaryDigestSources[number];

const dayDigestEntry = z.object({
  source: z.enum(diaryDigestSources),
  start: instant,
  end: instant.optional(),
  title: z.string().max(120),
  summary: z.string().max(600),
  topics: z.array(z.string().max(40)).max(8),
  with: z.array(z.string().max(30)).max(6),
  place: z.string().max(80).optional(),
});
export type DiaryDayDigestEntry = z.infer<typeof dayDigestEntry>;

export const dayDigestSchema = z.object({
  entries: z.array(dayDigestEntry).max(30),
  countsBySource: z.partialRecord(z.enum(diaryDigestSources), z.number().int().nonnegative()),
});
export type DiaryDayDigest = z.infer<typeof dayDigestSchema>;

export const diaryEntrySchema = z.object({
  date: diaryDateSchema,
  generatedAt: instant.nullable(),
  status: diaryStatus,
  coverage: coverage.nullable(),
  markdown: z.string().max(100_000),
  digest: z.string().max(100_000).nullable(),
  // Defaulted so entry JSON recorded before the field existed still
  // parses, with dayDigest null.
  dayDigest: dayDigestSchema.nullable().default(null),
  firsts: z.array(first).max(200),
  items: z.array(item).max(500),
});
export type DiaryEntry = z.infer<typeof diaryEntrySchema>;

const DAY_MS = 86_400_000;
export function diaryDateOffset(date: string, days: number): string {
  return new Date(Date.parse(date) + DAY_MS * days).toISOString().slice(0, 10);
}

export const saveDiarySchema = diaryEntrySchema.partial({ generatedAt: true, status: true, coverage: true, digest: true, dayDigest: true, firsts: true, items: true })
  // The entry schema's default would fill an omitted dayDigest with
  // null, erasing the stored digest on a Markdown-only re-import;
  // on save, omitted must stay undefined (= keep the stored value),
  // distinct from an explicit null (= clear it).
  .extend({ dayDigest: dayDigestSchema.nullable().optional() })
  .refine(({ markdown, status }) => status === "failed" || markdown.trim().length > 0, {
    path: ["markdown"],
    message: "日記の本文を入力してください",
  })
  .refine(({ date, items }) => {
    const start = Date.parse(date + "T04:00:00+09:00");
    return items?.every((item) => {
      const from = Date.parse(item.start);
      const to = Date.parse(item.end);
      return start <= from && from < to && to <= start + DAY_MS;
    }) ?? true;
  }, {
    path: ["items"],
    message: "区間の開始と終了を日記の日付の04:00から翌04:00までに収めてください（日本時間）",
  })
  .refine(({ date, dayDigest }) => {
    const start = Date.parse(date + "T04:00:00+09:00");
    return dayDigest?.entries.every((entry) => {
      const from = Date.parse(entry.start);
      return start <= from && from < start + DAY_MS;
    }) ?? true;
  }, {
    path: ["dayDigest"],
    message: "出来事の開始を日記の日付の04:00から翌04:00までに収めてください（日本時間）",
  });
