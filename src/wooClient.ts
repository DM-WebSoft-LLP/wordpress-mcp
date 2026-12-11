/**
 * Minimal WooCommerce REST client using the built-in global fetch (Node 18+).
 *
 * Auth: consumer_key / consumer_secret passed as query params over HTTPS.
 * Base path: /wp-json/wc/v3.
 */

import type { Config } from "./config.js";

const WOO_BASE = "/wp-json/wc/v3";

export class WooError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "WooError";
  }
}

export class WooClient {
  constructor(private readonly cfg: Config) {}

  /** `path` begins with "/", e.g. "/products". */
  async request(
    path: string,
    method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
    body?: unknown,
    query?: Record<string, string | number | undefined>,
  ): Promise<unknown> {
    const url = new URL(`${this.cfg.wpUrl}${WOO_BASE}${path}`);
    url.searchParams.set("consumer_key", this.cfg.wooConsumerKey);
    url.searchParams.set("consumer_secret", this.cfg.wooConsumerSecret);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
      }
    }

    const headers: Record<string, string> = { Accept: "application/json" };
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    let res: Response;
    try {
      res = await fetch(url.toString(), init);
    } catch (err) {
      throw new WooError(`Network error contacting WooCommerce: ${(err as Error).message}`);
    }

    const text = await res.text();
    if (!res.ok) {
      const snippet = text.length > 400 ? `${text.slice(0, 400)}…` : text;
      throw new WooError(`WooCommerce API error ${res.status} ${res.statusText}: ${snippet}`, res.status);
    }

    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
}
