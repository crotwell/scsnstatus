import * as sp from 'seisplotjs';
import {Duration, DateTime, Interval} from 'luxon';
import {calcHost} from './util';
import {secret_key} from './secrets';

//export const DEFAULT_HOST = "eeyore.seis.sc.edu"
export const DEFAULT_HOST = calcHost();


export interface DataSOHType {
  station: string;
  time: DateTime;
}

export interface CellSOH extends DataSOHType {
  [index: string]: string|number|DateTime;
  byterate: number;
  rssi: number;
  rsrq: number;
  rsrp: number;
  boardTemperature: number;
  netChannel: number;
  cellularBytesSent: number;
  cellularBytesRecvd: number;
  sinr: number;
  powerIn: number;
}

export interface PercentCharge {
    id: string,
    name: string,
    address: string,
    percentCharge: number,
    [index: string]: string|number
}
export interface KilovaultSOC extends DataSOHType {
  [index: string]: string|number|DateTime|Array<{[index: string]: string|number}>;
  soc: Array<PercentCharge>;
}
/*

{"time": "2026-04-08T16:03:10.451380+00:00",
"station": "PAULI", "soc": [
{"voltage": 13.59,
"current": 2.613,
"battery_level": 99,
"battery_health": 100,
"cycle_charge": 384.0,
"design_capacity": 320,
"cycles": 0,
"balancer": 0,
"heater": true,
"problem_code": 0,
"cell_voltages": [3.396, 3.405, 3.394, 3.395],
"temp_values": [16.0, 16.0, 0.0],
"delta_voltage": 0.011,
"cell_count": 4,
"cycle_capacity": 5218.56,
"power": 35.511,
"battery_charging": true,
"temperature": 10.667,
"problem": false,
"id": "L-12320BNN130-B01062",
"percentCharge": 99.2}
]}
 */

export interface BatteryStat {
    id: string,
    name: string,
    address: string,
    voltage: number,
    current: number,
    battery_level: number,
    battery_health: number,
    cycle_charge: number,
    design_capacity: number,
    cycles: number,
    balancer: number,
    heater: boolean,
    problem_code: number,
    cell_voltages: Array<number>,
    temp_values: Array<number>,
    delta_voltage: number,
    cell_count: number,
    power: number,
    battery_charging: boolean,
    temperature: number,
    problem: boolean,
    percentCharge: number,
    [index: string]: string|number
}

export interface BatterySOC extends DataSOHType {
  [index: string]: string|number|DateTime|Array<{[index: string]: string|number}>;
  soc: Array<BatteryStat>;
}

export interface KilovaultSOC extends DataSOHType {
  [index: string]: string|number|DateTime|Array<{[index: string]: string|number}>;
  soc: Array<PercentCharge>;
}

export interface LatencyVoltage extends DataSOHType {
  volt: number,
  eeyore: number,
  thecloud: number,
  iris: number
}

export interface DiskUsage {
  free: number,
  used: number,
  total: number,
  percentused: number,
  human: string,
  hostname: string,
  path: string
}

export interface ComputerStat extends DataSOHType {
  station: string,
  temp: number,
  du: Array<DiskUsage>
}

export function loadCellStats(stationList: Array<string>, interval: Interval): Promise<Array<CellSOH>> {
  const chan = "CEL";
  const sidChan = "U_CEL_";
  return Promise.all([loadStats(stationList, chan, interval),
        loadStats(stationList, sidChan, interval)])
    .then(plist => {
      let out: Array<CellSOH> = []
      for (const p of plist) {
        out = out.concat(p);
      }
      return out;
    })
    .then(jsonTextList => {
      console.log(`got ${jsonTextList.length} json objs`)
      const allStats = jsonTextList.filter(line => line.length > 2).map(line => {
            let statObj = json_fix_types(JSON.parse(line));
            return statObj;
      });
      return preprocess_stats(allStats.filter(x=> !!x));
    });
}

const cellvoltTable = [
  [-20, 1.5], // fake values below 0, just extend linear trend
  [0, 2.5],
  [10, 3.0],
  [20, 3.20],
  [30, 3.22],
  [40, 3.25],
  [50, 3.26],
  [60, 3.27],
  [70, 3.30],
  [80, 3.32],
  [90, 3.35],
  [100, 3.40],
  [120, 3.50], // fake values above 100, just extend linear trend
];

