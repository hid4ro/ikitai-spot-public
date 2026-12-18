import { createClient } from "@libsql/client";
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/libsql";
import { readdir } from "node:fs/promises";
import type { DiaryDayDigest, DiaryMove } from "../../shared/diary";
import { Actions } from "./actions";
import * as schema from "./schema";

type ActionContext = Parameters<typeof Actions.saveDiary.handler>[0];
const diary = { date: "2026-01-10", markdown: "# 日記\n- 移動" };
const ride: DiaryMove = {
  kind: "move", start: "2026-01-09T23:00:00Z", end: "2026-01-09T23:20:00Z",
  distanceKm: 12, mode: "bike", modeSource: "estimate", path: [[139, 35], [139.1, 35.1]],
};

const train: DiaryMove = {
  ...ride, start: "2026-01-10T00:00:00Z", end: "2026-01-10T00:20:00Z",
  mode: "train", modeSource: "rail", transit: {
    legs: [{ line: "京王線", lineId: "keio", from: "府中", to: "調布", via: [], confidence: "confirmed" }],
    confidence: "confirmed", basis: "ledger", sources: [{ kind: "ledger", at: "2026-01-10T00:10:00Z" }],
    version: 1,
  },
};

// Fabricated digest for the dayDigest tests below; the entry start sits
// inside diary.date's 04:00-to-next-04:00 JST window.
const sampleDigest: DiaryDayDigest = {
  entries: [{
    source: "chat", start: "2026-01-10T10:00:00+09:00",
    title: "作り物の出来事", summary: "試験用の作り物の文です。",
    topics: ["試験"], with: [],
  }],
  countsBySource: { chat: 1 },
};

// Fresh in-memory database with every migration applied, plus an owner
// context, mirroring the setup of the upsert test below.
async function diaryTestContext() {
  const client = createClient({ url: ":memory:" });
  const directory = new URL("../../drizzle/", import.meta.url);
  for (const file of (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort()) {
    await client.executeMultiple(await Bun.file(new URL(file, directory)).text());
  }
  const db = drizzle(client, { schema });
  const ctx = { db: () => db, viewer: { isOwner: true }, invalidateQueries() {} } as unknown as ActionContext;
  return { client, ctx };
}

test("the day is upserted and a Markdown-only retry preserves transport data", async () => {
  const client = createClient({ url: ":memory:" });
  try {
    const directory = new URL("../../drizzle/", import.meta.url);
    for (const file of (await readdir(directory)).filter((name) => name.endsWith(".sql")).sort()) {
      await client.executeMultiple(await Bun.file(new URL(file, directory)).text());
    }
    const db = drizzle(client, { schema });
    const ctx = { db: () => db, viewer: { isOwner: true }, invalidateQueries() {} } as unknown as ActionContext;
    await Actions.saveDiary.handler(ctx, Actions.saveDiary.request.parse(diary));
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry?.items).toEqual([]);

    const enriched = Actions.saveDiary.request.parse({ ...diary, items: [ride, train] });
    await Promise.all([Actions.saveDiary.handler(ctx, enriched), Actions.saveDiary.handler(ctx, enriched)]);
    const revised = { ...diary, markdown: diary.markdown + "\n- 帰宅" };
    await Actions.saveDiary.handler(ctx, revised);
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry).toMatchObject({
      ...revised, items: [ride, train],
    });
    await Actions.saveDiary.handler(ctx, { date: "2026-01-11", status: "failed", markdown: "" });
    expect(await Actions.listDiaryDays.handler(ctx, {})).toEqual({ days: [
      { date: "2026-01-11", status: "failed", modeMinutes: {} },
      { date: diary.date, status: "ok", modeMinutes: { bike: 20, train: 20 } },
    ] });
    expect(await Actions.listDiaryDays.handler(ctx, { through: "2026-02-10" })).toEqual({ days: [] });
  } finally {
    client.close();
  }
});

test("a guest or missing viewer cannot read or write diary data", async () => {
  for (const viewer of [undefined, { isOwner: false }]) {
    const ctx = { viewer, db() { throw new Error("unauthorized DB access"); } } as unknown as ActionContext;
    expect(await Actions.listDiaryDays.handler(ctx, {})).toEqual({ days: null });
    expect(await Actions.getDiary.handler(ctx, { date: diary.date })).toEqual({ entry: null });
    await expect(Actions.saveDiary.handler(ctx, diary)).rejects.toThrow("オーナー");
  }
});

