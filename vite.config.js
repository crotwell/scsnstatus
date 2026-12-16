
// vite.config.js
import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: "/scsn/status/",
  input: {
    main: resolve(import.meta.dirname, 'index.html'),
    heli: resolve(import.meta.dirname, 'heli/index.html'),
    realtime: resolve(import.meta.dirname, 'realtime/index.html'),
    latency: resolve(import.meta.dirname, 'latency/index.html'),
    cellstat: resolve(import.meta.dirname, 'cellstat/index.html'),
    batterystat: resolve(import.meta.dirname, 'batterystat/index.html'),
    voltage: resolve(import.meta.dirname, 'voltage/index.html'),
    computerstat: resolve(import.meta.dirname, 'computerstat/index.html'),
    stations: resolve(import.meta.dirname, 'stations/index.html'),
    sohstream: resolve(import.meta.dirname, 'sohstreams/index.html'),
    scearthquakes: resolve(import.meta.dirname, 'scearthquakes/index.html'),
    about: resolve(import.meta.dirname, 'about/index.html'),
    contact: resolve(import.meta.dirname, 'contact/index.html'),
  },
  build: {
    sourcemap: true,
  },
})
