'use babel';

/**
 * osc-listener.js - UDP OSC Server listening to Tidal pattern events
 *
 * Protocol from BootTidal-Visualizer.hs:
 *   /viz/sync  <batchId::int> <nowCycle::float> <cps::float> <previewCycles::float>
 *   /dirt/play <key> <val> ...   (one per event, standard superdirt key-value pairs)
 *
 * On each /viz/sync the visualizer anchors its clock to the reported nowCycle and
 * clears all future events so the subsequent /dirt/play messages represent a fresh,
 * complete snapshot of the next previewSeconds of the pattern.
 */

import dgram from 'dgram';
import osc from 'osc-min';
import { Hap } from '../src/hap.js';
import { TimeSpan } from '../src/timespan.js';
import { state } from './state.js';

export class OscListener {
  constructor(port = 57130, host = '127.0.0.1') {
    this.port = port;
    this.host = host;
    this.socket = null;
    this.isListening = false;
  }

  start() {
    if (this.isListening) return;

    this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

    this.socket.on('message', (msg) => {
      try {
        const packet = osc.fromBuffer(msg);
        this.handleOscPacket(packet);
      } catch (err) {
        console.error('[Pulsar Visualizer] Error parsing OSC packet:', err);
      }
    });

    this.socket.on('error', (err) => {
      console.error('[Pulsar Visualizer] OSC socket error:', err);
    });

    this.socket.bind(this.port, this.host, () => {
      this.isListening = true;
      console.log(`[Pulsar Visualizer] UDP OSC listener active on udp://${this.host}:${this.port}`);
    });
  }

  stop() {
    if (this.socket) {
      try { this.socket.close(); } catch (e) {}
      this.socket = null;
    }
    this.isListening = false;
  }

  handleOscPacket(packet) {
    if (!packet) return;

    // Handle bundles (array of elements)
    if (packet.elements) {
      for (const el of packet.elements) {
        this.handleOscPacket(el);
      }
      return;
    }

    // Single message
    if (packet.address === '/viz/sync') {
      this.handleVizSync(packet.args);
    } else if (packet.address === '/dirt/play') {
      this.parseDirtPlayMessage(packet.args);
    }
  }

  /**
   * /viz/sync <batchId> <nowCycle> <cps> <previewCycles>
   *
   * Anchors the visualizer clock to Tidal's actual playback position and
   * clears stale future events so the incoming batch can replace them.
   */
  handleVizSync(args) {
    if (!Array.isArray(args) || args.length < 4) return;

    const batchId       = args[0]?.value ?? 0;
    const nowCycle      = args[1]?.value ?? 0;
    const cps           = args[2]?.value ?? 0.5;
    const previewCycles = args[3]?.value ?? 4;

    state.onVizSync(batchId, nowCycle, cps, previewCycles);
  }

  parseDirtPlayMessage(args) {
    if (!Array.isArray(args)) return;

    // Decode flat key-value pairs
    const v = {};
    for (let i = 0; i < args.length - 1; i += 2) {
      const key = args[i]?.value;
      const val = args[i + 1]?.value;
      if (key !== undefined && val !== undefined) v[key] = val;
    }

    const orbit = typeof v.orbit === 'number' ? v.orbit : 0;
    const cycle = typeof v.cycle === 'number' ? v.cycle : 0;
    const cps   = typeof v.cps   === 'number' && v.cps > 0 ? v.cps : 0.5;
    const delta = typeof v.delta === 'number' ? v.delta : 0.5;

    // Use 'duration' (sustain) when available, fall back to delta (inter-onset interval)
    const durCycles = (typeof v.duration === 'number' ? v.duration : delta) * cps;

    const span = new TimeSpan(cycle, cycle + durCycles);
    const hap  = new Hap(span, span, v);

    state.addHap(orbit, hap);

  }
}

export default OscListener;
