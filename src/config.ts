/**
 * Environment configuration for the WordPress MCP Server.
 *
 * When WP_URL is unset the server runs in MOCK mode: read tools return bundled
 * sample data and write tools return a clear "mock — not performed" result.
 * This makes the server fully testable offline with zero setup.
 */

export interface Config {
  /** Base site URL, trailing slash trimmed. Empty string when in mock mode. */
  wpUrl: string;
  wpUsername: string;
  wpAppPassword: string;
  wooConsumerKey: string;
  wooConsumerSecret: string;
  /** When true, all mutating tools are disabled. */
  readOnly: boolean;
  /** True when WP_URL is unset — bundled sample data is served instead. */
  mockMode: boolean;
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const wpUrl = trimTrailingSlash((env.WP_URL ?? "").trim());
  return {
    wpUrl,
    wpUsername: (env.WP_USERNAME ?? "").trim(),
    // WordPress shows app passwords with spaces; they are safe to keep or strip.
    wpAppPassword: (env.WP_APP_PASSWORD ?? "").trim(),
    wooConsumerKey: (env.WOO_CONSUMER_KEY ?? "").trim(),
    wooConsumerSecret: (env.WOO_CONSUMER_SECRET ?? "").trim(),
    readOnly: /^(1|true|yes|on)$/i.test((env.WP_MCP_READONLY ?? "").trim()),
    mockMode: wpUrl === "",
  };
}

/** True when WooCommerce REST credentials are present. */
export function hasWooCreds(cfg: Config): boolean {
  return cfg.wooConsumerKey !== "" && cfg.wooConsumerSecret !== "";
}
