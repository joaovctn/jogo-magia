// Gera dist/reino-arcano-itch.zip para enviar ao itch.io (jogo HTML: "This file will be played in the browser").
// Zip mínimo feito à mão (sem compressão, método "store"): cabeçalho local + dados + diretório central.
import fs from 'node:fs';
const files = fs.readdirSync('dist').filter(f => !f.endsWith('.zip'));
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const parts = [], central = []; let offset = 0;
for (const name of files) {
  const data = fs.readFileSync(`dist/${name}`), nm = Buffer.from(name), crc = crc32(data);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nm.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(nm.length, 28); cen.writeUInt32LE(offset, 42);
  parts.push(local, nm, data); central.push(cen, nm); offset += 30 + nm.length + data.length;
}
const cd = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
fs.writeFileSync('dist/reino-arcano-itch.zip', Buffer.concat([...parts, cd, end]));
console.log('dist/reino-arcano-itch.zip:', files.join(', '));
