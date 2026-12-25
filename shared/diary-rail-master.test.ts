import { expect, test } from "bun:test";
import { diaryTransitSchema } from "./diary";
import { diaryRailStations } from "./diary-rail-master";
import { serviceOrderedStations } from "./service-master";

// C2 (subtask 2669) + item18 sub4125: diary-only jr-musashino
// stations complete 北府中〜東松戸 in operator order. The ledger
// master is untouched.
test("jr-musashino diary stations complete 北府中〜東松戸 in operator order", () => {
  const stations = diaryRailStations("jr-musashino");
  expect(stations.map(station => station.name)).toEqual([
    "府中本町", "北府中", "西国分寺", "新小平", "新秋津", "東所沢",
    "新座", "北朝霞", "西浦和", "武蔵浦和", "南浦和", "東浦和",
    "東川口", "南越谷", "越谷レイクタウン", "吉川", "吉川美南",
    "新三郷", "三郷", "南流山", "新松戸", "新八柱", "東松戸", "西船橋",
  ]);
  // N02-25 ids and coordinates (scripts/data/n02-2025-stations.json);
  // 西浦和 matches the jr-musashino-omiya endpoint in the ledger
  // master, and 南流山 shares the tsukuba-express node (003024).
  expect(stations.find(station => station.name === "西国分寺"))
    .toEqual({ id: "003611", name: "西国分寺", lng: 139.46588, lat: 35.69982 });
  expect(stations.find(station => station.name === "西浦和"))
    .toEqual({ id: "003014", name: "西浦和", lng: 139.62777, lat: 35.84419 });
  expect(stations.find(station => station.name === "南流山"))
    .toEqual({ id: "003024", name: "南流山", lng: 139.90351, lat: 35.83814 });
  expect(stations.find(station => station.name === "新八柱"))
    .toEqual({ id: "003106", name: "新八柱", lng: 139.93856, lat: 35.79129 });
  expect(diaryRailStations("tsukuba-express")
    .find(station => station.name === "南流山")?.id).toBe("003024");
  // The ride ledger keeps its five stations.
  expect(serviceOrderedStations("jr-musashino").map(station => station.name))
    .toEqual(["府中本町", "北府中", "南浦和", "東松戸", "西船橋"]);
});

// Item18 sub4125: diary-only keio stations complete 新宿〜府中 in
// operator order, so 明大前〜府中 routes as 京王線. The ledger
// master is untouched.
test("keio diary stations complete 新宿〜府中 in operator order", () => {
  const stations = diaryRailStations("keio");
  expect(stations.map(station => station.name)).toEqual([
    "新宿", "笹塚", "代田橋", "明大前", "下高井戸", "桜上水",
    "上北沢", "八幡山", "芦花公園", "千歳烏山", "仙川", "つつじヶ丘",
    "柴崎", "国領", "布田", "調布", "西調布", "飛田給", "武蔵野台",
    "多磨霊園", "東府中", "府中", "聖蹟桜ヶ丘", "京王八王子",
  ]);
  expect(stations.find(station => station.name === "明大前"))
    .toEqual({ id: "003846", name: "明大前", lng: 139.65046, lat: 35.66872 });
  // 笹塚 shares the keio-new-line node (N02 writes 笹塚, 003806).
  expect(stations.find(station => station.name === "笹塚")?.id).toBe("003806");
  expect(diaryRailStations("keio-new-line")
    .find(station => station.name === "笹塚")?.id).toBe("003806");
  // The ride ledger keeps its five stations.
  expect(serviceOrderedStations("keio").map(station => station.name))
    .toEqual(["新宿", "調布", "府中", "聖蹟桜ヶ丘", "京王八王子"]);
});

test("jr-musashino and keio legs through the diary stations pass diaryTransitSchema", () => {
  const musashino = diaryTransitSchema.safeParse({
    version: 1, confidence: "inferred", basis: "words", sources: [],
    legs: [{
      line: "JR武蔵野線", lineId: "jr-musashino",
      from: "北府中", to: "南流山",
      via: ["西国分寺", "新小平", "新秋津", "東所沢", "新座", "北朝霞",
        "西浦和", "武蔵浦和", "南浦和", "東浦和", "東川口", "南越谷",
        "越谷レイクタウン", "吉川", "吉川美南", "新三郷", "三郷"],
      confidence: "inferred",
    }],
  });
  expect(musashino.success).toBe(true);
  const keio = diaryTransitSchema.safeParse({
    version: 1, confidence: "inferred", basis: "words", sources: [],
    legs: [{
      line: "京王線", lineId: "keio",
      from: "明大前", to: "府中",
      via: ["下高井戸", "桜上水", "上北沢", "八幡山", "芦花公園",
        "千歳烏山", "仙川", "つつじヶ丘", "柴崎", "国領", "布田",
        "調布", "西調布", "飛田給", "武蔵野台", "多磨霊園", "東府中"],
      confidence: "inferred",
    }],
  });
  expect(keio.success).toBe(true);
});

