'use babel';

/**
 * visualizer-view.js - Minimal text-editor-style track visualizer for Pulsar Bottom Dock
 *
 * Each track is a flat row: a small orbit label, an inline text input for
 * strudel-style draw code (e.g. `.pianoroll().color("green")`), and a bare
 * canvas underneath. No boxes, no borders — looks like editor content.
 */

import { state } from './state.js';
import { __pianoroll } from '../src/pianoroll.js';
import { parseDrawCode } from './draw-options-parser.js';

export default class VisualizerView {
  constructor() {
    this.element = null;
    this.container = null;
    this.statusBar = null;
    this.trackRows = new Map(); // orbitId -> { rowElement, input, canvas, ctx }
    this.animFrame = null;
    this.unsubscribeState = null;
  }

  initUI() {
    if (this.element) return;

    this.element = document.createElement('div');
    this.element.classList.add('pulsar-visualizer-panel', 'native-key-bindings');
    this.element.setAttribute('tabindex', '-1');
    this.element.style.cssText = `
      width: 100%;
      height: 100%;
      overflow-y: auto;
      background-color: var(--editor-background-color, #1e1e1e);
      color: var(--editor-text-color, #d4d4d4);
      font-family: var(--editor-font-family, 'Menlo', 'Consolas', monospace);
      font-size: var(--editor-font-size, 13px);
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      padding: 0;
    `;

    // Status bar — compact, subtle
    this.statusBar = document.createElement('div');
    this.statusBar.style.cssText = `
      font-size: 11px;
      font-family: monospace;
      color: #6a9955;
      padding: 3px 8px;
      border-bottom: 1px solid #333;
      flex-shrink: 0;
    `;
    this.statusBar.textContent = '-- listening udp://127.0.0.1:57130 --';
    this.element.appendChild(this.statusBar);

    // Track container
    this.container = document.createElement('div');
    this.container.style.cssText = `
      display: flex;
      flex-direction: column;
      width: 100%;
      flex: 1;
    `;
    this.element.appendChild(this.container);

    // Register view with Pulsar bottom dock
    atom.workspace.open({
      element: this.element,
      getTitle: () => 'Tidal Visualizer',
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
      }
    }
  }

  createTrackRow(orbitId) {
    const code = state.getTrackCode(orbitId);

    const rowElement = document.createElement('div');
    rowElement.style.cssText = `
      display: flex;
      flex-direction: column;
      width: 100%;
    `;

    // Header line: orbit label + inline code input
    const headerLine = document.createElement('div');
    headerLine.style.cssText = `
      display: flex;
      align-items: center;
      padding: 2px 0;
      gap: 0;
    `;

    // Gutter-style orbit label
    const label = document.createElement('span');
    label.style.cssText = `
      color: #858585;
      font-size: 12px;
      min-width: 32px;
      text-align: right;
      padding-right: 8px;
      user-select: none;
      flex-shrink: 0;
    `;
    label.textContent = `d${orbitId + 1}`;
    headerLine.appendChild(label);

    // Inline text input for strudel draw code
    const input = document.createElement('input');
    input.type = 'text';
    input.value = code;
    input.spellcheck = false;
    input.classList.add('native-key-bindings');
    input.style.cssText = `
      flex: 1;
      background: transparent;
      border: none;
      outline: none;
      color: var(--editor-text-color, #d4d4d4);
      font-family: var(--editor-font-family, 'Menlo', 'Consolas', monospace);
      font-size: var(--editor-font-size, 13px);
      padding: 2px 4px;
      caret-color: #ffcc00;
    `;

    input.addEventListener('change', (e) => {
      state.setTrackCode(orbitId, e.target.value);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        state.setTrackCode(orbitId, e.target.value);
        this.flashInput(input);
        input.blur();
      }
      // Stop event propagation so Pulsar doesn't intercept keystrokes
      e.stopPropagation();
    });

    headerLine.appendChild(input);
    rowElement.appendChild(headerLine);

    // Canvas — bare, no border, no background
    const canvas = document.createElement('canvas');
    canvas.style.cssText = `
      width: 100%;
      height: 140px;
      display: block;
    `;
    rowElement.appendChild(canvas);

    this.container.appendChild(rowElement);

    const ctx = canvas.getContext('2d');
    const track = { rowElement, input, canvas, ctx, orbitId };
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

  flashInput(input) {
    input.style.backgroundColor = 'rgba(106, 153, 85, 0.4)';
    setTimeout(() => {
      input.style.transition = 'background-color 300ms ease-out';
      input.style.backgroundColor = 'transparent';
      setTimeout(() => { input.style.transition = ''; }, 350);
    }, 80);
  }

  startRenderLoop() {
    const render = () => {
      const currentCycle = state.getCurrentCycle();
      const options = state.getOptions();
      const cps = state.lastCps || 0.5;

      // Fixed lookbehind: exactly 1 cycle to the left of the playhead
      const lookbehindCycles = 1;
      const baseLookahead = Math.max(options.cycles - lookbehindCycles, 1);
      const minLookahead = options.previewSeconds * cps;
      const lookaheadCycles = Math.max(baseLookahead, minLookahead);
      const effectiveCycles = lookbehindCycles + lookaheadCycles;
      const playhead = lookbehindCycles / effectiveCycles;

      // Update status bar
      if (this.statusBar) {
        const activeCount = state.getActiveOrbits().length;
        const eventCount = state.totalEventsReceived;
        if (eventCount > 0) {
          this.statusBar.textContent = `-- cycle ${currentCycle.toFixed(2)} | ${effectiveCycles.toFixed(1)} cyc | ${activeCount} tracks | ${eventCount} events --`;
        }
      }

      // Draw each track
      for (const [orbitId, track] of this.trackRows.entries()) {
        const code = state.getTrackCode(orbitId);
        const parsedOpts = parseDrawCode(code);
        const haps = state.getHaps(orbitId, currentCycle, effectiveCycles, playhead);
        const ctx = track.ctx;

        const drawOpts = {
          ctx,
          time: currentCycle,
          haps,
          ...options,
          cycles: effectiveCycles,
          playhead,
          valueMargin: 0.25,
          ...parsedOpts,
        };

        try {
          __pianoroll(drawOpts);
          this.drawCycleGrid(ctx, currentCycle, effectiveCycles, playhead);
        } catch (err) {
          // Silently skip draw errors (bad user input, etc.)
        }
      }

      this.animFrame = requestAnimationFrame(render);
    };

    this.animFrame = requestAnimationFrame(render);
  }

  drawCycleGrid(ctx, time, cycles, playhead) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const from = -cycles * playhead;
    const to = cycles * (1 - playhead);
    const timeExtent = to - from;

    // Find cycle boundaries visible in the current window
    const firstCycle = Math.ceil(time + from);
    const lastCycle = Math.floor(time + to);

    ctx.save();
    for (let c = firstCycle; c <= lastCycle; c++) {
      const progress = (c - time - from) / timeExtent;
      const x = progress * w;

      const isMajor = c % 4 === 0;

      // Minor: 70% height, major: 90% height. Mid-gray works on both dark and light backgrounds.
      const lineFrac = isMajor ? 0.9 : 0.7;
      const lineH = h * lineFrac;
      const y = (h - lineH) / 2;

      ctx.strokeStyle = isMajor ? 'rgba(128,128,128,0.5)' : 'rgba(128,128,128,0.3)';
      ctx.lineWidth = isMajor ? 3 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.round(x), y);
      ctx.lineTo(Math.round(x), y + lineH);
      ctx.stroke();
    }
    ctx.restore();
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
