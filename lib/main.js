'use babel';

/**
 * main.js - Package entry point for Pulsar Tidal Visualizer
 */

import { OscListener } from './osc-listener.js';
import VisualizerView from './visualizer-view.js';

export default {
  oscListener: null,
  visualizerView: null,

  activate() {
    console.log('[Pulsar Visualizer] Activating Tidal Visualizer plugin...');

    this.oscListener = new OscListener(57130, '127.0.0.1');
    this.oscListener.start();

    atom.commands.add('atom-workspace', {
      'pulsar-visualizer:start': () => this.startVisualizer(),
      'pulsar-visualizer:toggle-timeline': () => this.toggleTimeline()
    });

    // Auto-initialize timeline view
    this.startVisualizer();
  },

  startVisualizer() {
    if (!this.visualizerView) {
      this.visualizerView = new VisualizerView();
      this.visualizerView.initUI();
    }
  },

  toggleTimeline() {
    if (!this.visualizerView) {
      this.startVisualizer();
    } else {
      atom.workspace.open('atom://pulsar-visualizer/timeline', { searchAllPanes: true });
    }
  },

  deactivate() {
    console.log('[Pulsar Visualizer] Deactivating Tidal Visualizer plugin...');
    if (this.oscListener) {
      this.oscListener.stop();
      this.oscListener = null;
    }
    if (this.visualizerView) {
      this.visualizerView.destroy();
      this.visualizerView = null;
    }
  }
};
