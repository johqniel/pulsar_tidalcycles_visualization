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

    // Smooth Clock Anchor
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
      const cps = typeof hap.value.cps === 'number' && hap.value.cps > 0 ? hap.value.cps : 0.5;
      const now = performance.now() / 1000;

      this.lastCps = cps;

      if (!this.clockInitialized) {
        this.anchorCycle = cycle;
        this.anchorWallTime = now;
        this.clockInitialized = true;
      } else {
        const expectedCycle = this.anchorCycle + (now - this.anchorWallTime) * this.lastCps;
        const drift = cycle - expectedCycle;

        // Only re-anchor if cycle jump / drift is greater than 1 full cycle
        if (Math.abs(drift) > 1.0) {
          this.anchorCycle = cycle;
          this.anchorWallTime = now;
        }
      }
    }

    if (!this.orbitBuffers.has(orbitId)) {
      this.orbitBuffers.set(orbitId, []);
      this.activeOrbits.add(orbitId);
      this.notify();
    }

    const buffer = this.orbitBuffers.get(orbitId);
    buffer.push(hap);
    this.totalEventsReceived++;

    // Retain last 500 events
    if (buffer.length > 500) {
      buffer.splice(0, buffer.length - 500);
    }
  }

  getCurrentCycle() {
    if (!this.clockInitialized) return 0;
    const now = performance.now() / 1000;
    const elapsed = now - this.anchorWallTime;
    return this.anchorCycle + elapsed * this.lastCps;
  }

  getHaps(orbitId) {
    return this.orbitBuffers.get(orbitId) || [];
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
      try {
        listener(this);
      } catch (err) {
        console.error('[Pulsar Visualizer] State listener error:', err);
      }
    }
  }
}

export const state = new VisualizerState();
export default state;
