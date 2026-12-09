import assert from "node:assert/strict";
import test from "node:test";
import {
  devnetSelector,
  heliusTransport,
  ProviderUnavailable,
} from "../../markets/devnet-provider.ts";

const endpoint = "https://devnet.helius-rpc.com/?api-key=test-credential";
test("only the official Devnet endpoint receives the key", async () => {
  assert.throws(() => heliusTransport(endpoint.replace("devnet", "mainnet")));
  const transport = heliusTransport(endpoint, async (url, init) => {
    assert.equal(String(url), endpoint);
    assert.equal(init?.redirect, "error");
    return new Response('{"result":"ok"}');
  });
  assert.equal(
    await (
      await transport("https://api.devnet.solana.com", { body: "{}" })
    ).text(),
    '{"result":"ok"}',
  );
});

test("transport faults and echoed credentials stay out of returned errors", async () => {
  for (const request of [
    async () => {
      throw Error(endpoint);
    },
    async () => new Response(endpoint, { status: 403 }),
    async () => new Response(endpoint),
  ]) {
    await assert.rejects(
      heliusTransport(endpoint, request)("unused", { body: "{}" }),
      {
        message: "Devnet RPC unavailable.",
      },
    );
  }
});

test("provider selection cools down; a failed write is never replayed", async () => {
  let probes = 0,
    fallbacks = 0;
  const select = devnetSelector(
    async () => {
      probes++;
      throw new ProviderUnavailable();
    },
    async () => ++fallbacks,
  );
  await select();
  await select();
  assert.equal(probes, 1);
  assert.equal(fallbacks, 2);
  const write = devnetSelector(
    async () => async () => {
      throw new ProviderUnavailable();
    },
    async () => {
      throw Error("unexpected fallback");
    },
  );
  await assert.rejects((await write())(), ProviderUnavailable);
  const invalid = devnetSelector(
    async () => {
      throw Error("wrong genesis");
    },
    async () => 1,
  );
  await assert.rejects(invalid(), /wrong genesis/);
});
