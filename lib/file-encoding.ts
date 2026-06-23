export type DecodeResult = { text: string; encoding: string };

/**
 * Decode an ArrayBuffer into text, trying multiple encodings.
 *
 * Order: BOM-detected (UTF-16LE/BE) -> BOM-less UTF-16 (null-density heuristic)
 * -> UTF-8 (default) -> windows-1252 (fallback).
 * The windows-1252 fallback triggers when the initial decode produces
 * replacement characters (U+FFFD) or an empty first line.
 */
export function decodeCsvBuffer(
  buffer: ArrayBuffer,
  options?: { createDecoder: (enc?: string) => TextDecoder }
): DecodeResult {
  const bytes = new Uint8Array(buffer);
  const createDecoder = options?.createDecoder ?? ((enc) => new TextDecoder(enc));

  let encoding: string | undefined;
  if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) encoding = 'utf-16le';
  else if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) encoding = 'utf-16be';
  else if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) encoding = 'utf-8';
  // Detect BOM-less UTF-16 by checking for every-other-byte being null
  else if (!encoding && bytes.length >= 14) {
    encoding = detectUtf16NoBom(bytes);
  }

  const decoded = tryDecode(buffer, encoding, createDecoder);
  if (isDecodable(decoded)) return decoded;

  if (encoding !== 'windows-1252') {
    const fallback = tryDecode(buffer, 'windows-1252', createDecoder);
    if (isDecodable(fallback)) return fallback;
  }

  return decoded;
}

/**
 * Detect UTF-16LE or UTF-16BE without a BOM by checking if every other byte is null.
 * Examines up to the first 128 bytes (enough for a typical CSV line).
 */
function detectUtf16NoBom(bytes: Uint8Array): string | undefined {
  const len = Math.min(bytes.length, 128);
  if (len < 14 || (len % 2) !== 0) return undefined;

  let evenNull = 0, oddNull = 0;
  for (let i = 0; i < len; i += 2) {
    if (bytes[i] === 0) evenNull++;
    if (bytes[i + 1] === 0) oddNull++;
  }
  const pairs = len / 2;
  const threshold = pairs * 0.7; // 70% of pairs have a null component

  if (oddNull >= threshold && oddNull > evenNull) return 'utf-16le';
  if (evenNull >= threshold && evenNull > oddNull) return 'utf-16be';
  return undefined;
}

function isDecodable(result: DecodeResult): boolean {
  if (result.text.includes('�')) return false;
  const firstLine = (result.text.split('\n')[0] || '').trim();
  if (!firstLine.length) return false;
  return true;
}

function tryDecode(
  buffer: ArrayBuffer,
  encoding: string | undefined,
  createDecoder: (enc?: string) => TextDecoder
): DecodeResult {
  const decoder = createDecoder(encoding);
  const text = decoder.decode(buffer).replace(/^﻿/, '');
  return { text, encoding: encoding || 'utf-8' };
}
