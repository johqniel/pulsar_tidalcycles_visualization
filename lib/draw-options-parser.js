'use babel';

/**
 * draw-options-parser.js - Parse strudel-style draw code into pianoroll options
 *
 * Converts chained method calls like:
 *   .pianoroll().color("green").labels()
 * into an options object for __pianoroll():
 *   { fold: 0, active: "green", labels: true }
 */

function parseStringArg(raw) {
  const trimmed = (raw || '').trim();
  // Strip surrounding quotes: "green" or 'green' → green
  const match = trimmed.match(/^["'](.*)["']$/);
  return match ? match[1] : trimmed;
}

function parseNumberArg(raw, fallback) {
  const n = parseFloat((raw || '').trim());
  return isNaN(n) ? fallback : n;
}

export function parseDrawCode(code) {
  const opts = {};
  if (!code || typeof code !== 'string') return opts;

  // Match each .method() or .method(args) call in the chain
  const regex = /\.(\w+)\(([^)]*)\)/g;
  let match;

  while ((match = regex.exec(code)) !== null) {
    const method = match[1];
    const rawArgs = match[2].trim();

    switch (method) {
      // === Visualization presets ===
      // .pianoroll() is the default — no options override needed.
      // __pianoroll() defaults to fold:1 which works for both samples and notes.
      // Use .fold(0) explicitly for the unfolded midi-axis view.
      case 'pianoroll':
        break;
      case 'punchcard':
        opts.fold = 1;
        break;
      case 'wordfall':
        opts.vertical = 1;
        opts.labels = true;
        opts.fillActive = true;
        opts.fold = 1;
        break;

      // === Color ===
      case 'color':
        if (rawArgs) opts.active = parseStringArg(rawArgs);
        break;

      // === Boolean toggles ===
      case 'fold':
        opts.fold = rawArgs ? parseNumberArg(rawArgs, 1) : 1;
        break;
      case 'labels':
        opts.labels = true;
        break;
      case 'vertical':
        opts.vertical = 1;
        break;
      case 'smear':
        opts.smear = 1;
        break;
      case 'fill':
        opts.fill = 1;
        break;
      case 'fillActive':
        opts.fillActive = true;
        break;
      case 'stroke':
        opts.stroke = true;
        break;
      case 'hideInactive':
        opts.hideInactive = 1;
        break;

      // === Numeric options ===
      case 'minMidi':
        opts.minMidi = parseNumberArg(rawArgs, 10);
        break;
      case 'maxMidi':
        opts.maxMidi = parseNumberArg(rawArgs, 90);
        break;
      case 'autorange':
        opts.autorange = rawArgs ? parseNumberArg(rawArgs, 1) : 1;
        break;

      default:
        // Unknown method — silently ignore
        break;
    }
  }

  return opts;
}
