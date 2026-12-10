// SPDX-License-Identifier: AGPL-3.0-only
// Recent documents for the desktop app: a short list of files the user opened
// or saved, kept in one file shared by every Quick Scan version. Pure of
// Electron so it can be tested.
const fs = require('node:fs');
const path = require('node:path');

const MAX = 12;
const LARGEST = 1.5 * 1024 ** 3;
const OPENABLE = new Set(['.scanruler', '.qsf', '.stl', '.ply', '.obj', '.3mf', '.step', '.stp', '.iges', '.igs', '.asc', '.xyz', '.png', '.jpg', '.jpeg']);

const allowed = p => typeof p === 'string' && path.isAbsolute(p) && OPENABLE.has(path.extname(p).toLowerCase());

function load(file) {
  try {
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(list) ? list.filter(e => e && allowed(e.path) && Number.isFinite(e.openedAt)).slice(0, MAX) : [];
  } catch { return []; }
}
function save(file, list) {
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(list)); } catch { /* a list that cannot be kept is not worth failing a save */ }
}
/** Put `p` first (moving it if present). Returns the new list, or the old one for a path that may not be listed. */
function remember(file, p, now = Date.now(), asCad = false) {
  const list = load(file);
  if (!allowed(p)) return list;
  const entry = { path: p, name: path.basename(p), openedAt: now };
  if (asCad === true && /\.(?:step|stp|iges|igs)$/i.test(p)) entry.asCad = true;
  const next = [entry, ...list.filter(e => e.path.toLowerCase() !== p.toLowerCase())].slice(0, MAX);
  save(file, next);
  return next;
}
const clear = file => { save(file, []); return []; };
/** The list with whether each file is still there. */
async function describe(file) {
  return Promise.all(load(file).map(async entry => {
    const exists = await fs.promises.access(entry.path).then(() => true, () => false);
    return { ...entry, folder: path.dirname(entry.path), exists };
  }));
}
/** Read a listed file; refuses anything that is not on the list or is too large. */
async function read(file, p) {
  const entry = load(file).find(e => e.path === p);
  if (!entry) throw new Error('That file is not in the recent list.');
  const handle = await fs.promises.open(p, 'r');
  try {
    const before = await handle.stat();
    if (!before.isFile()) throw new Error('Choose a file to open.');
    if (before.size > LARGEST) throw new Error('That file is too large to open from the recent list.');
    // The buffer owns its backing store and only fully read bytes reach IPC.
    const data = Buffer.allocUnsafeSlow(before.size);
    let offset = 0;
    while (offset < data.length) {
      const count = Math.min(4 * 1024 * 1024, data.length - offset);
      const { bytesRead } = await handle.read(data, offset, count, offset);
      if (!bytesRead) throw new Error('The file changed while it was opening. Try opening it again.');
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (after.size !== before.size || after.mtimeMs !== before.mtimeMs)
      throw new Error('The file changed while it was opening. Try opening it again.');
    return { name: path.basename(p), data, asCad: entry.asCad === true };
  } finally { await handle.close(); }
}
/** Whether `file` holds exactly `bytes`, read back from the disk. */
async function holds(file, bytes) {
  const handle = await fs.promises.open(file, 'r');
  try {
    if ((await handle.stat()).size !== bytes.byteLength) return false;
    const expected = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const chunk = Buffer.allocUnsafe(Math.min(1024 * 1024, expected.length));
    let pos = 0;
    while (pos < expected.length) {
      const { bytesRead } = await handle.read(chunk, 0, Math.min(chunk.length, expected.length - pos), pos);
      if (!bytesRead || !chunk.subarray(0, bytesRead).equals(expected.subarray(pos, pos + bytesRead))) return false;
      pos += bytesRead;
    }
    return (await handle.stat()).size === expected.length;
  } finally { await handle.close(); }
}
/** Replace only a complete project archive. A failed write leaves the previous
 *  file intact, including when the disk is full or the destination is locked.
 *  The archive is read back before it takes the file's place, and again once
 *  it has; the file it replaces is kept beside it as `<name>.bak` (1.3.95).
 *  Returns that backup's path, or null when there was no file to replace. */
async function writeProject(file, bytes) {
  if (!path.isAbsolute(file) || path.extname(file).toLowerCase() !== '.scanruler') throw Error('Choose a .scanruler project file.');
  if (!(bytes instanceof Uint8Array) || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw Error('Invalid project archive.');
  const id = require('node:crypto').randomUUID();
  const temp = path.join(path.dirname(file), `.quickscan-${id}.tmp`);
  const kept = path.join(path.dirname(file), `.quickscan-${id}.bak.tmp`);
  let backup = null;
  try {
    const handle = await fs.promises.open(temp, 'wx');
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    if (!(await holds(temp, bytes))) throw Error('The project did not read back as it was written; the file already there is unchanged.');
    const previous = await fs.promises.stat(file).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
    if (previous && !previous.isFile()) throw Error('A folder has that name.');
    if (previous) {
      // Copied, then renamed into place, so a backup is never half written.
      await fs.promises.copyFile(file, kept);
      backup = `${file}.bak`;
      await fs.promises.rename(kept, backup);
    }
    await fs.promises.rename(temp, file);
  } finally {
    await fs.promises.rm(temp, { force: true }).catch(() => {});
    await fs.promises.rm(kept, { force: true }).catch(() => {});
  }
  if (!(await holds(file, bytes))) throw Error(`The saved project did not read back as it was written.${backup ? ` The version before is kept as ${path.basename(backup)}.` : ''}`);
  return { backup };
}
module.exports = { writeProject, MAX, allowed, load, remember, clear, describe, read };
