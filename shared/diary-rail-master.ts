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

// Diary-only Musashino Line stations (C2, subtask 2669; completed
// 北府中〜東松戸 in item18 sub4125): every intermediate station
// between 北府中 and 東松戸, in the operator's station order
// 府中本町→北府中→西国分寺→新小平→新秋津→東所沢→新座→北朝霞→
// 西浦和→武蔵浦和→南浦和→東浦和→東川口→南越谷→越谷レイクタウン→
// 吉川→吉川美南→新三郷→三郷→南流山→新松戸→新八柱→東松戸→…→
// 西船橋 (JR East lists the line's stations in that order,
// reversed, in its 2023 press release:
// https://www.jreast.co.jp/press/2023/omiya/20231026_o01.pdf ).
// Ids and coordinates are the N02-25 station points from
// scripts/data/n02-2025-stations.json （武蔵野線|東日本旅客鉄道）;
// 西浦和 matches the jr-musashino-omiya segment endpoint already
// in the ledger master, and 南流山 is the same N02 group code
// (003024) the tsukuba-express entry carries, so the two lines
// share one transfer node. Diary validation and map drawing
// only — the ride ledger's jr-musashino entry stays at its five
// stations. Split at 南浦和， the ledger station the diary order
// is spliced around below.
const musashinoBeforeMinamiUrawa = [
  { id: "003611", name: "西国分寺", lng: 139.46588, lat: 35.69982 },
  { id: "003385", name: "新小平", lng: 139.47051, lat: 35.73094 },
  { id: "003152", name: "新秋津", lng: 139.49376, lat: 35.77831 },
  { id: "003100", name: "東所沢", lng: 139.51454, lat: 35.79489 },
  { id: "003081", name: "新座", lng: 139.55623, lat: 35.80378 },
  { id: "003056", name: "北朝霞", lng: 139.58723, lat: 35.81547 },
  { id: "003014", name: "西浦和", lng: 139.62777, lat: 35.84419 },
  { id: "003006", name: "武蔵浦和", lng: 139.6474, lat: 35.84573 },
].map(diaryStation);
const musashinoAfterMinamiUrawa = [
  { id: "002980", name: "東浦和", lng: 139.70454, lat: 35.86406 },
  { id: "002956", name: "東川口", lng: 139.74378, lat: 35.87588 },
  { id: "002958", name: "南越谷", lng: 139.79136, lat: 35.87605 },
  { id: "002957", name: "越谷レイクタウン", lng: 139.82253, lat: 35.87611 },
  { id: "002955", name: "吉川", lng: 139.84318, lat: 35.87665 },
  { id: "002974", name: "吉川美南", lng: 139.85812, lat: 35.86809 },
  { id: "002990", name: "新三郷", lng: 139.86953, lat: 35.85839 },
  { id: "003010", name: "三郷", lng: 139.88684, lat: 35.84484 },
  { id: "003024", name: "南流山", lng: 139.90351, lat: 35.83814 },
  { id: "003045", name: "新松戸", lng: 139.92115, lat: 35.82546 },
  { id: "003106", name: "新八柱", lng: 139.93856, lat: 35.79129 },
].map(diaryStation);

// Diary-only Keio Line stations (item18 sub4125): every
// intermediate station between 新宿 and 府中， in the operator's
// station order 新宿→笹塚→代田橋→明大前→下高井戸→桜上水→
// 上北沢→八幡山→芦花公園→千歳烏山→仙川→つつじヶ丘→柴崎→国領→
// 布田→調布→西調布→飛田給→武蔵野台→多磨霊園→東府中→府中
// (station list: https://www.navitime.co.jp/railroad/00000274/%E4%BA%AC%E7%8E%8B%E7%B7%9A ).
// Ids and coordinates are the N02-25 station points from
// scripts/data/n02-2025-stations.json （京王線|京王電鉄）; N02
// writes 笹塚 as 笹塚 (003806), the ledger master's spelling is
// kept so the keio and keio-new-line entries share one node.
// Diary validation and map drawing only — the ride ledger's
// keio entry stays at its five stations. Split at 調布， the
// ledger station the diary order is spliced around below.
const keioBeforeChofu = [
  { id: "003806", name: "笹塚", lng: 139.66717, lat: 35.67366 },
  { id: "003830", name: "代田橋", lng: 139.6594, lat: 35.67108 },
  { id: "003846", name: "明大前", lng: 139.65046, lat: 35.66872 },
  { id: "003874", name: "下高井戸", lng: 139.64179, lat: 35.66599 },
  { id: "003862", name: "桜上水", lng: 139.63146, lat: 35.66764 },
  { id: "003849", name: "上北沢", lng: 139.62341, lat: 35.66885 },
  { id: "003836", name: "八幡山", lng: 139.61448, lat: 35.67007 },
  { id: "003832", name: "芦花公園", lng: 139.6084, lat: 35.67055 },
  { id: "003861", name: "千歳烏山", lng: 139.60037, lat: 35.66783 },
  { id: "003903", name: "仙川", lng: 139.58522, lat: 35.66237 },
  { id: "003933", name: "つつじヶ丘", lng: 139.57519, lat: 35.658 },
  { id: "003959", name: "柴崎", lng: 139.56662, lat: 35.65399 },
  { id: "003973", name: "国領", lng: 139.55843, lat: 35.65019 },
  { id: "003975", name: "布田", lng: 139.55172, lat: 35.64986 },
].map(diaryStation);
const keioAfterChofu = [
  { id: "003937", name: "西調布", lng: 139.52951, lat: 35.65732 },
  { id: "003916", name: "飛田給", lng: 139.52366, lat: 35.65998 },
  { id: "003891", name: "武蔵野台", lng: 139.5113, lat: 35.66414 },
  { id: "003871", name: "多磨霊園", lng: 139.50212, lat: 35.66636 },
  { id: "003850", name: "東府中", lng: 139.4954, lat: 35.66877 },
].map(diaryStation);

