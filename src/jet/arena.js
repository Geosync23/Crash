/* One piece of memory for everything the compiled physics (fast.js) has to see at the same time: the heights of the land, the soil that has been dug, the
   shells and the small pieces.

     room(Type, n)      a new array of n numbers, in that memory if there is any left, else an ordinary one
     take(bytes)        an address, or 0;   give(at)   hands it back
     memory()           the WebAssembly.Memory, or null
   It never grows, so that arrays in it stay valid; pages nobody writes to cost nothing. What finds no room works as before, only slower. */
const SIZE = 72 * 1048576; let mem; const used = new Map();
export function memory() { if (mem === undefined) try { mem = new WebAssembly.Memory({ initial: SIZE / 65536, maximum: SIZE / 65536 }); } catch { mem = null; } return mem; }
export function take(bytes) {
  if (!memory()) return 0; bytes = bytes + 63 & ~63; const L = [...used].sort((a, b) => a[0] - b[0]); let at = 1024; for (const [p, n] of L) { if (p - at >= bytes) break; at = p + n; } if (at + bytes > SIZE) return 0; used.set(at, bytes); return at;
}
export const give = at => { used.delete(at); };
export function room(Type, n) { const b = n * Type.BYTES_PER_ELEMENT, at = b ? take(b) : 0; if (!at) return new Type(n); const a = new Type(mem.buffer, at, n); a.fill(0); return a; }
export const within = a => !!mem && a.buffer === mem.buffer;