/**
 * Convert individual cell volatages to overall percent charge. Note this is
 * likely to be wrong, underestimation, due to load from station,
 * or overestimation due to charging in progress.
 *
 * @param  v  voltage of individual cell in battery, 2.5-3.4v
 * @return percent state of charge for cell, 0-100%
 */
function lifepo4_v2soc(v: number): number {
  let prevCellv = cellvoltTable[0];
  for (const cellv of cellvoltTable) {
    if (v <= cellv[1]) {
      let soc = (cellv[0]-prevCellv[0])*(v-prevCellv[1])/(cellv[1]-prevCellv[1])+prevCellv[0];
      return soc;
    }
    prevCellv = cellv;
  }
  return 100;
}

export function loadKilovaultStats(stationList: Array<string>, interval: Interval): Promise<Array<KilovaultSOC>> {
  const chan = "KVSOC";
  const sidChan = "W_KV_SOC";
  const sidBatteryChan = "W_BAT_SOC";
  return Promise.all([loadStats(stationList, chan, interval),
        loadStats(stationList, sidChan, interval),
              loadStats(stationList, sidBatteryChan, interval)])
    .then(plist => {
      let out = []
      for (const p of plist) {
        out = out.concat(p);
      }
      return out;
    })
    .then(jsonTextList => {
      const allStats = jsonTextList.filter(line => line.length > 2).map(parseKVBatteryJsonline);
      return allStats.filter(x=> !!x);
    });
}


export function loadBatteryStats(stationList: Array<string>, interval: Interval): Promise<Array<BatterySOC>> {
  const sidBatteryChan = "W_BAT_SOC";
  return loadStats(stationList, sidBatteryChan, interval)
    .then(plist => {
      let out = []
      for (const p of plist) {
        out = out.concat(p);
      }
      return out;
    })
    .then(jsonTextList => {
      const allStats = jsonTextList.filter(line => line.length > 2).map(parseBatteryJsonline);
      return allStats.filter(x=> !!x);
    });
}

export function parseBatteryJsonline(line): BatterySOC {
  let statJson = JSON.parse(line);
  if ('station' in statJson === false) { throw new Error("No station in json object");}
  if ('time' in statJson === false) { throw new Error("No time in json object");}
  statJson.time = sp.util.isoToDateTime(statJson['time'] as string);
  statJson.soc.forEach( (s: any) => {
    s.percentCharge = parseFloat(s.percentCharge);
    if (s.current) {s.current = parseFloat(s.current);}
    if (s.voltage) {s.voltage = parseFloat(s.voltage);}
    if (s.cell_voltages) {
      // looks like aiobmsble
      let cellSoc = 0;
      s.cell_voltages.forEach((cv: number) => {cellSoc += lifepo4_v2soc(cv);});
      s.percentCharge = cellSoc/s.cell_voltages.length;
    }
  });
  statJson.soc = statJson.soc.filter((s: any) => s.percentCharge>0);
  return statJson as BatterySOC;
}


export function parseKVBatteryJsonline(line) {
  let statJson = JSON.parse(line);
  if ('station' in statJson === false) { throw new Error("No station in json object");}
  if ('time' in statJson === false) { throw new Error("No time in json object");}
  statJson.time = sp.util.isoToDateTime(statJson['time'] as string);
  statJson.soc.forEach( (s: any) => {
    s.percentCharge = parseFloat(s.percentCharge);
    if (s.current) {s.current = parseFloat(s.current);}
    if (s.voltage) {s.voltage = parseFloat(s.voltage);}
    if (s.cell_voltages) {
      // looks like aiobmsble
      let cellSoc = 0;
      s.cell_voltages.forEach((cv: number) => {cellSoc += lifepo4_v2soc(cv);});
      s.percentCharge = cellSoc/s.cell_voltages.length;
    } else {
      s.battery_level = s.percentCharge;
    }
  });
  statJson.soc = statJson.soc.filter((s: any) => s.percentCharge>0);
  return statJson as KilovaultSOC;
}

export class CellStatusService {

  relativeURL = `/${secret_key}/cell-stats/`;
  baseURL = `http://${DEFAULT_HOST}${this.relativeURL}`;
  cache = [];
  maxCacheLength = 100;

