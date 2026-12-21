/**
 * RR-493 · CNT-11 · what a made picture says about itself: its alt text and the IPTC "Digital Source Type", written inside the file (XMP), the
 * way Google asks for AI-made pictures. A picture drawn by this program from a fixed layout is "algorithmicMedia"; one made by a trained AI
 * model is "trainedAlgorithmicMedia". Nothing else in the file is changed.
 */
import { crc32 } from "node:zlib";

const TYPE = "http://cv.iptc.org/newscodes/digitalsourcetype/", esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const SOURCE_TYPES = Object.freeze({ ai: "trainedAlgorithmicMedia", mixed: "compositeWithTrainedAlgorithmicMedia", drawn: "algorithmicMedia" });
export const xmpOf = ({ type, alt = "" }) => `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/" Iptc4xmpExt:DigitalSourceType="${TYPE}${type}">${alt ? `<Iptc4xmpCore:AltTextAccessibility><rdf:Alt><rdf:li xml:lang="x-default">${esc(alt)}</rdf:li></rdf:Alt></Iptc4xmpCore:AltTextAccessibility>` : ""}</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
const isPng = (b) => b?.length > 33 && b.readUInt32BE(0) === 0x89504e47, isJpeg = (b) => b?.length > 4 && b[0] === 0xff && b[1] === 0xd8, XMP_PNG = "XML:com.adobe.xmp", XMP_JPEG = "http://ns.adobe.com/xap/1.0/\0";
function* chunks(b) { for (let i = 8; i + 12 <= b.length;) { const n = b.readUInt32BE(i); yield { at: i, end: i + 12 + n, type: b.toString("latin1", i + 4, i + 8), data: b.subarray(i + 8, i + 8 + n) }; i += 12 + n; } }
/** → the same picture with its label, or null when the file is neither PNG nor JPEG. An older label of ours or another's XMP is replaced */
export function labelImage(bytes, { type = SOURCE_TYPES.drawn, alt = "" } = {}) {
  const b = Buffer.from(bytes), x = Buffer.from(xmpOf({ type, alt }), "utf8");
  if (isPng(b)) { const body = Buffer.concat([Buffer.from(`iTXt${XMP_PNG}\0\0\0\0\0`, "latin1"), x]), len = Buffer.alloc(4), sum = Buffer.alloc(4); len.writeUInt32BE(body.length - 4); sum.writeUInt32BE(crc32(body)); const keep = [...chunks(b)].filter((c) => !(c.type === "iTXt" && c.data.toString("latin1", 0, XMP_PNG.length) === XMP_PNG)).map((c) => b.subarray(c.at, c.end)); return Buffer.concat([b.subarray(0, 8), keep[0], len, body, sum, ...keep.slice(1)]); }
  if (isJpeg(b)) { const parts = [], head = Buffer.from(XMP_JPEG, "latin1"), seg = Buffer.alloc(4); let i = 2; while (b[i] === 0xff && b[i + 1] >= 0xe0 && b[i + 1] <= 0xef) { const n = b.readUInt16BE(i + 2); if (!(b[i + 1] === 0xe1 && b.toString("latin1", i + 4, i + 4 + head.length) === XMP_JPEG)) parts.push(b.subarray(i, i + 2 + n)); i += 2 + n; } if (x.length + head.length + 2 > 65535) return null; seg.writeUInt16BE(0xffe1, 0); seg.writeUInt16BE(x.length + head.length + 2, 2); return Buffer.concat([b.subarray(0, 2), ...parts, seg, head, x, b.subarray(i)]); }
  return null;
}
/** → { type, alt } as the file says it, or null */
export function labelOf(bytes) { const b = Buffer.from(bytes); let x = null; if (isPng(b)) x = [...chunks(b)].find((c) => c.type === "iTXt" && c.data.toString("latin1", 0, XMP_PNG.length) === XMP_PNG)?.data.toString("utf8") ?? null; else if (isJpeg(b)) { const i = b.indexOf(XMP_JPEG, 0, "latin1"); x = i > 0 ? b.subarray(i, i + b.readUInt16BE(i - 2)).toString("utf8") : null; } const t = x && /DigitalSourceType(?:="|>)\s*[^"<]*\/([A-Za-z]+)/.exec(x)?.[1]; return t ? { type: t, alt: (/<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/.exec(x)?.[1] ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&") } : null; }
