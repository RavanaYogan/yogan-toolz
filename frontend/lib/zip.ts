const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Little-endian fields as [bytes, value] pairs, which is how ZIP headers are laid out. */
function header(fields: [2 | 4, number][]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

/** Packs files into a ZIP without compressing: photos and videos already are. For under 4 GB. */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const { name, blob } of files) {
    const encoded = new TextEncoder().encode(name);
    const shared: [2 | 4, number][] = [
      [2, 20], // version needed
      [2, 0x0800], // names are UTF-8
      [2, 0], // stored
      [2, 0], // time
      [2, 0x21], // date: 1 January 1980, the earliest there is
      [4, crc32(new Uint8Array(await blob.arrayBuffer()))],
      [4, blob.size],
      [4, blob.size],
      [2, encoded.length],
      [2, 0], // extra field
    ];
    const local = header([[4, 0x04034b50], ...shared]);
    const central = header([
      [4, 0x02014b50],
      [2, 20], // version made by
      ...shared,
      [2, 0], // comment
      [2, 0], // disk
      [2, 0], // internal attributes
      [4, 0], // external attributes
      [4, offset],
    ]);
    parts.push(local, encoded, blob);
    directory.push(central, encoded);
    offset += local.length + encoded.length + blob.size;
    directorySize += central.length + encoded.length;
  }
  const end = header([
    [4, 0x06054b50],
    [2, 0], // disk
    [2, 0], // disk with the directory
    [2, files.length],
    [2, files.length],
    [4, directorySize],
    [4, offset],
    [2, 0], // comment
  ]);
  return new Blob([...parts, ...directory, end], { type: "application/zip" });
}
