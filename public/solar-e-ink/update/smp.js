// The Solar E-Ink clock's USB update protocol: MCUboot serial recovery, which speaks MCUmgr (SMP)
// over the console UART. A port of Software/tools/usb_flash.py in the project repository
// (https://github.com/dantudose/Solar-E-Ink-nRF54); runs in the browser and in Node.
//
// The transport (io) has write(Uint8Array) and readLine(deadline in ms since the epoch), which returns
// one line without its line end and throws on timeout.

export const CHUNK = 256;             // image bytes per request (MCUboot's receive buffer is 1024 bytes)

export function crc16(data, crc = 0) {           // CRC-16/XMODEM
  for (const b of data) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// ---- minimal CBOR: maps with text keys; unsigned ints and byte strings as values (enough for SMP) ----
function head(major, n) {
  if (n < 24) return [major << 5 | n];
  if (n < 0x100) return [major << 5 | 24, n];
  if (n < 0x10000) return [major << 5 | 25, n >> 8, n & 0xff];
  return [major << 5 | 26, n >>> 24, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

export function cborEncode(map) {
  const out = head(5, Object.keys(map).length);
  for (const [k, v] of Object.entries(map)) {
    const key = new TextEncoder().encode(k);
    out.push(...head(3, key.length), ...key);
    if (v instanceof Uint8Array) {
      out.push(...head(2, v.length));
      for (const b of v) out.push(b);      // no spread: a chunk can be long
    } else {
      out.push(...head(0, v));
    }
  }
  return Uint8Array.from(out);
}

export function cborDecode(buf, i = 0) {
  const ib = buf[i++], major = ib >> 5, info = ib & 31;
  let n;
  if (info < 24) n = info;
  else if (info >= 24 && info <= 27) {
    const size = 1 << (info - 24);
    n = 0;
    for (let k = 0; k < size; k++) n = n * 256 + buf[i++];
  } else if (info === 31) n = null;      // indefinite length
  else throw new Error('bad CBOR');
  if (major === 0) return [n, i];
  if (major === 1) return [-1 - n, i];
  if (major === 2 || major === 3) {
    const v = buf.slice(i, i + n);
    return [major === 3 ? new TextDecoder().decode(v) : v, i + n];
  }
  if (major === 4 || major === 5) {
    const items = [];
    const want = n === null ? Infinity : (major === 4 ? n : 2 * n);
    while (items.length < want) {
      if (n === null && buf[i] === 0xff) { i++; break; }
      let v; [v, i] = cborDecode(buf, i); items.push(v);
    }
    if (major === 4) return [items, i];
    const map = {};
    for (let k = 0; k < items.length; k += 2) map[items[k]] = items[k + 1];
    return [map, i];
  }
  if (major === 7) return [{ 20: false, 21: true, 22: null }[info] ?? n, i];
  throw new Error('unsupported CBOR');
}

// ---- base64 frames: the first starts with 06 09, the rest with 04 14; 93 bytes -> 124 characters ----
function toBase64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text) {
  const s = atob(text);
  return Uint8Array.from(s, c => c.charCodeAt(0));
}

const ascii = s => Uint8Array.from(s, c => c.charCodeAt(0));

export class Smp {
  constructor(io) { this.io = io; this.seq = 0; }

  async request(op, group, cmd, payload, timeoutMs = 5000) {
    this.seq = (this.seq + 1) & 0xff;
    const body = new Uint8Array(8 + payload.length);
    body.set([op, 0, payload.length >> 8, payload.length & 0xff, group >> 8, group & 0xff, this.seq, cmd]);
    body.set(payload, 8);
    const crc = crc16(body);
    const pkt = new Uint8Array(2 + body.length + 2);
    pkt.set([(body.length + 2) >> 8, (body.length + 2) & 0xff]);
    pkt.set(body, 2);
    pkt.set([crc >> 8, crc & 0xff], 2 + body.length);
    const parts = [];
    for (let i = 0; i < pkt.length; i += 93) {
      const prefix = i === 0 ? [6, 9] : [4, 20];
      const text = ascii(toBase64(pkt.subarray(i, i + 93)));
      const frame = new Uint8Array(2 + text.length + 1);
      frame.set(prefix); frame.set(text, 2); frame[frame.length - 1] = 10;
      parts.push(frame);
    }
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    await this.io.write(out);

    const deadline = Date.now() + timeoutMs;
    let data = null;
    for (;;) {
      const line = await this.io.readLine(deadline);
      let piece;
      if (line[0] === 6 && line[1] === 9) { piece = fromBase64(new TextDecoder().decode(line.subarray(2))); data = piece; }
      else if (line[0] === 4 && line[1] === 20 && data) {
        piece = fromBase64(new TextDecoder().decode(line.subarray(2)));
        const joined = new Uint8Array(data.length + piece.length);
        joined.set(data); joined.set(piece, data.length); data = joined;
      } else continue;                                  // not a protocol frame (text from the application)
      if (data.length < 2) continue;
      const n = data[0] << 8 | data[1];
      if (data.length - 2 < n) continue;
      const rbody = data.subarray(2, n), rcrc = data[n] << 8 | data[n + 1];
      if (crc16(rbody) !== rcrc) throw new Error('bad CRC in the bootloader answer');
      if (rbody[6] !== this.seq) { data = null; continue; }     // stale answer
      return rbody.length > 8 ? cborDecode(rbody, 8)[0] : {};
    }
  }

  // image list: "are you there?" and what is installed
  list(timeoutMs = 2000) { return this.request(0, 1, 0, cborEncode({}), timeoutMs); }

  async upload(image, onProgress = () => {}) {
    let off = 0;
    while (off < image.length) {
      const req = off === 0 ? { image: 0, len: image.length, data: image.subarray(0, CHUNK), off: 0 }
                            : { data: image.subarray(off, off + CHUNK), off };
      const rsp = await this.request(2, 1, 1, cborEncode(req), 10000);
      if ((rsp.rc ?? 0) !== 0) throw new Error(`upload refused at offset ${off}: rc=${rsp.rc}`);
      off = rsp.off;
      onProgress(off, image.length);
    }
  }

  reset(timeoutMs = 2000) { return this.request(2, 0, 5, cborEncode({}), timeoutMs); }
}

// The MCUboot image header: is this a signed image, and which version does it carry?
export function imageInfo(image) {
  if (image.length < 32) return null;
  const v = new DataView(image.buffer, image.byteOffset, image.byteLength);
  if (v.getUint32(0, true) !== 0x96f3b83d) return null;
  return {
    size: v.getUint32(12, true),
    version: `${v.getUint8(20)}.${v.getUint8(21)}.${v.getUint16(22, true)}`
  };
}

// Compare two versions "1.2.3": negative if a is older than b, 0 if equal, positive if newer
export function compareVersions(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Check a signed image as the clock's bootloader does: the SHA-512 hash of header + code (+ protected TLVs)
// against the hash TLV (0x12), the key hash TLV (0x01) against the key (DER, SubjectPublicKeyInfo), and the
// Ed25519 signature (0x24) of that hash. Returns { ok: true }, { ok: false, why: 'format' | 'damaged' | 'key' |
// 'signature' }, or { ok: null, why: 'unsupported' } where the browser cannot check Ed25519 signatures.
export async function verifyImage(image, keyDer) {
  const v = new DataView(image.buffer, image.byteOffset, image.byteLength);
  if (image.length < 32 || v.getUint32(0, true) !== 0x96f3b83d) return { ok: false, why: 'format' };
  const hdr = v.getUint16(8, true), prot = v.getUint16(10, true), size = v.getUint32(12, true);
  let off = hdr + size + prot;
  if (off + 4 > image.length || v.getUint16(off, true) !== 0x6907) return { ok: false, why: 'format' };
  const end = off + v.getUint16(off + 2, true), tlv = {};
  if (end > image.length) return { ok: false, why: 'format' };
  for (off += 4; off + 4 <= end; off += 4 + v.getUint16(off + 2, true)) {
    tlv[v.getUint16(off, true)] = image.subarray(off + 4, off + 4 + v.getUint16(off + 2, true));
  }
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) return { ok: null, why: 'unsupported' };
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const hash = new Uint8Array(await subtle.digest('SHA-512', image.subarray(0, hdr + size + prot)));
  if (!tlv[0x12] || !same(hash, tlv[0x12])) return { ok: false, why: 'damaged' };
  const keyHash = tlv[0x01] && new Uint8Array(await subtle.digest(tlv[0x01].length === 32 ? 'SHA-256' : 'SHA-512', keyDer));
  if (!keyHash || !same(keyHash, tlv[0x01]) || !tlv[0x24]) return { ok: false, why: 'key' };
  let key;
  try { key = await subtle.importKey('spki', keyDer, { name: 'Ed25519' }, false, ['verify']); }
  catch (e) { return { ok: null, why: 'unsupported' }; }
  return (await subtle.verify({ name: 'Ed25519' }, key, tlv[0x24], hash)) ? { ok: true } : { ok: false, why: 'signature' };
}
