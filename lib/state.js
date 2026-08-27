'use babel';

/**
 * state.js - Centralized state store for Pulsar Tidal Visualizer
 *
 * Clock synchronization:
 *   The background thread in BootTidal-Visualizer.hs sends /viz/sync messages
 *   every ~200ms with (batchId, nowCycle, cps, previewCycles).  On each sync:
 *     1. The internal clock is re-anchored to nowCycle so getCurrentCycle()
 *        tracks actual SuperCollider playback position.
 *     2. All future events (cycle > nowCycle) are cleared from the buffers
 *        so the incoming batch can replace them with fresh data.
 *     3. Past events are preserved so they scroll off naturally.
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
      theme: 'dark',
      previewSeconds: 12,  // must match vizPreviewSeconds in BootTidal-Visualizer.hs
      audioOffset: 0.2     // seconds — nudge playhead forward to match audio output
                           // increase if visuals lag behind audio, decrease if ahead
    };

    this.activeOrbits = new Set();
    this.orbitBuffers = new Map(); // orbitId -> Hap[]
    this.totalEventsReceived = 0;

    // Clock anchor – updated on every /viz/sync
    this.clockInitialized = false;
    this.anchorCycle = 0;
    this.anchorWallTime = 0;
    this.lastCps = 0.5;

    // Batch tracking
    this.lastBatchId = -1;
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

  /**
   * Called when /viz/sync is received from the BootTidal background thread.
   * Re-anchors the clock and clears future events so the incoming batch
   * replaces them.
   */
  onVizSync(batchId, nowCycle, cps, previewCycles) {
    if (batchId <= this.lastBatchId) return; // ignore stale batches
    this.lastBatchId = batchId;

    // Re-anchor clock to Tidal's reported playback position, plus audioOffset
    // to compensate for SuperDirt's scheduling latency.
    const now = performance.now() / 1000;
    const offset = this.options.audioOffset * cps;  // convert seconds to cycles
    this.anchorCycle    = nowCycle + offset;
    this.anchorWallTime = now;
    this.lastCps        = cps > 0 ? cps : 0.5;
    this.clockInitialized = true;

    // Clear all future events from every orbit buffer.
    // Past events (cycle <= nowCycle) are kept so they scroll off naturally.
    for (const [orbitId, buffer] of this.orbitBuffers) {
      const kept = buffer.filter(h => h.whole.begin.valueOf() <= nowCycle);
      this.orbitBuffers.set(orbitId, kept);
    }
  }

  addHap(orbitId, hap) {
    // Fallback clock init for non-batch events (e.g. if someone still uses
    // the old oLatency target).  Normally onVizSync handles this.
    if (!this.clockInitialized && hap.value && typeof hap.value.cycle === 'number') {
      const cycle = hap.value.cycle;
      const cps   = hap.value.cps > 0 ? hap.value.cps : 0.5;
      const now   = performance.now() / 1000;
      this.anchorCycle    = cycle;
      this.anchorWallTime = now;
      this.lastCps        = cps;
      this.clockInitialized = true;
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
    if (buffer.length > 2000) buffer.splice(0, buffer.length - 2000);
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
    this.lastBatchId = -1;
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
