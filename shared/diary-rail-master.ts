import { MIGRATED_RIDES, SERVICE_MASTER, serviceOrderedStations, stationRefById, type ServiceMasterEntry, type StationRef } from "./service-master";

// Route-only station keys use verified operator station numbers. They are
// never written to the ride ledger as N02 group codes. Coordinates are
// N02-25 station points from rail-gap-map's Tokyo extract.
// https://github.com/isshiki/rail-gap-map/blob/main/web/data/tokyo/stations.geojson
const ledgerStations = [
  ...SERVICE_MASTER.flatMap(service => serviceOrderedStations(service.id)),
  ...Object.values(MIGRATED_RIDES).flatMap(ride => [ride.from, ride.to]),
];

function diaryStation(station: StationRef): StationRef {
  const distance = (candidate: StationRef) =>
    Math.hypot((candidate.lng - station.lng) * 91_000, (candidate.lat - station.lat) * 111_195);
  return ledgerStations
    .filter((candidate): candidate is StationRef => Boolean(candidate && candidate.name === station.name))
    .filter(candidate => distance(candidate) <= 300)
    .sort((a, b) => a.id.localeCompare(b.id))[0] ?? station;
}

const harajuku: StationRef = diaryStation({ id:"diary:JY19",name:"原宿",lng:139.70269,lat:35.67132 });
const ebisu: StationRef = diaryStation({ id:"diary:JY21",name:"恵比寿",lng:139.70873,lat:35.64701 });
const gotanda: StationRef = diaryStation({ id:"diary:JY23",name:"五反田",lng:139.72404,lat:35.625 });
const teleport: StationRef = diaryStation({ id:"diary:R04",name:"東京テレポート",lng:139.77806,lat:35.62709 });
const shimbamba: StationRef = diaryStation({ id:"diary:KK03",name:"新馬場",lng:139.74151,lat:35.61658 });
const kitashinagawa: StationRef = diaryStation({ id:"diary:KK02",name:"北品川",lng:139.73928,lat:35.62244 });
const aomonoyokocho: StationRef = diaryStation({ id:"diary:KK04",name:"青物横丁",lng:139.74313,lat:35.60919 });
const shinagawa=stationRefById("004095")!;

// Only the verified local section of the Keikyu Main Line is connected here.
// https://www.keikyu.co.jp/ride/kakueki/KK03.html
const keikyu: ServiceMasterEntry = {
  id:"diary-keikyu-main",pathId:"diary-keikyu-main",displayName:"京急本線",ledgerNames:["京急本線"],
  operator:"京浜急行電鉄",segments:[{formalLineName:"本線",formalLineKey:"本線|京浜急行電鉄",
    from:shinagawa,to:aomonoyokocho}],
  blocks:[{id:"diary-keikyu-main/local",from:shinagawa,to:aomonoyokocho,stations:[kitashinagawa,shimbamba]}],
  sources:["https://www.keikyu.co.jp/ride/kakueki/KK03.html"],
  verifiedAt:null,verificationStatus:"draft",
};

// N02 北総線, in the operator's station order from 東松戸 (HS05).
// https://www.hokuso-railway.co.jp/railway/station/
const hokusoAfterHigashiMatsudo = [
  { id: "diary:HS06", name: "松飛台", lng: 139.95757, lat: 35.775333 },
  { id: "diary:HS07", name: "大町", lng: 139.97334, lat: 35.77515 },
  { id: "diary:HS08", name: "新鎌ヶ谷", lng: 139.998355, lat: 35.77961 },
  { id: "diary:HS09", name: "西白井", lng: 140.031745, lat: 35.78444 },
  { id: "diary:HS10", name: "白井", lng: 140.054075, lat: 35.78475 },
  { id: "diary:HS11", name: "小室", lng: 140.076063, lat: 35.787038 },
  { id: "diary:HS12", name: "千葉ニュータウン中央", lng: 140.116263, lat: 35.80022 },
].map(diaryStation);

// Diary-only Musashino Line stations (C2, subtask 2669): the three
// stations real diary legs have needed, in the operator's station
// order 府中本町→北府中→西国分寺→…→西浦和→武蔵浦和→南浦和→…→
// 新八柱→東松戸→…→西船橋 (JR East lists the line's stations in
// that order, reversed, in its 2023 press release:
// https://www.jreast.co.jp/press/2023/omiya/20231026_o01.pdf ).
// Ids and coordinates are the N02-25 station points from
// scripts/data/n02-2025-stations.json; 西浦和 matches the
// jr-musashino-omiya segment endpoint already in the ledger master.
// Diary validation and map drawing only — the ride ledger's
// jr-musashino entry stays at its five stations.
const musashinoDiaryStations = {
  nishiKokubunji: diaryStation({ id: "003611", name: "西国分寺", lng: 139.46588, lat: 35.69982 }),
  nishiUrawa: diaryStation({ id: "003014", name: "西浦和", lng: 139.62777, lat: 35.84419 }),
  shinYahashira: diaryStation({ id: "003106", name: "新八柱", lng: 139.93856, lat: 35.79129 }),
};

