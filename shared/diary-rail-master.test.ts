import { expect, test } from "bun:test";
import { diaryTransitSchema } from "./diary";
import { diaryRailStations } from "./diary-rail-master";
import { serviceOrderedStations } from "./service-master";

// C2 (subtask 2669): diary-only jr-musashino extension with the three
// stations real diary legs have needed. The ledger master is untouched.
test("jr-musashino diary stations insert 新八柱・西浦和・西国分寺 in operator order", () => {
  const stations = diaryRailStations("jr-musashino");
  expect(stations.map(station => station.name)).toEqual([
    "府中本町", "北府中", "西国分寺", "西浦和",
    "南浦和", "新八柱", "東松戸", "西船橋",
  ]);
  // N02-25 ids and coordinates (scripts/data/n02-2025-stations.json);
  // 西浦和 matches the jr-musashino-omiya endpoint in the ledger master.
  expect(stations.find(station => station.name === "西国分寺"))
    .toEqual({ id: "003611", name: "西国分寺", lng: 139.46588, lat: 35.69982 });
  expect(stations.find(station => station.name === "西浦和"))
    .toEqual({ id: "003014", name: "西浦和", lng: 139.62777, lat: 35.84419 });
  expect(stations.find(station => station.name === "新八柱"))
    .toEqual({ id: "003106", name: "新八柱", lng: 139.93856, lat: 35.79129 });
  // The ride ledger keeps its five stations.
  expect(serviceOrderedStations("jr-musashino").map(station => station.name))
    .toEqual(["府中本町", "北府中", "南浦和", "東松戸", "西船橋"]);
});

test("a jr-musashino leg through the three diary stations passes diaryTransitSchema", () => {
  const parsed = diaryTransitSchema.safeParse({
    version: 1, confidence: "inferred", basis: "geo-time", sources: [],
    legs: [{
      line: "JR武蔵野線", lineId: "jr-musashino",
      from: "新八柱", to: "北府中",
      via: ["南浦和", "西浦和", "西国分寺"],
      confidence: "inferred",
    }],
  });
  expect(parsed.success).toBe(true);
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
});
