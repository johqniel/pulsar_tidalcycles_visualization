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

    this.socket.on('message', (msg, rinfo) => {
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
      console.log(`[Pulsar Visualizer] OSC listener running on udp://${this.host}:${this.port}`);
    });
  }

  stop() {
    if (this.socket) {
      try {
        this.socket.close();
      } catch (e) {}
      this.socket = null;
    }
    this.isListening = false;
  }

  handleOscPacket(packet) {
    if (!packet) return;

    if (packet.elements) {
      // OSC Bundle
      for (const element of packet.elements) {
        this.handleOscPacket(element);
      }
      return;
    }

    if (packet.address === '/dirt/play' || packet.address === '/play') {
      this.parseDirtPlayMessage(packet.args);
    }
  }

  parseDirtPlayMessage(args) {
    if (!args || !Array.isArray(args)) return;

    // Tidal sends arguments in key-value pairs or structured arg lists
    const values = {};
    for (let i = 0; i < args.length; i += 2) {
      const key = args[i]?.value;
      const val = args[i + 1]?.value;
      if (key !== undefined && val !== undefined) {
        values[key] = val;
      }
    }

    const orbit = typeof values.orbit === 'number' ? values.orbit : 0;
    const cycle = typeof values.cycle === 'number' ? values.cycle : 0;
    const cps = typeof values.cps === 'number' ? values.cps : 0.5;
    const delta = typeof values.delta === 'number' ? values.delta : 0.5;
    
    // Calculate cycle timespan begin and end
    const begin = cycle;
    const end = cycle + (delta * cps);

    const span = new TimeSpan(begin, end);
    const hap = new Hap(span, span, values);

    // Add to state store
    state.addHap(orbit, hap);
  }
}

export default OscListener;
