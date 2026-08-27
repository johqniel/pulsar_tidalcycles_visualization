'use babel';
/*
index.js - <short description TODO>
Copyright (C) 2025 Strudel contributors - see <https://codeberg.org/uzu/strudel/src/branch/main/packages/core/index.js>
This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import * as controls from './controls.js'; // legacy
export * from './euclid.js';
import Fraction from './fraction.js';
import createClock from './zyklus.js';
import { logger } from './logger.js';
export { Fraction, controls, createClock };
export * from './controls.js';
export * from './cyclist.js';
export * from './evaluate.js';
export * from './hap.js';
export * from './impure.js';
export * from './logger.js';
export * from './pattern.js';
export * from './pick.js';
export * from './repl.js';
export * from './signal.js';
export * from './speak.js';
export * from './state.js';
export * from './schedulerState.js';
export * from './timespan.js';
export * from './ui.js';
export * from './util.js';
export { default as drawLine } from './drawLine.js';
// below won't work with runtime.js (json import fails)
/* import * as p from './package.json';
export const version = p.version; */
logger('🌀 ./core-helpers.js loaded 🌀');
if (globalThis._strudelLoaded) {
  console.warn(
    `./core-helpers.js was loaded more than once...
This might happen when you have multiple versions of strudel installed. 
Please check with "npm ls ./core-helpers.js".`,
  );
}
globalThis._strudelLoaded = true;
