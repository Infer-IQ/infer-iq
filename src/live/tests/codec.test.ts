import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import type { Layout } from "@solana/buffer-layout";

const require = createRequire(import.meta.url);
const layoutModule = "@solana/buffer-layout-utils";
type UnsignedLayouts = Record<
  "bigInt" | "bigIntBE",
  (width: number) => (property?: string) => Layout<bigint>
>;
// The published ESM export omits its type declaration. Exercise that entry point at runtime.
const esm: UnsignedLayouts = await import(layoutModule);
const layoutRequire = createRequire(
  require.resolve("@solana/buffer-layout-utils"),
);
const cjs = require("@solana/buffer-layout-utils") as typeof esm;

test("Solana layouts use the JS codec for all unsigned widths and byte orders", () => {
  assert.equal(
    layoutRequire("bigint-buffer/package.json").name,
    "@infer-iq/unsigned-buffer",
  );
  for (const layouts of [cjs, esm]) {
    for (const width of [8, 16, 24, 32]) {
      const bytes = Buffer.from(Array.from({ length: width }, (_, i) => i + 1));
      const value = BigInt("0x" + bytes.toString("hex"));
      for (const little of [true, false]) {
        const layout = (little ? layouts.bigInt : layouts.bigIntBE)(width)();
        const expected = little ? Buffer.from(bytes).reverse() : bytes;
        const output = Buffer.alloc(width + 2, 255);
        assert.equal(layout.encode(value, output, 1), width);
        assert.deepEqual(
          output,
          Buffer.concat([Buffer.from([255]), expected, Buffer.from([255])]),
        );
        assert.equal(layout.decode(output, 1), value);
        assert.equal(layout.decode(Buffer.alloc(width)), BigInt(0));
        const max = (BigInt(1) << BigInt(8 * width)) - BigInt(1);
        assert.equal(layout.decode(Buffer.alloc(width, 255)), max);
        assert.throws(() => layout.encode(max + BigInt(1), output), RangeError);
        assert.throws(() => layout.encode(BigInt(-1), output), RangeError);
      }
    }
  }
});

test("empty and sliced byte arrays decode without changing their input", () => {
  const codec = layoutRequire(
    "bigint-buffer",
  ) as typeof import("../../../packages/unsigned-buffer/index");
  const input = new Uint8Array([255, 1, 2, 0]);
  const slice = input.subarray(1, 3);
  assert.equal(codec.toBigIntBE(slice), BigInt(258));
  assert.equal(codec.toBigIntLE(slice), BigInt(513));
  assert.deepEqual([...input], [255, 1, 2, 0]);
  assert.equal(codec.toBigIntLE(new Uint8Array()), BigInt(0));
  assert.equal(codec.toBigIntBE(new Uint8Array()), BigInt(0));
  assert.deepEqual(codec.toBufferLE(BigInt(0), 0), Buffer.alloc(0));
  assert.deepEqual(codec.toBufferBE(BigInt(258), 4), Buffer.from([0, 0, 1, 2]));
  assert.throws(() => codec.toBufferLE(BigInt(1), -1), RangeError);
});
