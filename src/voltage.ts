import './style.css'
import * as sp from 'seisplotjs';
import {loadLatencyVoltage} from './jsonl_loader';
import type {LatencyVoltage} from './jsonl_loader';
import {
  doPlot,
  createColors,
  createKeyCheckboxes,
  initTimeChooser,
  createStationCheckboxes,
  createUpdatingClock,
  timesort
} from './statpage'
import {loadActiveStations} from './util';

import { DateTime, Duration, Interval} from 'luxon';

import {createNavigation} from './navbar';

createNavigation();
const app = document.querySelector<HTMLDivElement>('#app')!

if (true) {
app.innerHTML = `
<h1>Voltage</h1>

<h3>South Carolina Seismic Network</h3>

<div id="scsnStations">
  <label class="sectionlabel" title="Stations within the South Carolina Seismic Network">Stations:</label>
</div>
<div id="times">
  <label class="sectionlabel">Time Range: </label>
  <sp-timerange duration="P7DT0M" prev-next="true"></sp-timerange>

  <label class="sectionlabel">Mouse: </label><span id="mousetime"></span>
</div>

<details id="messagesParent">
  <summary class="sectionlabel">Messages:</summary>
  <div id="messages">
  </div>
</details>

<h5>Voltage</h5>
<div class="plot"></div>
<div class="stations"></div>
<div class="datakeys"></div>

<h5>Generated with <a href="https://github.com/crotwell/seisplotjs">Seisplotjs version <span class="sp_version">3.1.5-SNAPSHOT</span></a>.</h5>

`;

sp.util.updateVersionText('.sp_version');
}

createUpdatingClock();

let curKey = "volt";
const knownKeys = [
  "volt"
]

let allStations: Array<string> = [];
let colorForStation: Map<string, string> = new Map();
let selectedStations: Array<string> = [];

const timeChooser = initTimeChooser(Duration.fromISO("P7DT0M"), (timerange => {
  dataPromise = loadLatencyVoltage(selectedStations, timerange)
  .then(allStats => {
    doPlotInner(allStats, timerange);
    return allStats;
  });
}));
let dataPromise: Promise<Array<LatencyVoltage>>|null = null;


function dataFn(d: LatencyVoltage): null|number {
  switch (curKey) {
    case "volt":
      return d.volt >= 0 ? d.volt : null;
    case "eeyore":
      return d.eeyore;
    case "thecloud":
      return d.thecloud;
    case "iris":
      return d.iris;
    default:
      return null;
  }
}

const stationCallback = function(sta: string, checked: boolean) {
  return dataPromise?.then(allStats => {
    if (checked) {
      selectedStations.push(sta);
    } else {
      selectedStations = selectedStations.filter(s => s !== sta);
    }
    return allStats;
  }).then((allStats: Array<LatencyVoltage>) => {
    let timerange = timeChooser.getTimeRange();
    doPlotInner(allStats, timerange);
  });
}

function createKeyCheckbox(stat: LatencyVoltage) {
  const selector = 'div.datakeys';
  let statKeys: Array<string> = [];
  statKeys = statKeys.concat(knownKeys);
  for(const key in stat) {
    if (key === 'time' || key === 'station' || key === 'soc' ) {
      continue;
    }
    statKeys.push(key);
  }

  createKeyCheckboxes(selector,
                      statKeys,
                      curKey,
                      (key: string)=>{
                        curKey = key;
                        dataPromise?.then((allStats: Array<LatencyVoltage>) => {

                          let xRange = null;
                          let yRange: [number, number] = [11, 15]
                          if (key === "volt") {
                            // fixed volt range
                            yRange = [11, 15]
                          } else {
                            // latency
                            let latMax = allStats.reduce<number>(
                              (acc: number, cur:LatencyVoltage)=>{
                                const x=dataFn(cur);
                                return x==null?acc:Math.max(acc, x);
                              }, 0);
                            latMax = Math.min(latMax, 90000);
                            yRange = [0, latMax] // slightly over a day, 86400
                          }

                          doPlot("div.plot", allStats, dataFn,
                                selectedStations, colorForStation,
                                xRange, yRange
                          );
                          return Promise.resolve(allStats);
                        });
                      });
  return stat;
}

loadActiveStations()
  .then(staList => staList.map(s => s.stationCode))
  .then(staCodes => {
    allStations = staCodes;
    selectedStations = allStations.slice();
    colorForStation = createColors(allStations);
    selectedStations = allStations.slice();
    createStationCheckboxes(allStations, stationCallback, colorForStation, true);


    let timerange = timeChooser.getTimeRange();
    dataPromise = loadLatencyVoltage(selectedStations, timerange)
      .then(allStats => {
        doPlotInner(allStats, timerange);
        return allStats;
      }).then( (allStats) => {
        return allStats;
      }).catch( err => {
        console.log(`error in data: ${err}`);
        throw err;
      });
    return dataPromise;
});

function doPlotInner(allStats: Array<LatencyVoltage>, timerange: Interval) {
  if (allStats.length > 0) {
    createKeyCheckbox(allStats[0]);
  }
  allStats.sort(timesort);
  const xRange: [DateTime<true>, DateTime<true>] = [timerange.start, timerange.end];
  const yRange: [number, number] = [11, 15]
  doPlot("div.plot",
          allStats,
          doh => doh.volt,
          selectedStations,
          colorForStation,
          xRange, yRange);
}
