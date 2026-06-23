import { describe, test, expect } from "vitest";
import { decodeCsvBuffer } from "./file-encoding";

function utf8Buffer(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function prepend(bytes: Uint8Array, prefix: number[]): ArrayBuffer {
  const result = new Uint8Array(prefix.length + bytes.length);
  result.set(prefix, 0);
  result.set(bytes, prefix.length);
  return result.buffer as ArrayBuffer;
}

describe("decodeCsvBuffer", () => {
  test("decodes plain ASCII/UTF-8", () => {
    const text = "06/15/26,07:51:04,NIXX,1000,1.65,B\n";
    const result = decodeCsvBuffer(utf8Buffer(text));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-8");
  });

  test("decodes UTF-8 with BOM", () => {
    const text = "06/15/26,07:51:04,NIXX,1000,1.65,B\n";
    const bytes = new TextEncoder().encode(text);
    const result = decodeCsvBuffer(prepend(bytes, [0xef, 0xbb, 0xbf]));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-8");
  });

  test("decodes UTF-16LE with BOM", () => {
    const text = "06/15/26,07:51:04,NIXX,1000,1.65,B\n";
    const win16 = Buffer.from(text, "utf16le");
    const result = decodeCsvBuffer(prepend(new Uint8Array(win16), [0xff, 0xfe]));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-16le");
  });

  test("decodes UTF-16BE with BOM", () => {
    const text = "06/15/26,07:51:04,NIXX,1000,1.65,B\n";
    // Node's Buffer.from doesn't support "utf16be", so encode as LE then swap pairs
    const le = Buffer.from(text, "utf16le");
    const be = new Uint8Array(le.length);
    for (let i = 0; i < le.length; i += 2) {
      be[i] = le[i + 1];
      be[i + 1] = le[i];
    }
    const result = decodeCsvBuffer(prepend(be, [0xfe, 0xff]));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-16be");
  });

  test("falls back to windows-1252 when UTF-8 produces replacement chars", () => {
    // 0x96 is "—" (em dash) in windows-1252 but invalid in UTF-8
    const bytes = new Uint8Array([
      0x30, 0x36, 0x2f, 0x32, 0x33, 0x2f, 0x32, 0x36, 0x2c, // "06/23/26,"
      0x30, 0x38, 0x3a, 0x31, 0x34, 0x3a, 0x30, 0x34, 0x2c, // "08:14:04,"
      0x49, 0x43, 0x43, 0x4d, 0x2c,                          // "ICCM,"
      0x33, 0x37, 0x35, 0x2c,                                 // "375,"
      0x37, 0x2e, 0x32, 0x2c,                                 // "7.2,"
      0x53,                                                   // "S"
      0x0d, 0x0a,                                             // CRLF
    ]);

    // Verify: 0x96 decoded as UTF-8 produces replacement char
    const utf8Only = new TextDecoder("utf-8").decode(new Uint8Array([0x96]));
    expect(utf8Only).toContain("�");

    // Inject 0x96 to simulate windows-1252 high-byte char
    const withHighByte = new Uint8Array(bytes.length + 3);
    withHighByte.set(bytes, 0);
    withHighByte[bytes.length] = 0x96;
    withHighByte[bytes.length + 1] = 0x0d;
    withHighByte[bytes.length + 2] = 0x0a;

    const result = decodeCsvBuffer(withHighByte.buffer as ArrayBuffer);
    expect(result.encoding).toBe("windows-1252");
    expect(result.text).not.toContain("�");
    expect(result.text).toContain("06/23/26");
  });

  test("does not retry if first decode succeeds", () => {
    const text = "06/15/26,07:51:04,NIXX,1000,1.65,B\n";
    let decoderCalls: (string | undefined)[] = [];
    const result = decodeCsvBuffer(utf8Buffer(text), {
      createDecoder: (enc) => {
        decoderCalls.push(enc);
        return new TextDecoder(enc);
      },
    });
    expect(decoderCalls).toEqual([undefined]);
    expect(result.encoding).toBe("utf-8");
  });

  test("returns best-effort result when both encodings fail", () => {
    const result = decodeCsvBuffer(utf8Buffer("hello"), {
      createDecoder: () => ({
        decode: () => "���",
        encoding: "unknown",
        fatal: false,
      } as unknown as TextDecoder),
    });
    expect(result.text).toContain("�");
  });

  test("warrior execution file with only ASCII decodes as UTF-8", () => {
    const text = "06/23/26,08:14:04,ICCM,375,7.2,S\r\n06/23/26,08:14:03,ICCM,375,7.28,S\r\n06/23/26,08:12:33,ICCM,3000,7.92,B\r\n";
    const result = decodeCsvBuffer(utf8Buffer(text));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-8");
  });

  test("decodes BOM-less UTF-16BE", () => {
    const text = "06/23/26,08:14:04,ICCM,375,7.2,S\r\n06/23/26,08:14:03,ICCM,375,7.28,S\r\n";
    const le = Buffer.from(text, "utf16le");
    const be = new Uint8Array(le.length);
    for (let i = 0; i < le.length; i += 2) {
      be[i] = le[i + 1];
      be[i + 1] = le[i];
    }
    const result = decodeCsvBuffer(prepend(be, []));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-16be");
  });

  test("does not misidentify ASCII as BOM-less UTF-16", () => {
    const text = "06/23/26,08:14:04,ICCM,375,7.2,S\r\n";
    const result = decodeCsvBuffer(utf8Buffer(text));
    expect(result.text).toBe(text);
    expect(result.encoding).toBe("utf-8");
  });

  test("handles empty buffer", () => {
    const result = decodeCsvBuffer(new Uint8Array(0).buffer as ArrayBuffer);
    expect(result.text).toBe("");
    expect(result.encoding).toBe("utf-8");
  });

  test("detects UTF-16LE without BOM", () => {
    // Real Warrior execution file: UTF-16LE with no BOM
    const text = "06/23/26,08:14:04,ICCM,375,7.2,S,\r\n06/23/26,08:14:03,ICCM,375,7.28,S,\r\n";
    const le = Buffer.from(text, "utf16le");
    const result = decodeCsvBuffer(le.buffer.slice(le.byteOffset, le.byteOffset + le.byteLength));
    expect(result.encoding).toBe("utf-16le");
    expect(result.text).toBe(text);
  });
});
