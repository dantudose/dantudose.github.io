// What a Solar E-Ink clock sends for the console command D (Software/clock/src/main.c, data_console in
// https://github.com/dantudose/Solar-E-Ink-nRF54), decoded: its archive of hours and its five-minute history.

// CRC-16/CCITT-FALSE, as the clock's crc16_itu_t(0xFFFF, ...)
export function crc16(bytes) {
  let v = 0xFFFF;
  for (const b of bytes) {
    v ^= b << 8;
    for (let k = 0; k < 8; k++) v = v & 0x8000 ? ((v << 1) ^ 0x1021) & 0xFFFF : (v << 1) & 0xFFFF;
  }
  return v;
}

const NO_TEMP = -32768;

// An hour: 16 bytes. Temperatures in degrees, humidity in percent, battery in volts; null where there was none.
function hour(d, o) {
  const temp = i => { const v = d.getInt16(o + i, true); return v === NO_TEMP ? null : v / 10; };
  const rh = i => { const v = d.getUint8(o + i); return v === 255 ? null : v / 2; };
  const mv = d.getUint8(o + 13), flags = d.getUint8(o + 14);
  return {
    t: d.getUint32(o, true), temp: temp(4), tempMin: temp(6), tempMax: temp(8),
    rh: rh(10), rhMin: rh(11), rhMax: rh(12), v: mv === 255 ? null : (2500 + mv * 10) / 1000,
    usb: !!(flags & 1), empty: !!(flags & 2), readings: d.getUint8(o + 15),
  };
}

// A five-minute entry: 12 bytes
function entry(d, o) {
  const temp = d.getInt16(o + 4, true), rh = d.getInt16(o + 6, true), mv = d.getInt16(o + 8, true), flags = d.getUint8(o + 10);
  return {
    t: d.getUint32(o, true), temp: temp === NO_TEMP ? null : temp / 10, rh: rh < 0 ? null : rh / 10,
    v: mv <= 0 ? null : mv / 1000, usb: !!(flags & 1), empty: !!(flags & 2), madeUp: !!(flags & 4),
  };
}

// One line from the clock: { kind: 'D', ... } (the header), { kind: 'A' | 'H', ok, items }, { kind: 'E', ... },
// or null for any other line (the clock's own messages)
export function parseLine(line) {
  const f = line.trim().split(' ');
  if (f[0] === '#D' && f.length >= 7) {
    return { kind: 'D', layout: +f[1], version: f[2], id: f[3], now: +f[4], hours: +f[5], entries: +f[6], from: +f[7] };
  }
  if (f[0] === '#E' && f.length >= 3) return { kind: 'E', hours: +f[1], entries: +f[2] };
  if ((f[0] === '#A' || f[0] === '#H') && f.length === 3) {
    const kind = f[0][1], size = kind === 'A' ? 16 : 12;
    let raw;
    try { raw = Uint8Array.from(atob(f[1]), c => c.charCodeAt(0)); } catch (e) { return { kind, ok: false, items: [] }; }
    if (raw.length % size || crc16(raw) !== parseInt(f[2], 16)) return { kind, ok: false, items: [] };
    const d = new DataView(raw.buffer), items = [];
    for (let o = 0; o < raw.length; o += size) items.push(kind === 'A' ? hour(d, o) : entry(d, o));
    return { kind, ok: true, items };
  }
  return null;
}

// Spreadsheet files: one row per hour or entry, UTC and the computer's local time
const pad = n => String(n).padStart(2, '0');
const utc = t => new Date(t * 1000).toISOString().slice(0, 19) + 'Z';
const local = t => { const d = new Date(t * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const num = (v, digits) => v === null ? '' : v.toFixed(digits);

export function hoursCsv(hours) {
  const rows = ['utc,local_time,temperature_c,temperature_min_c,temperature_max_c,humidity_pct,humidity_min_pct,humidity_max_pct,battery_v,usb_power,battery_empty,readings'];
  for (const h of hours) {
    rows.push([utc(h.t), local(h.t), num(h.temp, 1), num(h.tempMin, 1), num(h.tempMax, 1), num(h.rh, 1), num(h.rhMin, 1),
               num(h.rhMax, 1), num(h.v, 2), +h.usb, +h.empty, h.readings].join(','));
  }
  return rows.join('\r\n') + '\r\n';
}

export function entriesCsv(entries) {
  const rows = ['utc,local_time,temperature_c,humidity_pct,battery_v,usb_power,battery_empty'];
  for (const e of entries) rows.push([utc(e.t), local(e.t), num(e.temp, 1), num(e.rh, 1), num(e.v, 3), +e.usb, +e.empty].join(','));
  return rows.join('\r\n') + '\r\n';
}