test("day validation includes the following morning until 04:00 JST", () => {
  const request = Actions.saveDiary.request;
  expect(request.safeParse({ ...diary, items: [ride] }).success).toBe(true);
  expect(request.safeParse({ ...diary, date: "2026-01-09", items: [ride] }).success).toBe(false);
  expect(request.safeParse({ ...diary, date: "2026-02-30" }).success).toBe(false);
  const afterMidnight = { ...ride, start: "2026-01-11T03:15:00+09:00", end: "2026-01-11T03:40:00+09:00" };
  const nextDay = { ...afterMidnight, start: "2026-01-11T04:00:00+09:00", end: "2026-01-11T04:10:00+09:00" };
  expect(request.safeParse({ ...diary, items: [afterMidnight] }).success).toBe(true);
  expect(request.safeParse({ ...diary, items: [nextDay] }).success).toBe(false);
});

// The dayDigest save contract rests on omitted (= keep the stored value)
// staying distinct from an explicit null (= clear it) through the request
// schema: the entry schema defaults dayDigest to null, and saveDiarySchema
// overrides that with .extend so an omission parses as undefined. Every
// save below goes through request.parse, as the real import path does, so
// a Zod change that lets the inner default win again fails here instead
// of silently erasing stored digests on Markdown-only re-imports.

test("a Markdown-only re-import keeps the stored dayDigest", async () => {
  const { client, ctx } = await diaryTestContext();
  try {
    await Actions.saveDiary.handler(ctx, Actions.saveDiary.request.parse({ ...diary, dayDigest: sampleDigest }));
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry?.dayDigest).toEqual(sampleDigest);

    const markdownOnly = Actions.saveDiary.request.parse({ ...diary, markdown: diary.markdown + "\n- 追記" });
    expect(markdownOnly.dayDigest).toBeUndefined();
    await Actions.saveDiary.handler(ctx, markdownOnly);
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry?.dayDigest).toEqual(sampleDigest);
  } finally {
    client.close();
  }
});

test("a notification digest entry keeps its optional place", async () => {
  const { client, ctx } = await diaryTestContext();
  try {
    const notificationDigest: DiaryDayDigest = {
      entries: [{
        source: "notification", start: "2026-01-10T12:00:00+09:00",
        title: "作り物の通知", summary: "試験用の作り物の文です。",
        topics: ["試験"], with: [], place: "作り物の店",
      }],
      countsBySource: { notification: 1 },
    };
    await Actions.saveDiary.handler(ctx, Actions.saveDiary.request.parse({ ...diary, dayDigest: notificationDigest }));
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry?.dayDigest).toEqual(notificationDigest);

    const tooLongPlace = {
      ...notificationDigest,
      entries: [{ ...notificationDigest.entries[0], place: "あ".repeat(81) }],
    };
    expect(Actions.saveDiary.request.safeParse({ ...diary, dayDigest: tooLongPlace }).success).toBe(false);
    // Entries recorded before place existed (sampleDigest) still parse.
    expect(Actions.saveDiary.request.safeParse({ ...diary, dayDigest: sampleDigest }).success).toBe(true);
  } finally {
    client.close();
  }
});

test("an explicit dayDigest: null clears the stored dayDigest", async () => {
  const { client, ctx } = await diaryTestContext();
  try {
    await Actions.saveDiary.handler(ctx, Actions.saveDiary.request.parse({ ...diary, dayDigest: sampleDigest }));
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry?.dayDigest).toEqual(sampleDigest);

    const clearing = Actions.saveDiary.request.parse({ ...diary, dayDigest: null });
    expect(clearing.dayDigest).toBeNull();
    await Actions.saveDiary.handler(ctx, clearing);
    expect((await Actions.getDiary.handler(ctx, { date: diary.date })).entry?.dayDigest).toBeNull();
    const stored = await client.execute({
      sql: "SELECT day_digest FROM diary_entries WHERE date = ?",
      args: [diary.date],
    });
    expect(stored.rows[0]?.day_digest).toBeNull();
  } finally {
    client.close();
  }
});