// Diary-only Rinkai Line stations (item18 sub5436): every
// intermediate station between 新木場 and 大崎, in the operator's
// station order 新木場→東雲→国際展示場→東京テレポート→
// 天王洲アイル→品川シーサイド→大井町→大崎
// (https://www.twr.co.jp/route/tabid/102/Default.aspx ).
// Ids and coordinates are the N02-25 station points from
// scripts/data/n02-2025-stations.json （臨海副都心線|
// 東京臨海高速鉄道）; 天王洲アイル (004123) and 大井町 (004197)
// carry the same N02 group codes on the 東京モノレール羽田空港線
// and 東海道線／大井町線, so the lines share one transfer node
// each. Diary validation and map drawing only — the ride
// ledger's rinkai entry stays at its three stations. Split at
// 品川シーサイド, the ledger station the diary order is spliced
// around below （東京テレポート was already spliced there).
const rinkaiBeforeSeaside = [
  { id: "004034", name: "東雲", lng: 139.80416, lat: 35.64082 },
  { id: "004065", name: "国際展示場", lng: 139.7917, lat: 35.63441 },
].map(diaryStation);
const rinkaiAfterTeleport = [
  { id: "004123", name: "天王洲アイル", lng: 139.75089, lat: 35.62179 },
].map(diaryStation);
const rinkaiAfterSeaside = [
  { id: "004197", name: "大井町", lng: 139.73446, lat: 35.60739 },
].map(diaryStation);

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
    if(station.name==="北府中") return [station,...musashinoBeforeMinamiUrawa];
    if(station.name==="南浦和") return [station,...musashinoAfterMinamiUrawa];
    return [station];
  });
  if(serviceId==="keio") return ordered.flatMap(station=>{
    if(station.name==="新宿") return [station,...keioBeforeChofu];
    if(station.name==="調布") return [station,...keioAfterChofu];
    return [station];
  });
  // The bundled order runs from 新木場 toward 大崎.
  // https://www.twr.co.jp/route/tabid/102/Default.aspx
  if(serviceId==="rinkai") return ordered.flatMap(station=>{
    if(station.name==="新木場") return [station,...rinkaiBeforeSeaside];
    if(station.name==="品川シーサイド") return [teleport,...rinkaiAfterTeleport,station,...rinkaiAfterSeaside];
    return [station];
  });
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
  "信濃国分寺", "信濃大町", "備前原", "峰吉川", "北初富", "北品川", "北大宮",
  "北大町", "北府中", "北春日部", "北松戸", "北柏", "北池袋", "北習志野",
  "北赤羽", "千林大宮", "千歳船橋", "南大町", "南守谷", "南新宿", "南柏",
  "南船橋", "和泉大宮", "和泉府中", "四条大宮", "大佐倉", "常陸大宮",
  "新八柱", "新三郷", "新千葉", "新大宮", "新守谷", "新松戸", "新柏", "新柴又",
  "新習志野", "新船橋", "本千葉",
  "本川越", "本銚子", "東千葉", "東大宮", "東大崎", "東府中", "東新宿",
  "東松戸", "東池袋", "東船橋", "玉柏", "田園調布", "筑前前原", "美作大崎",
  "西千葉", "西国分寺", "西大宮", "西大崎", "西川越", "西新宿", "西武新宿",
  "西武立川", "西白井", "西立川", "西船橋", "西調布", "讃岐府中",
  "越中三郷", "越前大宮", "阿波大宮", "高座渋谷",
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
