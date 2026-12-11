// .riv 바이너리를 객체 목록으로 읽는다.
// 속성 표(rive-core-defs.json)는 rive-app/rive-runtime의 generated 헤더(MIT)에서 뽑았다.
import { readFileSync } from 'node:fs';

const defs = JSON.parse(readFileSync(new URL('./rive-core-defs.json', import.meta.url), 'utf8'));

class Reader {
  constructor(bytes, path) {
    this.b = bytes;
    this.p = 0;
    this.path = path;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  done() {
    return this.p >= this.b.length;
  }
  requireBytes(length) {
    const remaining = this.b.length - this.p;
    if (length > remaining) {
      throw new Error(
        `${this.path}: 오프셋 ${this.p}에서 .riv 데이터가 잘렸다 (${length}바이트 필요, ${remaining}바이트 남음)`,
      );
    }
  }
  varuint() {
    let result = 0;
    let shift = 0;
    for (;;) {
      const byte = this.byte();
      result += (byte & 0x7f) * 2 ** shift;
      if (!Number.isSafeInteger(result) || (shift >= 49 && byte & 0x80)) {
        throw new Error(
          `${this.path}: 오프셋 ${this.p - 1}에서 varuint가 안전한 정수 범위를 넘었다`,
        );
      }
      if (!(byte & 0x80)) return result;
      shift += 7;
    }
  }
  byte() {
    this.requireBytes(1);
    return this.b[this.p++];
  }
  uint32() {
    this.requireBytes(4);
    const v = this.view.getUint32(this.p, true);
    this.p += 4;
    return v;
  }
  float32() {
    this.requireBytes(4);
    const v = this.view.getFloat32(this.p, true);
    this.p += 4;
    return v;
  }
  bytes() {
    const n = this.varuint();
    this.requireBytes(n);
    const out = this.b.subarray(this.p, this.p + n);
    this.p += n;
    return out;
  }
  string() {
    return new TextDecoder().decode(this.bytes());
  }
}

/** ToC의 필드 번호(0 uint, 1 string, 2 double, 3 color)를 속성 표의 타입 이름으로 맞춘다. */
const tocFieldType = ['uint', 'string', 'double', 'color'];

function readValue(reader, type) {
  switch (type) {
    case 'uint':
    case 'id':
      return reader.varuint();
    case 'int': {
      const raw = reader.varuint();
      return raw & 1 ? -((raw + 1) / 2) : raw / 2;
    }
    case 'bool':
      return reader.byte() === 1;
    case 'double':
      return reader.float32();
    case 'color':
      return reader.uint32();
    case 'string':
      return reader.string();
    case 'bytes':
      return reader.bytes();
    default:
      throw new Error(`알 수 없는 필드 타입: ${type}`);
  }
}

/**
 * @returns {{ version: [number, number], objects: Array<{ type: string, typeKey: number, props: Record<string, unknown> }> }}
 */
export function readRiv(path) {
  const reader = new Reader(new Uint8Array(readFileSync(path)), path);
  reader.requireBytes(4);
  const magic = String.fromCharCode(...reader.b.subarray(0, 4));
  if (magic !== 'RIVE') throw new Error(`${path}: .riv 파일이 아니다`);
  reader.p = 4;
  const major = reader.varuint();
  const minor = reader.varuint();
  reader.varuint(); // file id
  if (major !== 7) throw new Error(`${path}: 지원하지 않는 .riv 메이저 버전 ${major}`);

  const tocKeys = [];
  for (let key = reader.varuint(); key !== 0; key = reader.varuint()) tocKeys.push(key);
  const tocTypes = new Map();
  let bits = 0;
  let bit = 8;
  for (const key of tocKeys) {
    if (bit === 8) {
      bits = reader.uint32();
      bit = 0;
    }
    tocTypes.set(key, tocFieldType[(bits >> bit) & 3]);
    bit += 2;
  }

  const objects = [];
  while (!reader.done()) {
    const typeKey = reader.varuint();
    const props = {};
    for (let key = reader.varuint(); key !== 0; key = reader.varuint()) {
      const def = defs.properties[key];
      const type = def?.type ?? tocTypes.get(key);
      if (!type) throw new Error(`${path}: 속성 키 ${key}의 타입을 모른다 (오프셋 ${reader.p})`);
      const value = readValue(reader, type);
      props[def?.name ?? `#${key}`] = value;
    }
    objects.push({ type: defs.types[typeKey] ?? `#${typeKey}`, typeKey, props });
  }
  return { version: [major, minor], objects };
}
