import nodeFetch from "node-fetch";

type Post = (
  url: URL,
  init: {
    method: "POST";
    headers: Record<string, string>;
    body: string;
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<Pick<Response, "ok" | "text">>;

// The SDK only sees the public URL, including when it constructs WebSocket URLs
// and diagnostic messages. The private endpoint is confined to server-side POSTs.
export function heliusTransport(
  endpoint: string,
  request: Post = nodeFetch,
): typeof fetch {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : null;
  if (
    !url ||
    url.origin !== "https://devnet.helius-rpc.com" ||
    url.pathname !== "/" ||
    url.username ||
    url.password ||
    url.hash ||
    !url.searchParams.get("api-key")
  ) {
    throw Error("Invalid Helius Devnet configuration.");
  }
  return async (_input, init) => {
    try {
      if (typeof init?.body !== "string") throw new Error();
      const response = await request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: init.body,
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) throw new Error();
      const body = await response.text();
      const reply = JSON.parse(body);
      if (reply?.error?.code === -32005 || reply?.error?.code === 429) {
        throw new ProviderUnavailable();
      }
      if (
        body.includes(url.searchParams.get("api-key")!) ||
        body.includes(url.href)
      )
        throw new Error();
      return new Response(body, {
        headers: { "Content-Type": "application/json" },
      });
    } catch {
      throw new ProviderUnavailable();
    }
  };
}

export class ProviderUnavailable extends Error {
  constructor() {
    super("Devnet RPC unavailable.");
  }
}

// Select once at the start of an operation. Never replay a send or simulation.
export function devnetSelector<T>(
  primary: () => Promise<T>,
  fallback: () => Promise<T>,
) {
  let retryAt = 0;
  return async () => {
    if (Date.now() >= retryAt) {
      try {
        return await primary();
      } catch (error) {
        if (!(error instanceof ProviderUnavailable)) throw error;
        retryAt = Date.now() + 60000;
      }
    }
    return fallback();
  };
}
