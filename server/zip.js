import { crc32 } from 'node:zlib';

// ZIP sin compresión: las fotos ya vienen comprimidas. Se genera al vuelo, fichero a fichero.
export function* zip(files) {
  const central = [];
  let offset = 0;
  for (const { name, read } of files) {
    let data;
    try { data = read(); } catch { continue; } // la han borrado a media descarga
    const n = Buffer.from(name, 'utf8'), h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); // nombres en UTF-8
    h.writeUInt16LE(0x21, 12); // 1-1-1980, la fecha mínima válida
    h.writeUInt32LE(crc32(data), 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 30); c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + data.length;
    yield h; yield n; yield data;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  yield dir; yield end;
}
