/**
 * Tool definitions + handlers for the WordPress MCP Server.
 *
 * Each tool is defined independently of the MCP transport so the self-test can
 * call the handlers directly (offline, in mock mode). `index.ts` registers each
 * tool on the McpServer with its zod input schema.
 */

import { z } from "zod";
import { type Config, hasWooCreds } from "./config.js";
import { WpClient, WpError } from "./wpClient.js";
import { WooClient, WooError } from "./wooClient.js";
import * as mock from "./mock.js";

/** A readable MCP tool result (compatible with the SDK's CallToolResult). */
export interface ToolResult {
  content: { type: "text"; text: string }[];
  isError?: boolean;
  [key: string]: unknown;
}

export interface ToolContext {
  cfg: Config;
  wp: WpClient;
  woo: WooClient;
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  /** zod raw shape used both for MCP registration and for direct validation. */
  inputSchema: z.ZodRawShape;
  mutating: boolean;
  woo: boolean;
  handler: (args: Record<string, unknown>, ctx: ToolContext) => Promise<ToolResult>;
}

// ---------- result helpers ----------

function text(summary: string, data?: unknown): ToolResult {
  const parts = [summary];
  if (data !== undefined) parts.push(JSON.stringify(data));
  return { content: [{ type: "text", text: parts.join("\n\n") }] };
}

function errorResult(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function readonlyBlocked(name: string): ToolResult {
  return errorResult(
    `Blocked: '${name}' modifies live data, but the server is in READ-ONLY mode (WP_MCP_READONLY=true). ` +
      `Unset WP_MCP_READONLY to allow write operations.`,
  );
}

function mockNotPerformed(name: string, echo: Record<string, unknown>): ToolResult {
  return text(
    `MOCK — '${name}' was NOT performed. No WP_URL is configured, so the server is in mock mode. ` +
      `In live mode this would modify your site. Echoing the input that would have been sent:`,
    echo,
  );
}

function wooNotConfigured(name: string): ToolResult {
  return errorResult(
    `WooCommerce not configured: '${name}' needs WOO_CONSUMER_KEY and WOO_CONSUMER_SECRET. ` +
      `Create them under WooCommerce → Settings → Advanced → REST API.`,
  );
}

/** Wrap a live client call, turning client errors into clean tool errors. */
async function guard(fn: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof WpError || err instanceof WooError) return errorResult(err.message);
    return errorResult(`Unexpected error: ${(err as Error).message}`);
  }
}

const DEFAULT_PER_PAGE = 10;

// ---------- tool definitions ----------

