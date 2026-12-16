import { loadAllChannels} from './util';
import * as sp from 'seisplotjs';
import './style.css';
import {
  createKeyCheckboxes,
} from './statpage.js'
import {createNavigation} from './navbar';
import {secret_key} from './secrets';

const MSEED_URL = `https://eeyore.seis.sc.edu/${secret_key}/mseed`;
const KEY_MASSPOS = "MassPos";
const KEY_CLOCK_QUAL = "ClockQual";
const KEY_CLOCK_PHASE = "ClockPhase";

let KEY_LIST = [ KEY_MASSPOS, KEY_CLOCK_QUAL, KEY_CLOCK_PHASE ];
let curKey = KEY_LIST[0];

createNavigation();

const app = document.querySelector<HTMLDivElement>('#app')!

app.innerHTML = `
  <h5 id="nowtime">Now!</h5>
  <h5>SOH STREAMS!</h5>
  <div>
    <sp-timerange duration="P1DT120M" prev-next="true"></sp-timerange>
    <button id="loadToday">Today</button>
    <button id="loadNow">Now</button>
  </div>
  <div class="datakeys"></div>
  <div class="plot">
  <sp-organized-display
    sort=${sp.sorting.SORT_ALPHABETICAL}
    tileUrl="http://www.seis.sc.edu/tilecache/NatGeo/{z}/{y}/{x}"
    tileAttribution='Tiles &copy; Esri &mdash; National Geographic, Esri, DeLorme, NAVTEQ, UNEP-WCMC, USGS, NASA, ESA, METI, NRCAN, GEBCO, NOAA, iPC'
  ></sp-organized-display>
  </div>
  <div class="stations"></div>
  <svg></svg>
`;

let mseedQ = new sp.mseedarchive.MSeedArchive(
  MSEED_URL,
  "%n/%s/%Y/%j/%n.%s.%l.%c.%Y.%j.%H",
);


const orgDisp = document.querySelector("sp-organized-display") as sp.organizeddisplay.OrganizedDisplay;
orgDisp.seismographConfig.doGain = false;
orgDisp.seismographConfig.ySublabelIsUnits = true;
orgDisp.seismographConfig.amplitudeWithZero();
orgDisp.seismographConfig.wheelZoom = false;
orgDisp.overlayby = sp.organizeddisplay.OVERLAY_STATION;
orgDisp.seisData = [];

let stationList = [];

function makePlot(key: string) {
  orgDisp.seisData = [];
  const sourceCode: Array<string> = [];
  const subsourceCode: Array<string> = [];
  if (key === KEY_CLOCK_QUAL) {
    sourceCode.push("C");
    subsourceCode.push("Q");
  } else if (key === KEY_MASSPOS) {
    sourceCode.push("M");
    subsourceCode.push("U");
    subsourceCode.push("V");
    subsourceCode.push("W");
    subsourceCode.push("1");
    subsourceCode.push("2");
    subsourceCode.push("3");
  } else {
    sourceCode.push("C");
    subsourceCode.push("E");
  }
  if (key === KEY_CLOCK_QUAL || key === KEY_CLOCK_PHASE) {
    orgDisp.seismographConfig.linkedAmplitudeScale = new sp.scale.IndividualAmplitudeScale();
  } else if (key === KEY_MASSPOS) {
    orgDisp.seismographConfig.fixedAmplitudeScale = [-35, 35];
  }
  loadAllChannels().then(staList => {

    staList.forEach(sta => {
      sta.channels = sta.channels.filter(ch => (
        ch.channelCode.startsWith("L") || ch.channelCode.startsWith("V")) &&
          sourceCode.includes(ch.channelCode.charAt(1)) &&
          subsourceCode.includes(ch.channelCode.charAt(2))
        );
    });
    stationList = staList;
    return staList;
  }).then(staList => {
    const timeChooser = document.querySelector("sp-timerange") as sp.datechooser.TimeRangeChooser;
    const timeRange = timeChooser.getTimeRange();
    return loadAndPlot(timeRange, staList);
  }).then(sddListList => {
    console.log(`loaded ${sddListList.length} stations`);
  }).catch(reason => {
    console.log(`error loading ${reason} `);
    console.warn(false, reason);
  });
}

const timeChooser = document.querySelector("sp-timerange") as sp.datechooser.TimeRangeChooser;
timeChooser.addEventListener("change", () => {
  const timeRange = timeChooser.getTimeRange();
  orgDisp.seismographConfig.linkedTimeScale.offset=sp.luxon.Duration.fromMillis(0);
  orgDisp.seismographConfig.linkedTimeScale.duration=timeRange.toDuration();
  return loadAndPlot(timeRange, stationList).catch(err => {})
    .catch(reason => {
      console.log(`error loading ${reason} `);
      console.warn(false, reason);
    });
  });

function loadAndPlot(timeRange: sp.luxon.TimeRange, staList: Array<sp.stationxml.Station>) {
  const promiseList: Array<Promise<Array<sp.seismogram.SeismogramDisplayData>>> = new Array();
  staList.forEach(sta => {
    const sddList = new Array();
    sta.channels.forEach(chan => {
      if (!chan.isActiveAt()) {return;}
      let existingSDD = orgDisp.seisData.filter(sdd => chan.sourceId.equals(sdd.channel.sourceId));
      if (existingSDD.length == 0){
        const sdd = sp.seismogram.SeismogramDisplayData.fromChannelAndTimeWindow(chan, timeRange);
        orgDisp.appendSeisData(sdd);
        sddList.push(sdd);
      } else {
        existingSDD.forEach(sdd => {
          sdd.trimInPlace(timeRange);
          sddList.push(sdd);
        });
      }
    });
    sddList.forEach(sdd => sdd.alignmentTime = timeRange.starttime);
    const seisGetter = mseedQ.loadSeismograms(sddList).then(staSddList => {
        orgDisp.seisDataUpdated();
        return staSddList;
      });
    promiseList.push(seisGetter);
  });
  return promiseList;
}

function createKeyCheckbox(keys: Array<string>) {
  const selector = 'div.datakeys';
  let statKeys = [];
  for(const key of keys) {
    if (key === 'time' || key === 'station' || key === 'sysDescr') {
      continue;
    }
    statKeys.push(key);
  }
  createKeyCheckboxes(selector,
                      statKeys,
                      curKey,
                      (key)=>{
                        curKey = key;
                        makePlot(curKey);
                      });
}

createKeyCheckbox(KEY_LIST);
makePlot(curKey);
