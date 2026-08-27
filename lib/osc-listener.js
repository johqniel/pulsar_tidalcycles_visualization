'use babel';

/**
 * osc-listener.js - UDP OSC Server listening to Tidal pattern events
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
    if (packet.elements) {
      for (const el of packet.elements) this.handleOscPacket(el);
      return;
    }
    if (packet.address) this.parseDirtPlayMessage(packet.args);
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

    // Use the explicit 'duration' field (sustain) when available;
    // otherwise fall back to delta (inter-onset interval) – both in seconds → cycles
    const durCycles = (typeof v.duration === 'number' ? v.duration : delta) * cps;

    const span = new TimeSpan(cycle, cycle + durCycles);
    const hap  = new Hap(span, span, v); // no tag filter needed – see visualizer-view.js

    state.addHap(orbit, hap);
  }
}

export default OscListener;
