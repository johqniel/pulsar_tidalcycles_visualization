/*
 * Integrates Strudel Pattern Visualization into Pulsar Editor for Tidal Cycles
 * Copyright (C) 2026 Daniel Nogues Kollert
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */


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
