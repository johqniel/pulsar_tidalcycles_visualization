'use babel';

/*
  core-helpers.js - Standalone musical & pattern helpers for Strudel renderers
*/

export class Pattern {
  onPaint() { return this; }
}

const NOTES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export function noteToMidi(note, defaultOctave = 3) {
  if (typeof note === 'number') return note;
  if (typeof note !== 'string') return 60;
  
  const match = note.toLowerCase().match(/^([a-g])([b#f]*)(-?\d+)?$/);
  if (!match) return 60;

  const [, letter, accidental, octaveStr] = match;
  let pitch = NOTES[letter];

  if (accidental) {
    for (const char of accidental) {
      if (char === '#' || char === 's') pitch += 1;
      if (char === 'b' || char === 'f') pitch -= 1;
    }
  }

  const octave = octaveStr !== undefined ? parseInt(octaveStr, 10) : defaultOctave;
  return (octave + 1) * 12 + pitch;
}

export function freqToMidi(freq) {
  if (!freq || freq <= 0) return 60;
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function getFrequency(hap) {
  if (!hap || !hap.value) return 440;
  const { freq, note, n, s } = hap.value;
  if (freq) return freq;
  if (note) return midiToFreq(noteToMidi(note));
  if (typeof n === 'number') return midiToFreq(60 + n);
  return 440;
}

export function getTime() {
  return performance.now() / 1000;
}

export function isPattern() {
  return false;
}
