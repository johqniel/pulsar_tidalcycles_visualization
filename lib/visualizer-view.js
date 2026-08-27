'use babel';

/**
 * visualizer-view.js - Dynamic Track Visualizer Timeline for Pulsar Bottom Dock
 */

import { state } from './state.js';
import { __pianoroll } from '../src/pianoroll.js';
import { pitchwheel } from '../src/pitchwheel.js';
import { drawSpiral } from '../src/spiral.js';

export default class VisualizerView {
  constructor() {
    this.element = null;
    this.container = null;
    this.statusBar = null;
    this.trackRows = new Map(); // orbitId -> { rowElement, headerElement, canvas, ctx }
    this.animFrame = null;
    this.unsubscribeState = null;
  }

  initUI() {
    if (this.element) return;

    this.element = document.createElement('div');
    this.element.classList.add('pulsar-visualizer-panel', 'native-key-bindings');
    this.element.style.cssText = `
      width: 100%;
      height: 100%;
      overflow-y: auto;
      background-color: #1a1a1a;
      color: #e0e0e0;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      padding: 8px;
    `;

    // Diagnostic Status Bar
    this.statusBar = document.createElement('div');
    this.statusBar.style.cssText = `
      font-size: 11px;
      font-family: monospace;
      color: #00e676;
      background: #111;
      padding: 4px 8px;
      border-radius: 4px;
      margin-bottom: 8px;
      border: 1px solid #222;
    `;
    this.statusBar.textContent = '📡 OSC Listener: Ready (udp://127.0.0.1:57130) | Waiting for Tidal pattern events...';
    this.element.appendChild(this.statusBar);

    this.container = document.createElement('div');
    this.container.className = 'visualizer-tracks-container';
    this.container.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 12px;
      width: 100%;
    `;
    this.element.appendChild(this.container);

    // Register view with Pulsar bottom dock
    atom.workspace.open({
      element: this.element,
      getTitle: () => '🎹 Tidal Visualizer',
      getURI: () => 'atom://pulsar-visualizer/timeline',
      getDefaultLocation: () => 'bottom'
    }, { activatePane: false });

    atom.workspace.getBottomDock().show();

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.resizeCanvases());
    this.resizeObserver.observe(this.element);

    // Subscribe to state updates
    this.unsubscribeState = state.subscribe(() => this.syncTracks());
    this.syncTracks();

    // Start render loop
    this.startRenderLoop();
  }

  syncTracks() {
    const activeOrbits = state.getActiveOrbits();

    for (const orbitId of activeOrbits) {
      if (!this.trackRows.has(orbitId)) {
        this.createTrackRow(orbitId);
      } else {
        const track = this.trackRows.get(orbitId);
        const style = state.getTrackStyle(orbitId);
        track.headerElement.textContent = `Track ${orbitId + 1} (Orbit ${orbitId}) — [${style}]`;
      }
    }
  }

  createTrackRow(orbitId) {
    const style = state.getTrackStyle(orbitId);

    const rowElement = document.createElement('div');
    rowElement.className = 'visualizer-track-row';
    rowElement.style.cssText = `
      display: flex;
      flex-direction: column;
      background: #252526;
      border: 1px solid #333;
      border-radius: 6px;
      padding: 6px;
      width: 100%;
      box-sizing: border-box;
    `;

    const headerElement = document.createElement('div');
    headerElement.className = 'track-header';
    headerElement.style.cssText = `
      font-size: 12px;
      font-weight: 600;
      color: #75baff;
      margin-bottom: 6px;
    `;
    headerElement.textContent = `Track ${orbitId + 1} (Orbit ${orbitId}) — [${style}]`;
    rowElement.appendChild(headerElement);

    const canvas = document.createElement('canvas');
    canvas.style.cssText = `
      width: 100%;
      height: 140px;
      border-radius: 4px;
      background-color: #111;
      display: block;
    `;
    rowElement.appendChild(canvas);

    this.container.appendChild(rowElement);

    const ctx = canvas.getContext('2d');
    const track = { rowElement, headerElement, canvas, ctx, orbitId };
    this.trackRows.set(orbitId, track);

    this.resizeCanvas(track);
  }

  resizeCanvases() {
    for (const track of this.trackRows.values()) {
      this.resizeCanvas(track);
    }
  }

  resizeCanvas(track) {
    const rect = track.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (rect.width > 0 && rect.height > 0) {
      track.canvas.width = rect.width * dpr;
      track.canvas.height = rect.height * dpr;
    }
  }

  startRenderLoop() {
    const render = () => {
      const currentCycle = state.getCurrentCycle();
      const options = state.getOptions();

      // Update diagnostic status bar
      if (this.statusBar) {
        const activeCount = state.getActiveOrbits().length;
        const eventCount = state.totalEventsReceived;
        if (eventCount > 0) {
          this.statusBar.textContent = `🟢 UDP 57130 Active | Active Tracks: ${activeCount} | Current Cycle: ${currentCycle.toFixed(2)} | Events Received: ${eventCount}`;
        } else {
          this.statusBar.textContent = `📡 UDP 57130 Listening | Waiting for pattern events from Tidal... (Run a pattern like 'd1 $ s "bd sd"')`;
        }
      }

      for (const [orbitId, track] of this.trackRows.entries()) {
        const style = state.getTrackStyle(orbitId);
        // Pre-filter haps to the visible time window – avoids passing 500-item buffers
        // and skips the tag-based filter inside __pianoroll (our haps carry no tags)
        const haps = state.getHaps(orbitId, currentCycle, options.cycles, options.playhead);
        const ctx = track.ctx;

        // Note: no `id` field – we don't tag haps, so the tag filter in __pianoroll
        // must not run (passing id would silently empty the haps array)
        const drawOpts = { ctx, time: currentCycle, haps, ...options };

        try {
          switch (style) {
            case 'pianoroll':
              __pianoroll(drawOpts);
              break;
            case 'punchcard':
              __pianoroll({ ...drawOpts, fold: 1 });
              break;
            case 'wordfall':
              __pianoroll({ ...drawOpts, vertical: 1, labels: true, fillActive: true });
              break;
            case 'pitchwheel':
              pitchwheel(drawOpts);
              break;
            case 'spiral':
              drawSpiral({ ...drawOpts, drawTime: [-options.cycles * options.playhead, options.cycles * (1 - options.playhead)] });
              break;
            default:
              __pianoroll(drawOpts);
              break;
          }
        } catch (err) {
          console.warn('[Pulsar Visualizer] Draw error:', err);
        }
      }

      this.animFrame = requestAnimationFrame(render);
    };

    this.animFrame = requestAnimationFrame(render);
  }

  destroy() {
    if (this.animFrame) {
      cancelAnimationFrame(this.animFrame);
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    if (this.unsubscribeState) {
      this.unsubscribeState();
    }
    if (this.element) {
      this.element.remove();
    }
  }
}