export const tools: ToolDef[] = [
  // ===== WordPress core: site =====
  {
    name: "wp_site_info",
    title: "WordPress site info",
    description: "Read the site's REST API root (/wp-json): name, description, URL, and available namespaces.",
    inputSchema: {},
    mutating: false,
    woo: false,
    handler: async (_args, ctx) =>
      guard(async () => {
        if (ctx.cfg.mockMode) return text("Site info (mock).", mock.MOCK_SITE_INFO);
        const data = (await ctx.wp.requestRoot("/wp-json")) as Record<string, unknown>;
        return text("Site info.", {
          name: data.name,
          description: data.description,
          url: data.url,
          home: data.home,
          namespaces: data.namespaces,
        });
      }),
  },
  {
    name: "wp_search",
    title: "Search WordPress content",
    description: "Full-text search across posts/pages (and other subtypes). Returns matches with id, title, URL and subtype.",
    inputSchema: {
      query: z.string().describe("Search term."),
      subtypes: z
        .string()
        .optional()
        .describe("Comma-separated subtypes to search, e.g. 'post,page'. Defaults to all."),
      per_page: z.number().int().min(1).max(100).optional().describe("Results per page (default 10)."),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) {
          const q = String(args.query ?? "").toLowerCase();
          const hits = mock.MOCK_SEARCH.filter((r) => r.title.toLowerCase().includes(q));
          return text(`Found ${hits.length} match(es) (mock).`, mock.paginate(hits, perPage));
        }
        const data = (await ctx.wp.request("/search", "GET", undefined, {
          search: String(args.query ?? ""),
          subtype: (args.subtypes as string) ?? "any",
          type: "post",
          per_page: perPage,
        })) as unknown[];
        return text(`Found ${data.length} match(es).`, data);
      }),
  },

  // ===== WordPress core: posts =====
  {
    name: "wp_list_posts",
    title: "List posts",
    description: "List blog posts. Filter by status and search text; supports pagination.",
    inputSchema: {
      status: z.enum(["publish", "draft", "pending", "private", "future", "any"]).optional().describe("Post status filter (default publish)."),
      search: z.string().optional().describe("Optional search term."),
      per_page: z.number().int().min(1).max(100).optional().describe("Results per page (default 10)."),
      page: z.number().int().min(1).optional().describe("Page number (default 1)."),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        const page = (args.page as number) ?? 1;
        if (ctx.cfg.mockMode) {
          let items = mock.MOCK_POSTS;
          const status = (args.status as string) ?? "publish";
          if (status !== "any") items = items.filter((p) => p.status === status);
          const search = (args.search as string)?.toLowerCase();
          if (search) items = items.filter((p) => p.title.rendered.toLowerCase().includes(search));
          const slice = mock.paginate(items, perPage, page);
          return text(`Listing ${slice.length} post(s) (mock).`, slice.map(slimPost));
        }
        const data = (await ctx.wp.request("/posts", "GET", undefined, {
          status: (args.status as string) ?? "publish",
          search: args.search as string | undefined,
          per_page: perPage,
          page,
        })) as Record<string, unknown>[];
        return text(`Listing ${data.length} post(s).`, data.map(slimPost));
      }),
  },
  {
    name: "wp_get_post",
    title: "Get a post",
    description: "Fetch a single post by id, including rendered content.",
    inputSchema: {
      id: z.number().int().describe("Post ID."),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const id = args.id as number;
        if (ctx.cfg.mockMode) {
          const post = mock.MOCK_POSTS.find((p) => p.id === id);
          if (!post) return errorResult(`No mock post with id ${id}. Try one of: ${mock.MOCK_POSTS.map((p) => p.id).join(", ")}.`);
          return text(`Post ${id} (mock).`, post);
        }
        const data = await ctx.wp.request(`/posts/${id}`, "GET");
        return text(`Post ${id}.`, data);
      }),
  },
  {
    name: "wp_create_post",
    title: "Create a post",
    description: "Create a new blog post. MODIFIES the live site. Respects WP_MCP_READONLY.",
    inputSchema: {
      title: z.string().describe("Post title."),
      content: z.string().describe("Post body (HTML or blocks)."),
      status: z.enum(["publish", "draft", "pending", "private"]).optional().describe("Status (default draft)."),
      excerpt: z.string().optional().describe("Optional excerpt."),
    },
    mutating: true,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const payload = {
          title: args.title,
          content: args.content,
          status: (args.status as string) ?? "draft",
          excerpt: args.excerpt,
        };
        if (ctx.cfg.readOnly) return readonlyBlocked("wp_create_post");
        if (ctx.cfg.mockMode) return mockNotPerformed("wp_create_post", payload);
        const data = await ctx.wp.request("/posts", "POST", payload);
        return text("Post created.", slimPost(data as Record<string, unknown>));
      }),
  },
  {
    name: "wp_update_post",
    title: "Update a post",
    description: "Update fields of an existing post by id. MODIFIES the live site. Respects WP_MCP_READONLY.",
    inputSchema: {
      id: z.number().int().describe("Post ID."),
      title: z.string().optional(),
      content: z.string().optional(),
      status: z.enum(["publish", "draft", "pending", "private"]).optional(),
      excerpt: z.string().optional(),
    },
    mutating: true,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const { id, ...fields } = args;
        const payload = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
        if (ctx.cfg.readOnly) return readonlyBlocked("wp_update_post");
        if (ctx.cfg.mockMode) return mockNotPerformed("wp_update_post", { id, ...payload });
        const data = await ctx.wp.request(`/posts/${id as number}`, "POST", payload);
        return text(`Post ${id} updated.`, slimPost(data as Record<string, unknown>));
      }),
  },
  {
    name: "wp_delete_post",
    title: "Delete a post",
    description: "Delete a post by id (trash by default, or permanently with force). MODIFIES the live site. Respects WP_MCP_READONLY.",
    inputSchema: {
      id: z.number().int().describe("Post ID."),
      force: z.boolean().optional().describe("True = permanent delete; false/omitted = move to trash."),
    },
    mutating: true,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const id = args.id as number;
        const force = (args.force as boolean) ?? false;
        if (ctx.cfg.readOnly) return readonlyBlocked("wp_delete_post");
        if (ctx.cfg.mockMode) return mockNotPerformed("wp_delete_post", { id, force });
        const data = await ctx.wp.request(`/posts/${id}`, "DELETE", undefined, { force: String(force) });
        return text(`Post ${id} ${force ? "permanently deleted" : "moved to trash"}.`, data);
      }),
  },

  // ===== WordPress core: pages =====
  {
    name: "wp_list_pages",
    title: "List pages",
    description: "List static pages. Supports status filter and pagination.",
    inputSchema: {
      status: z.enum(["publish", "draft", "pending", "private", "any"]).optional(),
      per_page: z.number().int().min(1).max(100).optional(),
      page: z.number().int().min(1).optional(),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        const page = (args.page as number) ?? 1;
        if (ctx.cfg.mockMode) {
          const slice = mock.paginate(mock.MOCK_PAGES, perPage, page);
          return text(`Listing ${slice.length} page(s) (mock).`, slice.map(slimPost));
        }
        const data = (await ctx.wp.request("/pages", "GET", undefined, {
          status: (args.status as string) ?? "publish",
          per_page: perPage,
          page,
        })) as Record<string, unknown>[];
        return text(`Listing ${data.length} page(s).`, data.map(slimPost));
      }),
  },
  {
    name: "wp_create_page",
    title: "Create a page",
    description: "Create a new static page. MODIFIES the live site. Respects WP_MCP_READONLY.",
    inputSchema: {
      title: z.string().describe("Page title."),
      content: z.string().describe("Page body (HTML or blocks)."),
      status: z.enum(["publish", "draft", "pending", "private"]).optional().describe("Status (default draft)."),
    },
    mutating: true,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const payload = { title: args.title, content: args.content, status: (args.status as string) ?? "draft" };
        if (ctx.cfg.readOnly) return readonlyBlocked("wp_create_page");
        if (ctx.cfg.mockMode) return mockNotPerformed("wp_create_page", payload);
        const data = await ctx.wp.request("/pages", "POST", payload);
        return text("Page created.", slimPost(data as Record<string, unknown>));
      }),
  },

  // ===== WordPress core: taxonomy, users, media =====
  {
    name: "wp_list_categories",
    title: "List categories",
    description: "List post categories with id, name, slug and post count.",
    inputSchema: {
      per_page: z.number().int().min(1).max(100).optional(),
      search: z.string().optional(),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) return text(`Listing ${mock.MOCK_CATEGORIES.length} categories (mock).`, mock.paginate(mock.MOCK_CATEGORIES, perPage));
        const data = (await ctx.wp.request("/categories", "GET", undefined, { per_page: perPage, search: args.search as string | undefined })) as unknown[];
        return text(`Listing ${data.length} categories.`, data);
      }),
  },
  {
    name: "wp_list_tags",
    title: "List tags",
    description: "List post tags with id, name, slug and post count.",
    inputSchema: {
      per_page: z.number().int().min(1).max(100).optional(),
      search: z.string().optional(),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) return text(`Listing ${mock.MOCK_TAGS.length} tags (mock).`, mock.paginate(mock.MOCK_TAGS, perPage));
        const data = (await ctx.wp.request("/tags", "GET", undefined, { per_page: perPage, search: args.search as string | undefined })) as unknown[];
        return text(`Listing ${data.length} tags.`, data);
      }),
  },
  {
    name: "wp_list_users",
    title: "List users",
    description: "List site users with id, name, slug and roles.",
    inputSchema: {
      per_page: z.number().int().min(1).max(100).optional(),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) return text(`Listing ${mock.MOCK_USERS.length} users (mock).`, mock.paginate(mock.MOCK_USERS, perPage));
        const data = (await ctx.wp.request("/users", "GET", undefined, { per_page: perPage })) as unknown[];
        return text(`Listing ${data.length} users.`, data);
      }),
  },
  {
    name: "wp_list_media",
    title: "List media",
    description: "List media library items with id, title, mime type and source URL.",
    inputSchema: {
      per_page: z.number().int().min(1).max(100).optional(),
    },
    mutating: false,
    woo: false,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) return text(`Listing ${mock.MOCK_MEDIA.length} media items (mock).`, mock.paginate(mock.MOCK_MEDIA, perPage));
        const data = (await ctx.wp.request("/media", "GET", undefined, { per_page: perPage })) as unknown[];
        return text(`Listing ${data.length} media items.`, data);
      }),
  },

  // ===== WooCommerce: products =====
  {
    name: "woo_list_products",
    title: "List WooCommerce products",
    description: "List store products. Supports search and pagination. Requires WooCommerce credentials in live mode.",
    inputSchema: {
      search: z.string().optional(),
      per_page: z.number().int().min(1).max(100).optional(),
    },
    mutating: false,
    woo: true,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) {
          let items = mock.MOCK_PRODUCTS;
          const search = (args.search as string)?.toLowerCase();
          if (search) items = items.filter((p) => p.name.toLowerCase().includes(search));
          return text(`Listing ${items.length} product(s) (mock).`, mock.paginate(items, perPage));
        }
        if (!hasWooCreds(ctx.cfg)) return wooNotConfigured("woo_list_products");
        const data = (await ctx.woo.request("/products", "GET", undefined, { search: args.search as string | undefined, per_page: perPage })) as unknown[];
        return text(`Listing ${data.length} product(s).`, data);
      }),
  },
  {
    name: "woo_get_product",
    title: "Get a WooCommerce product",
    description: "Fetch a single product by id. Requires WooCommerce credentials in live mode.",
    inputSchema: {
      id: z.number().int().describe("Product ID."),
    },
    mutating: false,
    woo: true,
    handler: async (args, ctx) =>
      guard(async () => {
        const id = args.id as number;
        if (ctx.cfg.mockMode) {
          const p = mock.MOCK_PRODUCTS.find((x) => x.id === id);
          if (!p) return errorResult(`No mock product with id ${id}. Try one of: ${mock.MOCK_PRODUCTS.map((x) => x.id).join(", ")}.`);
          return text(`Product ${id} (mock).`, p);
        }
        if (!hasWooCreds(ctx.cfg)) return wooNotConfigured("woo_get_product");
        const data = await ctx.woo.request(`/products/${id}`, "GET");
        return text(`Product ${id}.`, data);
      }),
  },
  {
    name: "woo_create_product",
    title: "Create a WooCommerce product",
    description: "Create a new product. MODIFIES the live store. Respects WP_MCP_READONLY. Requires WooCommerce credentials in live mode.",
    inputSchema: {
      name: z.string().describe("Product name."),
      type: z.enum(["simple", "grouped", "external", "variable"]).optional().describe("Product type (default simple)."),
      regular_price: z.string().optional().describe("Regular price as a string, e.g. '19.99'."),
      description: z.string().optional(),
      status: z.enum(["publish", "draft", "pending", "private"]).optional().describe("Status (default draft)."),
    },
    mutating: true,
    woo: true,
    handler: async (args, ctx) =>
      guard(async () => {
        const payload = {
          name: args.name,
          type: (args.type as string) ?? "simple",
          regular_price: args.regular_price,
          description: args.description,
          status: (args.status as string) ?? "draft",
        };
        if (ctx.cfg.readOnly) return readonlyBlocked("woo_create_product");
        if (ctx.cfg.mockMode) return mockNotPerformed("woo_create_product", payload);
        if (!hasWooCreds(ctx.cfg)) return wooNotConfigured("woo_create_product");
        const data = await ctx.woo.request("/products", "POST", payload);
        return text("Product created.", data);
      }),
  },
  {
    name: "woo_update_product",
    title: "Update a WooCommerce product",
    description: "Update fields of an existing product by id. MODIFIES the live store. Respects WP_MCP_READONLY. Requires WooCommerce credentials in live mode.",
    inputSchema: {
      id: z.number().int().describe("Product ID."),
      name: z.string().optional(),
      regular_price: z.string().optional(),
      description: z.string().optional(),
      status: z.enum(["publish", "draft", "pending", "private"]).optional(),
    },
    mutating: true,
    woo: true,
    handler: async (args, ctx) =>
      guard(async () => {
        const { id, ...fields } = args;
        const payload = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
        if (ctx.cfg.readOnly) return readonlyBlocked("woo_update_product");
        if (ctx.cfg.mockMode) return mockNotPerformed("woo_update_product", { id, ...payload });
        if (!hasWooCreds(ctx.cfg)) return wooNotConfigured("woo_update_product");
        const data = await ctx.woo.request(`/products/${id as number}`, "PUT", payload);
        return text(`Product ${id} updated.`, data);
      }),
  },

  // ===== WooCommerce: orders =====
  {
    name: "woo_list_orders",
    title: "List WooCommerce orders",
    description: "List store orders. Filter by status; supports pagination. Requires WooCommerce credentials in live mode.",
    inputSchema: {
      status: z.enum(["any", "pending", "processing", "on-hold", "completed", "cancelled", "refunded", "failed"]).optional(),
      per_page: z.number().int().min(1).max(100).optional(),
    },
    mutating: false,
    woo: true,
    handler: async (args, ctx) =>
      guard(async () => {
        const perPage = (args.per_page as number) ?? DEFAULT_PER_PAGE;
        if (ctx.cfg.mockMode) {
          let items = mock.MOCK_ORDERS;
          const status = args.status as string | undefined;
          if (status && status !== "any") items = items.filter((o) => o.status === status);
          return text(`Listing ${items.length} order(s) (mock).`, mock.paginate(items, perPage));
        }
        if (!hasWooCreds(ctx.cfg)) return wooNotConfigured("woo_list_orders");
        const data = (await ctx.woo.request("/orders", "GET", undefined, { status: args.status as string | undefined, per_page: perPage })) as unknown[];
        return text(`Listing ${data.length} order(s).`, data);
      }),
  },
  {
    name: "woo_get_order",
    title: "Get a WooCommerce order",
    description: "Fetch a single order by id, including line items and billing. Requires WooCommerce credentials in live mode.",
    inputSchema: {
      id: z.number().int().describe("Order ID."),
    },
    mutating: false,
    woo: true,
    handler: async (args, ctx) =>
      guard(async () => {
        const id = args.id as number;
        if (ctx.cfg.mockMode) {
          const o = mock.MOCK_ORDERS.find((x) => x.id === id);
          if (!o) return errorResult(`No mock order with id ${id}. Try one of: ${mock.MOCK_ORDERS.map((x) => x.id).join(", ")}.`);
          return text(`Order ${id} (mock).`, o);
        }
        if (!hasWooCreds(ctx.cfg)) return wooNotConfigured("woo_get_order");
        const data = await ctx.woo.request(`/orders/${id}`, "GET");
        return text(`Order ${id}.`, data);
      }),
  },
];

// ---------- shaping helpers ----------

/** Reduce a WP post/page object to the fields worth showing in a list. */
function slimPost(p: Record<string, unknown>): Record<string, unknown> {
  const title = p.title as { rendered?: string } | undefined;
  const excerpt = p.excerpt as { rendered?: string } | undefined;
  return {
    id: p.id,
    status: p.status,
    date: p.date,
    title: title?.rendered ?? p.title,
    excerpt: excerpt?.rendered,
    link: p.link,
  };
}

/** Build the tool execution context from config. */
export function makeContext(cfg: Config): ToolContext {
  return { cfg, wp: new WpClient(cfg), woo: new WooClient(cfg) };
}
