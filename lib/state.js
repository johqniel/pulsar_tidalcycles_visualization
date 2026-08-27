'use babel';

/**
 * state.js - Centralized state store for Pulsar Tidal Visualizer
 */

class VisualizerState {
  constructor() {
    this.listeners = new Set();
    this.trackStyles = {
      0: 'pianoroll',
      1: 'punchcard',
      2: 'wordfall',
      3: 'pitchwheel',
      4: 'spiral'
    };

    this.options = {
      cycles: 4,
      playhead: 0.5,
      smear: 0,
      hideInactive: false,
      colorizeInactive: true,
      labels: true,
      minMidi: 24,
      maxMidi: 96,
      autorange: 1,
      theme: 'dark'
    };

    this.activeOrbits = new Set();
    this.orbitBuffers = new Map(); // orbitId -> Hap[]
    this.totalEventsReceived = 0;

    // Clock anchor – set once, updated only on tempo change
    this.clockInitialized = false;
    this.anchorCycle = 0;
    this.anchorWallTime = 0;
    this.lastCps = 0.5;
  }

  setTrackStyle(orbitId, styleName) {
    this.trackStyles[orbitId] = styleName;
    this.notify();
  }

  getTrackStyle(orbitId) {
    return this.trackStyles[orbitId] || 'pianoroll';
  }

  setOption(key, value) {
    this.options[key] = value;
    this.notify();
  }

  getOptions() {
    return { ...this.options };
  }

  addHap(orbitId, hap) {
    if (hap.value && typeof hap.value.cycle === 'number') {
      const cycle = hap.value.cycle;
      const cps   = hap.value.cps > 0 ? hap.value.cps : 0.5;

      if (!this.clockInitialized) {
        // First message: anchor wall time to the logical cycle time of this event.
        // Since oLatency > 0, this message arrives *before* its cycle is reached,
        // so the clock will naturally be behind cycle – that's correct.
        this.anchorCycle    = cycle;
        this.anchorWallTime = performance.now() / 1000;
        this.lastCps        = cps;
        this.clockInitialized = true;
      } else if (Math.abs(cps - this.lastCps) > 0.02) {
        // Tempo changed – re-anchor from current position
        this.anchorCycle    = this.getCurrentCycle();
        this.anchorWallTime = performance.now() / 1000;
        this.lastCps        = cps;
      }
      // Never re-anchor on normal messages – let wall-clock advance the position
    }

    if (!this.orbitBuffers.has(orbitId)) {
      this.orbitBuffers.set(orbitId, []);
      this.activeOrbits.add(orbitId);
      this.notify();
    }

    const buffer = this.orbitBuffers.get(orbitId);
    buffer.push(hap);
    this.totalEventsReceived++;

    // Prune haps that are more than (cycles + 1) behind the current position
    const pruneThreshold = this.getCurrentCycle() - (this.options.cycles * this.options.playhead + 1);
    const pruneIdx = buffer.findIndex(h => h.whole.end.valueOf() >= pruneThreshold);
    if (pruneIdx > 0) buffer.splice(0, pruneIdx);

    // Hard cap as safety net
    if (buffer.length > 500) buffer.splice(0, buffer.length - 500);
  }

  getCurrentCycle() {
    if (!this.clockInitialized) return 0;
    const elapsed = performance.now() / 1000 - this.anchorWallTime;
    return this.anchorCycle + elapsed * this.lastCps;
  }

  /** Returns only haps visible in the current draw window. */
  getHaps(orbitId, time, cycles, playhead) {
    const all = this.orbitBuffers.get(orbitId) || [];
    if (time === undefined) return all;
    const from = time - cycles * playhead;
    const to   = time + cycles * (1 - playhead);
    return all.filter(h => h.isWithinTime(from, to));
  }

  getActiveOrbits() {
    return Array.from(this.activeOrbits).sort((a, b) => a - b);
  }

  clear() {
    this.orbitBuffers.clear();
    this.activeOrbits.clear();
    this.totalEventsReceived = 0;
    this.clockInitialized = false;
    this.notify();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      try { listener(this); } catch (err) {
        console.error('[Pulsar Visualizer] State listener error:', err);
      }
    }
  }
}

export const state = new VisualizerState();
export default state;
