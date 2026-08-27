'use babel';

/**
 * config-view.js - Visualizer Configuration Panel for Pulsar Bottom Dock
 */

import { state } from './state.js';

export default class ConfigView {
  constructor() {
    this.element = null;
    this.trackListElement = null;
    this.unsubscribeState = null;
  }

  initUI() {
    if (this.element) return;

    this.element = document.createElement('div');
    this.element.classList.add('pulsar-visualizer-config', 'native-key-bindings');
    this.element.style.cssText = `
      width: 100%;
      height: 100%;
      overflow-y: auto;
      background-color: #1e1e1e;
      color: #cccccc;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 16px;
      box-sizing: border-box;
    `;

    this.element.innerHTML = `
      <h3 style="margin-top: 0; color: #75baff; font-size: 16px; border-bottom: 1px solid #333; padding-bottom: 8px;">
        ⚙ Tidal Visualizer Configuration
      </h3>
      
      <div style="display: flex; gap: 24px; flex-wrap: wrap;">
        <!-- Track Visualizer Styles -->
        <div style="flex: 1; min-width: 280px; background: #252526; padding: 12px; border-radius: 6px; border: 1px solid #333;">
          <h4 style="margin-top: 0; color: #fff; font-size: 14px;">🎵 Track Visualizer Modes</h4>
          <div id="visualizer-track-style-list" style="display: flex; flex-direction: column; gap: 10px;">
            <em style="font-size: 12px; color: #888;">No active tracks evaluated yet. Run a Tidal pattern (d1, d2...) to see tracks here.</em>
          </div>
        </div>

        <!-- Global Drawing Options -->
        <div style="flex: 1; min-width: 280px; background: #252526; padding: 12px; border-radius: 6px; border: 1px solid #333;">
          <h4 style="margin-top: 0; color: #fff; font-size: 14px;">🎛 Global Render Options</h4>
          <div style="display: flex; flex-direction: column; gap: 12px; font-size: 13px;">
            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Cycles Window:</span>
              <input type="number" id="opt-cycles" value="4" min="1" max="16" style="width: 60px; background: #111; color: #fff; border: 1px solid #444; border-radius: 4px; padding: 2px 6px;">
            </label>

            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Playhead Position:</span>
              <input type="range" id="opt-playhead" min="0" max="1" step="0.05" value="0.5" style="width: 100px;">
            </label>

            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Display Note Labels:</span>
              <input type="checkbox" id="opt-labels" checked>
            </label>

            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Auto-range Pitch Axis:</span>
              <input type="checkbox" id="opt-autorange" checked>
            </label>

            <label style="display: flex; justify-content: space-between; align-items: center;">
              <span>Colorize Inactive Notes:</span>
              <input type="checkbox" id="opt-colorize" checked>
            </label>
          </div>
        </div>
      </div>
    `;

    this.trackListElement = this.element.querySelector('#visualizer-track-style-list');

    // Register view with Pulsar bottom dock
    atom.workspace.open({
      element: this.element,
      getTitle: () => '⚙ Visualizer Config',
      getURI: () => 'atom://pulsar-visualizer/config',
      getDefaultLocation: () => 'bottom'
    }, { activatePane: false });

    this.bindOptionEvents();

    // Subscribe to state to update track list controls dynamically
    this.unsubscribeState = state.subscribe(() => this.renderTrackControls());
    this.renderTrackControls();
  }

  bindOptionEvents() {
    const cyclesInput = this.element.querySelector('#opt-cycles');
    cyclesInput.addEventListener('change', (e) => state.setOption('cycles', parseFloat(e.target.value) || 4));

    const playheadInput = this.element.querySelector('#opt-playhead');
    playheadInput.addEventListener('input', (e) => state.setOption('playhead', parseFloat(e.target.value) || 0.5));

    const labelsInput = this.element.querySelector('#opt-labels');
    labelsInput.addEventListener('change', (e) => state.setOption('labels', e.target.checked));

    const autorangeInput = this.element.querySelector('#opt-autorange');
    autorangeInput.addEventListener('change', (e) => state.setOption('autorange', e.target.checked ? 1 : 0));

    const colorizeInput = this.element.querySelector('#opt-colorize');
    colorizeInput.addEventListener('change', (e) => state.setOption('colorizeInactive', e.target.checked ? 1 : 0));
  }

  renderTrackControls() {
    const activeOrbits = state.getActiveOrbits();
    if (activeOrbits.length === 0) return;

    this.trackListElement.innerHTML = '';

    const availableStyles = [
      { id: 'pianoroll', name: '🎹 Piano Roll' },
      { id: 'punchcard', name: '📜 Punchcard' },
      { id: 'wordfall', name: '🔤 Wordfall' },
      { id: 'pitchwheel', name: '🎡 Pitch Wheel' },
      { id: 'spiral', name: '🌀 Spiral' }
    ];

    for (const orbitId of activeOrbits) {
      const currentStyle = state.getTrackStyle(orbitId);

      const item = document.createElement('div');
      item.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 6px 8px;
        background: #1e1e1e;
        border-radius: 4px;
        font-size: 13px;
      `;

      const label = document.createElement('span');
      label.textContent = `Track ${orbitId + 1} (Orbit ${orbitId}):`;
      item.appendChild(label);

      const select = document.createElement('select');
      select.style.cssText = `
        background: #111;
        color: #75baff;
        border: 1px solid #444;
        border-radius: 4px;
        padding: 3px 8px;
        font-size: 12px;
      `;

      for (const styleObj of availableStyles) {
        const option = document.createElement('option');
        option.value = styleObj.id;
        option.textContent = styleObj.name;
        if (styleObj.id === currentStyle) option.selected = true;
        select.appendChild(option);
      }

      select.addEventListener('change', (e) => {
        state.setTrackStyle(orbitId, e.target.value);
      });

      item.appendChild(select);
      this.trackListElement.appendChild(item);
    }
  }

  destroy() {
    if (this.unsubscribeState) {
      this.unsubscribeState();
    }
    if (this.element) {
      this.element.remove();
    }
  }
}
