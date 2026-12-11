/**
 * Minimal WordPress core REST client using the built-in global fetch (Node 18+).
 *
 * Auth: HTTP Basic with a WordPress Application Password
 * (base64("username:app_password")). Base path: /wp-json/wp/v2.
 */

import type { Config } from "./config.js";

const WP_BASE = "/wp-json/wp/v2";

export class WpError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "WpError";
  }
}

function basicAuthHeader(cfg: Config): string {
  const token = Buffer.from(`${cfg.wpUsername}:${cfg.wpAppPassword}`).toString("base64");
  return `Basic ${token}`;
}

export class WpClient {
  constructor(private readonly cfg: Config) {}

  /** Raw request against the site root (used for /wp-json discovery). */
  async requestRoot(path: string): Promise<unknown> {
    return this.doFetch(`${this.cfg.wpUrl}${path}`, "GET");
  }

  /** Request against the wp/v2 namespace. `path` begins with "/". */
  async request(
    path: string,
    method: "GET" | "POST" | "DELETE" = "GET",
    body?: unknown,
    query?: Record<string, string | number | undefined>,
  ): Promise<unknown> {
    const url = new URL(`${this.cfg.wpUrl}${WP_BASE}${path}`);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
      }
    }
    return this.doFetch(url.toString(), method, body);
  }

  private async doFetch(url: string, method: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = {
      Authorization: basicAuthHeader(this.cfg),
      Accept: "application/json",
    };
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    let res: Response;
    try {
      res = await fetch(url, init);
    } catch (err) {
      throw new WpError(`Network error contacting WordPress at ${url}: ${(err as Error).message}`);
    }

    const text = await res.text();
    if (!res.ok) {
      const snippet = text.length > 400 ? `${text.slice(0, 400)}…` : text;
      throw new WpError(`WordPress API error ${res.status} ${res.statusText}: ${snippet}`, res.status);
    }

    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
}