  queryCellStatus(station: string, year: number, dayofyear: number) {
    const today = DateTime.utc();
    if (year !== today.year || dayofyear !== today.ordinal) {
      // only look in cache if not "today" so we get updates
      // careful of int vs string with ===
      const yearStr = ""+year;
      let dayofyearStr = ""+dayofyear;
      if (dayofyearStr.length === 1) { dayofyearStr = `0${dayofyearStr}`;}
      if (dayofyearStr.length === 2) { dayofyearStr = `0${dayofyearStr}`;}
      let cachedValue = this.cache.find( cellStat => {
        return cellStat["dayofyear"] === dayofyearStr
          && cellStat["station"] === station && cellStat["year"] === yearStr;
      });
      if (cachedValue) {
        return Promise.resolve(cachedValue);
      }
    }
    let url = `https://${DEFAULT_HOST}${this.relativeURL}${year}/${dayofyear}/${station}.json`;
    return sp.util.doFetchWithTimeout(url, null, 10)
      .then(response => {
        if (!response.ok) {
          throw new Error(`Response status: ${response.status}`);
        }
        return response.json();
      }).then(json => {
        if (year !== today.year || dayofyear !== today.ordinal) {
          // only push non-today
          this.cache.push(json);
        }
        while (this.cache.length > this.maxCacheLength) {
          this.cache.shift();
        }
        return json;
      }).catch(error => {
        //console.log(error);
        //console.log("...returning valid but empty value.")
        return this.emptyCellStatus(station, year, dayofyear);
      });

  }

  emptyCellStatus(station: string, year: number, dayofyear: number) {
    return {
      "station": station,
      "dayofyear": dayofyear,
      "values": [],
      "year": year
    };
  }
}

export function parseLatency(jsonData: Any): Array<LatencyVoltage> {

  let dohList: Array<LatencyVoltage> = [];
  for (let v of jsonData["values"]) {
    const doh = {
      station: jsonData["station"],
      time: sp.util.isoToDateTime(v["time"]),
      volt: parseFloat(v["volt"]),
      eeyore: v["latency"]["eeyore"],
      thecloud: v["latency"]["thecloud"],
      iris: v["latency"]["iris"]
    };
    dohList.push(doh);
  }
  return dohList;
}

export const cellStatusService = new CellStatusService();

export function loadLatencyVoltage(stationList: Array<string>, interval: Interval): Promise<Array<LatencyVoltage>> {
  const promiseList = [];
  let dayToGet = interval.start;
  while (dayToGet.toMillis() <= interval.end.toMillis()) {
    dayToGet = dayToGet.plus({days: 1});
    stationList.forEach(station => {
      promiseList.push(cellStatusService.queryCellStatus(station, dayToGet.year, dayToGet.ordinal)
      .then( jsonData => {
        return parseLatency(jsonData);
      }));
    });
  }
  return Promise.all(promiseList)
  .then(listOfdohList => {
    let dohList: Array<LatencyVoltage> = [];
    for (let dayList of listOfdohList) {
      dohList = dohList.concat(dayList);
    }
    return dohList;
  });
}

export function loadComputerStat(stationList: Array<string>, interval: Interval): Promise<Array<ComputerStat>> {
  const chan = "DISK";
  const sidChan = "R_DSK_";
  const oldsidChan = "W_DSK_";
  return Promise.all([loadStats(stationList, chan, interval),
        loadStats(stationList, sidChan, interval),
        loadStats(stationList, oldsidChan, interval)])
    .then(plist => {
      let out = []
      for (const p of plist) {
        out = out.concat(p);
      }
      return out;
    })
    .then(jsonTextList => {
      console.log(`got ${jsonTextList.length} json objs`)
      const allStats = jsonTextList.filter(line => line.length > 2).map(line => {
        let statJson = JSON.parse(line);
        if ('station' in statJson === false) { throw new Error("No station in json object");}
        if ('time' in statJson === false) { throw new Error("No time in json object");}
        statJson.time = sp.util.isoToDateTime(statJson['time'] as string);
        statJson.temp = parseFloat(statJson['temp'] as string);
        statJson.du.forEach( (s: any) => {
          s.free = parseFloat(s.free);
          s.used = parseFloat(s.used);
          s.total = parseFloat(s.total);
          s.percentused = parseFloat(s.percentused);
        });
        return statJson as ComputerStat;
      });
      return allStats.filter(x=> !!x);
    });
}

