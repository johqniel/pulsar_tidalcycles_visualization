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
    this.lastEventTimes = new Map(); // orbitId -> timestamp
  }

  // Set style for a specific orbit track (e.g. 0 -> 'pitchwheel')
  setTrackStyle(orbitId, styleName) {
    this.trackStyles[orbitId] = styleName;
    this.notify();
  }

  getTrackStyle(orbitId) {
    return this.trackStyles[orbitId] || 'pianoroll';
  }

  // Update global options
  setOption(key, value) {
    this.options[key] = value;
    this.notify();
  }

  getOptions() {
    return { ...this.options };
  }

  // Add event for orbit
  addHap(orbitId, hap) {
    if (!this.orbitBuffers.has(orbitId)) {
      this.orbitBuffers.set(orbitId, []);
      this.activeOrbits.add(orbitId);
      this.notify(); // notify new track created
    }
    
    const buffer = this.orbitBuffers.get(orbitId);
    buffer.push(hap);

    // Keep last 500 haps per orbit buffer to avoid memory bloat
    if (buffer.length > 500) {
      buffer.splice(0, buffer.length - 500);
    }
    
    this.lastEventTimes.set(orbitId, Date.now());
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
