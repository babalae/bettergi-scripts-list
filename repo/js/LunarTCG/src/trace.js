// SPDX-License-Identifier: AGPL-3.0-or-later
function trace14(s) {
  file.WriteTextSync("trial.log", new Date().toISOString() + " " + s + "\n", true);
}
export { trace14 };
