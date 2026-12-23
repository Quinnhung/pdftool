import assert from 'node:assert/strict';
import test from 'node:test';

import { jpegOrientation, photoSize, stripJpegMetadata, stripPngMetadata, photoPageSize, photoOptions, PHOTO_PAGE_LONG } from '../js/photo.js';
import { ROT6_JPG, UPRIGHT_JPG, TEXT_PNG } from './photo-fixtures.mjs';

const has = (bytes, text) => Buffer.from(bytes).includes(Buffer.from(text, 'latin1'));

test('reads the EXIF orientation of phone photos', () => {
  assert.equal(jpegOrientation(ROT6_JPG), 6);
  assert.equal(jpegOrientation(UPRIGHT_JPG), 1);
  assert.equal(jpegOrientation(TEXT_PNG), 1, 'PNG has no orientation');
  assert.equal(jpegOrientation(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])), 1, 'JPEG without EXIF');
  assert.equal(jpegOrientation(new Uint8Array(3)), 1, 'not an image');
});

test('reads the stored pixel size', () => {
  assert.deepEqual(photoSize(ROT6_JPG), { width: 120, height: 80 });
  assert.deepEqual(photoSize(TEXT_PNG), { width: 40, height: 30 });
  assert.equal(photoSize(new Uint8Array(10)), null);
});

test('removes location, camera and comments from a JPEG without touching the image data', () => {
  for (const text of ['Exif', 'TestCam', 'Model X', 'Shot at home']) assert.ok(has(UPRIGHT_JPG, text), `fixture has ${text}`);
  const out = stripJpegMetadata(UPRIGHT_JPG);
  for (const text of ['Exif', 'TestCam', 'Model X', 'Shot at home']) assert.ok(!has(out, text), `${text} removed`);
  assert.ok(has(out, 'JFIF'), 'JFIF header kept');
  assert.deepEqual(photoSize(out), { width: 120, height: 80 });
  // The compressed image (from the start of scan) is byte for byte the same.
  const scan = b => Buffer.from(b).subarray(Buffer.from(b).indexOf(Buffer.from([0xff, 0xda])));
  assert.ok(scan(out).equals(scan(UPRIGHT_JPG)));
  assert.ok(out.length < UPRIGHT_JPG.length);
  assert.equal(stripJpegMetadata(TEXT_PNG), TEXT_PNG, 'other files unchanged');
});

test('drops the pictures and data that phones add after the end of the photo', () => {
  const extra = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x0a]), Buffer.from('Exif\0\0'), Buffer.from([0, 0, 0xff, 0xd9]), Buffer.from('SEFH TestCam')]);
  const out = stripJpegMetadata(Buffer.concat([UPRIGHT_JPG, extra]));
  assert.ok(!has(out, 'SEFH') && !has(out, 'TestCam'));
  assert.deepEqual([...out.subarray(-2)], [0xff, 0xd9]);
  assert.equal(out.length, stripJpegMetadata(UPRIGHT_JPG).length);
});

test('keeps the colour profile of a JPEG', () => {
  // SOI, APP2 ICC_PROFILE (tiny), APP1 Exif, then a fake scan.
  const icc = [0xff, 0xe2, 0x00, 0x10, ...Buffer.from('ICC_PROFILE\0'), 1, 1];
  const exif = [0xff, 0xe1, 0x00, 0x0a, ...Buffer.from('Exif\0\0'), 0, 0];
  const bytes = new Uint8Array([0xff, 0xd8, ...icc, ...exif, 0xff, 0xda, 0x00, 0x02, 1, 2, 3, 0xff, 0xd9]);
  const out = stripJpegMetadata(bytes);
  assert.ok(has(out, 'ICC_PROFILE'));
  assert.ok(!has(out, 'Exif'));
});

test('removes text, EXIF and time chunks from a PNG', () => {
  for (const text of ['tEXt', 'eXIf', 'tIME', 'Shot at home']) assert.ok(has(TEXT_PNG, text));
  const out = stripPngMetadata(TEXT_PNG);
  for (const text of ['tEXt', 'eXIf', 'tIME', 'Shot at home']) assert.ok(!has(out, text), `${text} removed`);
  for (const text of ['IHDR', 'IDAT', 'IEND']) assert.ok(has(out, text), `${text} kept`);
  assert.deepEqual(photoSize(out), { width: 40, height: 30 });
});

test('photo pages are as large as A4 at most, and small photos keep one point per pixel', () => {
  assert.deepEqual(photoPageSize(64, 48), { width: 64, height: 48 });
  const big = photoPageSize(4000, 3000);
  assert.ok(Math.abs(big.width - PHOTO_PAGE_LONG) < 1e-9);
  assert.ok(Math.abs(big.height - PHOTO_PAGE_LONG * 0.75) < 1e-9);
  const tall = photoPageSize(3000, 4000);
  assert.ok(Math.abs(tall.height - PHOTO_PAGE_LONG) < 1e-9);
});

test('photo options fall back to safe defaults', () => {
  assert.deepEqual(photoOptions(), { page: 'fit', size: 'orig', strip: true });
  assert.deepEqual(photoOptions({ photoPage: 'a4', photoSize: 'small', photoStrip: false }), { page: 'a4', size: 'small', strip: false });
  assert.deepEqual(photoOptions({ photoPage: 'poster', photoSize: 'huge' }), { page: 'fit', size: 'orig', strip: true });
});