import { DIARY_RAIL_SERVICES, diaryNamedStationPoint, N02_SUFFIX_GUARD_NAMES } from "./diary-rail-master";
import n02Stations from "../scripts/data/n02-2025-stations.json";

test("suffix guard set matches the N02 names ending in a diary-master name", () => {
  const master = [...new Set(DIARY_RAIL_SERVICES.flatMap(service =>
    diaryRailStations(service.id).map(station => station.name)))];
  const guard = [...new Set(n02Stations.map(station => station.name))]
    .filter(name => master.some(m => name.length > m.length && name.endsWith(m)))
    .sort();
  expect([...N02_SUFFIX_GUARD_NAMES].sort()).toEqual(guard);
});

test("a longer N02 station name does not resolve as its suffix master station", () => {
  // 中目黒 is not in the diary master; it must not become 目黒.
  expect(diaryNamedStationPoint("中目黒駅")).toBeUndefined();
  expect(diaryNamedStationPoint("目黒駅")).toBeDefined();
  // Full names present in the master still resolve.
  expect(diaryNamedStationPoint("新八柱駅")).toEqual([139.93856, 35.79129]);
  expect(diaryNamedStationPoint("東松戸駅")).toBeDefined();
  expect(diaryNamedStationPoint("八柱駅")).toBeDefined();
  // 三郷 joined the master (sub4125); 新三郷 and 越中三郷 must
  // not collapse into it, and 新三郷 itself resolves.
  expect(diaryNamedStationPoint("新三郷駅")).toEqual([139.86953, 35.85839]);
  expect(diaryNamedStationPoint("三郷駅")).toEqual([139.88684, 35.84484]);
  expect(diaryNamedStationPoint("越中三郷駅")).toBeUndefined();
  expect(diaryNamedStationPoint("明大前駅")).toEqual([139.65046, 35.66872]);
});

// Item18 sub5436: diary-only rinkai stations complete 新木場〜大崎
// in operator order, so 大崎⇔東雲 routes as りんかい線 instead of
// falling back to mode=unknown. The ledger master is untouched.
test("rinkai diary stations complete 新木場〜大崎 in operator order", () => {
  const stations = diaryRailStations("rinkai");
  expect(stations.map(station => station.name)).toEqual([
    "新木場", "東雲", "国際展示場", "東京テレポート",
    "天王洲アイル", "品川シーサイド", "大井町", "大崎",
  ]);
  // N02-25 ids and coordinates (scripts/data/n02-2025-stations.json,
  // 臨海副都心線|東京臨海高速鉄道).
  expect(stations.find(station => station.name === "東雲"))
    .toEqual({ id: "004034", name: "東雲", lng: 139.80416, lat: 35.64082 });
  expect(stations.find(station => station.name === "国際展示場"))
    .toEqual({ id: "004065", name: "国際展示場", lng: 139.7917, lat: 35.63441 });
  expect(stations.find(station => station.name === "天王洲アイル"))
    .toEqual({ id: "004123", name: "天王洲アイル", lng: 139.75089, lat: 35.62179 });
  expect(stations.find(station => station.name === "大井町"))
    .toEqual({ id: "004197", name: "大井町", lng: 139.73446, lat: 35.60739 });
  // The ride ledger keeps its three stations.
  expect(serviceOrderedStations("rinkai").map(station => station.name))
    .toEqual(["新木場", "品川シーサイド", "大崎"]);
  const rinkai = diaryTransitSchema.safeParse({
    version: 1, confidence: "inferred", basis: "words", sources: [],
    legs: [{
      line: "りんかい線", lineId: "rinkai",
      from: "東雲", to: "大崎",
      via: ["国際展示場", "東京テレポート", "天王洲アイル",
        "品川シーサイド", "大井町"],
      confidence: "inferred",
    }],
  });
  expect(rinkai.success).toBe(true);
});