export const DIARY_RAIL_SERVICES: readonly ServiceMasterEntry[] = [...SERVICE_MASTER,keikyu];

export function diaryRailStations(serviceId: string): readonly StationRef[] {
  if(serviceId===keikyu.id) return [shinagawa,kitashinagawa,shimbamba,aomonoyokocho];
  const ordered=serviceOrderedStations(serviceId).map(diaryStation);
  if (serviceId === "hokuso") return ordered.flatMap(station =>
    station.name === "東松戸" ? [station, ...hokusoAfterHigashiMatsudo] : [station]);
  // https://www.jreast.co.jp/map/pdf/map_tokyo.pdf
  if(serviceId==="yamanote") return ordered.flatMap(station=>{
    if(station.name==="大崎") return [station,gotanda];
    if(station.name==="目黒") return [station,ebisu];
    if(station.name==="渋谷") return [station,harajuku];
    return [station];
  });
  if(serviceId==="jr-saikyo") return ordered.flatMap(station=>station.name==="大崎" ? [station,ebisu]:[station]);
  if(serviceId==="jr-musashino") return ordered.flatMap(station=>{
    if(station.name==="北府中") return [station,musashinoDiaryStations.nishiKokubunji];
    if(station.name==="南浦和") return [musashinoDiaryStations.nishiUrawa,station];
    if(station.name==="東松戸") return [musashinoDiaryStations.shinYahashira,station];
    return [station];
  });
  // The bundled order runs from 新木場 toward 大崎.
  // https://www.twr.co.jp/route/tabid/102/Default.aspx
  if(serviceId==="rinkai") return ordered.flatMap(station=>station.name==="品川シーサイド" ? [teleport,station]:[station]);
  return ordered;
}

// N02 station names that end with a diary-master station name but are
// longer (e.g. 中目黒 ends with 目黒). Suffix matching alone would
// misread those as the shorter master station, so a label ending in
// one of these names only counts when the master itself contains the
// full name (新八柱, 東松戸, …). Derived from
// scripts/data/n02-2025-stations.json against the diary master;
// diary-rail-master.test.ts recomputes the set and pins it.
export const N02_SUFFIX_GUARD_NAMES: readonly string[] = [
  "中目黒", "京丹後大宮", "京成佐倉", "京成千葉", "京成船橋", "伊予立川",
  "信濃国分寺", "信濃大町", "備前原", "北初富", "北品川", "北大宮",
  "北大町", "北府中", "北春日部", "北松戸", "北柏", "北池袋", "北習志野",
  "北赤羽", "千林大宮", "千歳船橋", "南大町", "南守谷", "南新宿", "南柏",
  "南船橋", "和泉大宮", "和泉府中", "四条大宮", "大佐倉", "常陸大宮",
  "新八柱", "新千葉", "新大宮", "新守谷", "新松戸", "新柏", "新柴又",
  "新習志野", "新船橋", "本千葉",
  "本川越", "本銚子", "東千葉", "東大宮", "東大崎", "東府中", "東新宿",
  "東松戸", "東池袋", "東船橋", "玉柏", "田園調布", "筑前前原", "美作大崎",
  "西千葉", "西国分寺", "西大宮", "西大崎", "西川越", "西新宿", "西武新宿",
  "西武立川", "西白井", "西立川", "西船橋", "西調布", "讃岐府中",
  "越前大宮", "阿波大宮", "高座渋谷",
];

// True when `text` ends with an N02 station name longer than the
// matched master name, i.e. the suffix match is really that longer
// station (中目黒駅 must not resolve as 目黒).
export function n02LongerStationNameEnds(text: string, matchedLength: number): boolean {
  return N02_SUFFIX_GUARD_NAMES.some(name =>
    name.length > matchedLength && text.endsWith(name));
}

export function diaryNamedStationPoint(label: string): [number, number] | undefined {
  const normalized = label.trim();
  const stations = DIARY_RAIL_SERVICES.flatMap(service => diaryRailStations(service.id))
    .filter(station => normalized.endsWith(station.name + "駅"));
  const longest = Math.max(0, ...stations.map(station => station.name.length));
  if (n02LongerStationNameEnds(normalized.slice(0, -1), longest)) return undefined;
  const matches = stations.filter(station => station.name.length === longest);
  const first = matches[0];
  if (first && matches.every(station =>
    Math.hypot(station.lng - first.lng, station.lat - first.lat) <= 0.003)) {
    return [first.lng, first.lat];
  }
}