test("a row recorded before the day_digest column reads back with dayDigest: null", async () => {
  const { client, ctx } = await diaryTestContext();
  try {
    // A pre-column row has day_digest NULL and relies on the column
    // defaults for the rest, exactly as rows written before migration
    // 0018 look after it runs.
    await client.execute({
      sql: "INSERT INTO diary_entries (date, status, markdown, day_digest) VALUES (?, 'ok', ?, NULL)",
      args: [diary.date, diary.markdown],
    });
    const entry = (await Actions.getDiary.handler(ctx, { date: diary.date })).entry;
    expect(entry).not.toBeNull();
    expect(entry?.dayDigest).toBeNull();
  } finally {
    client.close();
  }
});

test("dayDigest entry starts must fall in the 04:00-to-next-04:00 JST window", () => {
  const request = Actions.saveDiary.request;
  const withStart = (start: string) => ({
    ...diary,
    dayDigest: {
      entries: [{
        source: "chat" as const, start,
        title: "作り物の出来事", summary: "試験用の作り物の文です。",
        topics: ["試験"], with: [],
      }],
      countsBySource: { chat: 1 },
    },
  });
  // diary.date is 2026-01-10, so the window is 2026-01-10T04:00+09:00
  // inclusive to 2026-01-11T04:00+09:00 exclusive.
  for (const start of ["2026-01-10T03:59:00+09:00", "2026-01-11T04:00:00+09:00"]) {
    const result = request.safeParse(withStart(start));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path[0] === "dayDigest")).toBe(true);
    }
  }
  for (const start of ["2026-01-10T04:00:00+09:00", "2026-01-11T03:59:00+09:00"]) {
    expect(request.safeParse(withStart(start)).success).toBe(true);
  }
});

test("a failed day reads back with dayDigest: null even when one is stored", async () => {
  const { client, ctx } = await diaryTestContext();
  try {
    await Actions.saveDiary.handler(ctx, Actions.saveDiary.request.parse({
      date: diary.date, status: "failed", markdown: "", dayDigest: sampleDigest,
    }));
    const stored = await client.execute({
      sql: "SELECT day_digest FROM diary_entries WHERE date = ?",
      args: [diary.date],
    });
    expect(stored.rows[0]?.day_digest).not.toBeNull();
    const entry = (await Actions.getDiary.handler(ctx, { date: diary.date })).entry;
    expect(entry?.status).toBe("failed");
    expect(entry?.dayDigest).toBeNull();
  } finally {
    client.close();
  }
});

test("an inferred item and restored coverage survive the save round-trip", async () => {
  const { client, ctx } = await diaryTestContext();
  try {
    const inferred: DiaryMove = {
      kind: "move", start: "2026-01-10T07:29:00+09:00", end: "2026-01-10T08:29:00+09:00",
      mode: "train", modeSource: "rail", distanceKm: null, path: [],
      basis: {
        kind: "inferred", estimated: true, confidence: "high", timeKind: "reported",
        inferredId: "inf-0123456789abcdef",
        sources: [{ kind: "notification", at: "2026-01-10T07:29:00+09:00", ref: "fixture" }],
      },
      transit: {
        legs: [{ line: "京王線", lineId: "keio", from: "府中", to: "新宿", via: [], confidence: "inferred" }],
        confidence: "inferred", basis: "words",
        sources: [{ kind: "notification", at: "2026-01-10T07:29:00+09:00", ref: "fixture" }],
        version: 1,
      },
    };
    const coverage = { fixes: 0, coveredMin: 0, gapMin: 1440, restoredMin: 60 };
    await Actions.saveDiary.handler(ctx, Actions.saveDiary.request.parse({
      ...diary, items: [inferred], coverage,
    }));
    const entry = (await Actions.getDiary.handler(ctx, { date: diary.date })).entry;
    expect(entry?.items).toEqual([inferred]);
    expect(entry?.coverage).toEqual(coverage);
    /* An inferred move carrying a fabricated distance is refused. */
    expect(Actions.saveDiary.request.safeParse({
      ...diary, items: [{ ...inferred, distanceKm: 20 }],
    }).success).toBe(false);
  } finally {
    client.close();
  }
});