export function loadStats(stationList: Array<string>, chan: string, interval: Interval, host=DEFAULT_HOST): Promise<Array<string>> {
  const net = "CO";
  const loc = "SH";
  const one_hour = Duration.fromObject({hours: 1});
  const protocol = sp.util.checkProtocol();
  let root = `${protocol}//${host}/`;
  let pattern = `${secret_key}/jsonl/%n/%s/%Y/%j/%n.%s.%l.%c.%Y.%j.%H.jsonl`;
  let msArchive = new sp.mseedarchive.MSeedArchive(root, pattern);
  let fdsn_pattern = `${secret_key}jsonl/FDSN\:%n/%s/%Y/%j/FDSN\:%n.%s.%l.%c.%Y.%j.%H.jsonl`;
  let fdsn_msArchive = new sp.mseedarchive.MSeedArchive(root, fdsn_pattern);
  let promiseList = [];
  for(const sta of stationList) {
    let time = interval.start;
    while (time <= interval.end) {
      const basePattern = msArchive.fillBasePattern(net, sta, loc, chan);
      const url = msArchive.rootUrl + "/" + msArchive.fillTimePattern(basePattern, time);
      promiseList.push(sp.util.doFetchWithTimeout(url).then(resp => {
        if (resp.ok) {
          return resp.text();
        } else {
          // try with FDSN: pattern
          const fdsn_basePattern = fdsn_msArchive.fillBasePattern(net, sta, loc, chan);
          const fdsn_url = fdsn_msArchive.rootUrl + "/" + fdsn_msArchive.fillTimePattern(fdsn_basePattern, time);
          console.log(`reload FDSN ${fdsn_url}`)
          return sp.util.doFetchWithTimeout(fdsn_url).then(resp => {
            if (resp.ok) {
              return resp.text();
            } else {
              return "";
            }
          });
        }
      }).catch(err => {
        // no data?
        console.log(`no data ${url}`)
        console.log(err)
        return "";
      }));
      time = time.plus(one_hour);
    }
  }
  return Promise.all(promiseList).then((listOfList: Array<string>) => {
    let all: Array<string> = [];
    for (let s of listOfList) {
      for (let l of s.trim().split('\n')) {
        if (l.length > 0) {
          all.push(l);
        }
      }
    }
    return all;
  }).then(allStats => {
    return allStats;
  });
}

export const mib_floats = [
  'sinr',
  'powerIn',
  'byterate',
];
export const mib_ints = [
  'rssi',
  'rsrq',
  'rsrp',
  'boardTemperature',
  'netChannel',
  'cellularBytesSent',
  'cellularBytesRecvd',
];
export const mib_strings = [
  'networkServiceType',
  'cellid',
  'cellBand',
  'networkState'
];

export function json_fix_types(json: any): CellSOH {
  if ('station' in json === false) { throw new Error("No station in json object");}
  if ('time' in json === false) { throw new Error("No time in json object");}
  const station = json['station'] as string;
  const time = sp.util.isoToDateTime(json['time'] as string);
  const out = {
    station: station,
    time: time,
    networkServiceType: json['networkServiceType'] as string,
    cellBand: json['cellBand'] as string,
    networkState: json['networkState'] as string,
    cellid: json['cellid'] as string,
    byterate: 0,
    sinr: parseFloat(json['sinr']),
    powerIn: parseFloat(json['powerIn']),
    rssi: parseInt(json['rssi']),
    rsrq: parseInt(json['rsrq']),
    rsrp: parseInt(json['rsrp']),
    boardTemperature: parseInt(json['boardTemprature']), // mispell in mib
    netChannel: parseInt(json['netChannel']),
    cellularBytesSent: parseInt(json['cellularBytesSent']),
    cellularBytesRecvd: parseInt(json['cellularBytesRecvd']),
  };
  return out;
}

export function preprocess_stats(allStats: Array<CellSOH>) {
  let prevMap = new Map();
  let sortStats = allStats.slice().sort((a, b) => b.time.toMillis() - a.time.toMillis());
  for (const stat of sortStats) {
    const prev = prevMap.get(stat.station);
    if (prev) {
      stat.byterate = (stat.cellularBytesSent - prev.cellularBytesSent)/
        (stat.time.diff(prev.time).toMillis()/1000 );
      if (stat.byterate < 0) {stat.byterate = 0;}
    } else {
      stat.byterate = 0;
    }
    prevMap.set(stat.station, stat);
  }
  return sortStats;
}
