"use strict";

const { Buffer } = require("buffer");

function toBigIntBE(bytes) {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hex = view.toString("hex");
  return hex.length ? BigInt("0x" + hex) : 0n;
}

function toBigIntLE(bytes) {
  return toBigIntBE(Buffer.from(bytes).reverse());
}

function toBufferBE(value, width) {
  if (typeof value !== "bigint" || value < 0n) {
    throw new RangeError("An unsigned bigint is required.");
  }
  if (!Number.isSafeInteger(width) || width < 0) {
    throw new RangeError("A nonnegative byte width is required.");
  }
  if (width === 0 && value === 0n) return Buffer.alloc(0);
  const hex = value.toString(16);
  if (hex.length > width * 2) {
    throw new RangeError("Value exceeds the unsigned field width.");
  }
  return Buffer.from(hex.padStart(width * 2, "0"), "hex");
}

function toBufferLE(value, width) {
  return toBufferBE(value, width).reverse();
}

exports.toBigIntBE = toBigIntBE;
exports.toBigIntLE = toBigIntLE;
exports.toBufferBE = toBufferBE;
exports.toBufferLE = toBufferLE;
