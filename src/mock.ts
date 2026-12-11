/**
 * Bundled sample data for MOCK mode (no WP_URL set).
 *
 * The shapes mirror real WordPress / WooCommerce REST API responses closely
 * enough to make the tools useful for demos and fully testable offline.
 */

export const MOCK_SITE_INFO = {
  name: "DMAI Demo Store",
  description: "A sample WordPress + WooCommerce site served by the mock layer.",
  url: "https://demo.example.com",
  home: "https://demo.example.com",
  gmt_offset: 0,
  timezone_string: "UTC",
  namespaces: ["oembed/1.0", "wp/v2", "wc/v3"],
  _mock: true,
};

export const MOCK_POSTS = [
  {
    id: 101,
    date: "2026-11-02T09:30:00",
    status: "publish",
    link: "https://demo.example.com/why-headless-wordpress/",
    title: { rendered: "Why Headless WordPress Wins in 2026" },
    excerpt: { rendered: "<p>Decoupled front-ends, faster sites, happier editors.</p>" },
    content: { rendered: "<p>Full article body about headless WordPress...</p>" },
    author: 1,
    categories: [4],
    tags: [12, 15],
  },
  {
    id: 102,
    date: "2026-10-18T14:10:00",
    status: "publish",
    link: "https://demo.example.com/woocommerce-speed/",
    title: { rendered: "5 Ways to Speed Up WooCommerce Checkout" },
    excerpt: { rendered: "<p>Trim plugins, cache smart, and ship faster carts.</p>" },
    content: { rendered: "<p>Full article body about WooCommerce speed...</p>" },
    author: 2,
    categories: [4],
    tags: [12],
  },
  {
    id: 103,
    date: "2026-09-30T08:00:00",
    status: "draft",
    link: "https://demo.example.com/?p=103",
    title: { rendered: "Draft: Migrating 100k Products Safely" },
    excerpt: { rendered: "<p>A field guide to large catalog migrations.</p>" },
    content: { rendered: "<p>Draft body...</p>" },
    author: 1,
    categories: [4],
    tags: [],
  },
];

export const MOCK_PAGES = [
  {
    id: 2,
    status: "publish",
    link: "https://demo.example.com/about/",
    title: { rendered: "About" },
    excerpt: { rendered: "<p>Who we are.</p>" },
  },
  {
    id: 7,
    status: "publish",
    link: "https://demo.example.com/contact/",
    title: { rendered: "Contact" },
    excerpt: { rendered: "<p>Get in touch.</p>" },
  },
];

export const MOCK_CATEGORIES = [
  { id: 1, name: "Uncategorized", slug: "uncategorized", count: 0 },
  { id: 4, name: "Guides", slug: "guides", count: 12 },
  { id: 5, name: "Case Studies", slug: "case-studies", count: 6 },
];

export const MOCK_TAGS = [
  { id: 12, name: "wordpress", slug: "wordpress", count: 20 },
  { id: 15, name: "headless", slug: "headless", count: 4 },
  { id: 18, name: "performance", slug: "performance", count: 9 },
];

export const MOCK_USERS = [
  { id: 1, name: "Site Admin", slug: "admin", roles: ["administrator"] },
  { id: 2, name: "Priya Editor", slug: "priya", roles: ["editor"] },
];

export const MOCK_MEDIA = [
  {
    id: 501,
    date: "2026-11-02T09:28:00",
    title: { rendered: "hero-headless" },
    media_type: "image",
    mime_type: "image/webp",
    source_url: "https://demo.example.com/wp-content/uploads/2026/11/hero-headless.webp",
  },
  {
    id: 502,
    date: "2026-10-18T14:05:00",
    title: { rendered: "checkout-chart" },
    media_type: "image",
    mime_type: "image/png",
    source_url: "https://demo.example.com/wp-content/uploads/2026/10/checkout-chart.png",
  },
];

export const MOCK_SEARCH = [
  { id: 101, title: "Why Headless WordPress Wins in 2026", url: "https://demo.example.com/why-headless-wordpress/", type: "post", subtype: "post" },
  { id: 2, title: "About", url: "https://demo.example.com/about/", type: "post", subtype: "page" },
];

export const MOCK_PRODUCTS = [
  {
    id: 2001,
    name: "DMAI Starter Theme License",
    type: "simple",
    status: "publish",
    regular_price: "49.00",
    price: "49.00",
    sku: "DMAI-THEME-STD",
    stock_status: "instock",
    permalink: "https://demo.example.com/product/dmai-starter-theme/",
  },
  {
    id: 2002,
    name: "WooCommerce Speed Audit",
    type: "simple",
    status: "publish",
    regular_price: "199.00",
    price: "149.00",
    sku: "DMAI-AUDIT-WOO",
    stock_status: "instock",
    permalink: "https://demo.example.com/product/woocommerce-speed-audit/",
  },
];

export const MOCK_ORDERS = [
  {
    id: 3001,
    status: "processing",
    currency: "USD",
    total: "149.00",
    date_created: "2026-12-01T11:12:00",
    billing: { first_name: "Omar", last_name: "Mihyar", email: "buyer@example.com" },
    line_items: [{ name: "WooCommerce Speed Audit", quantity: 1, total: "149.00" }],
  },
  {
    id: 3002,
    status: "completed",
    currency: "USD",
    total: "49.00",
    date_created: "2026-11-28T16:40:00",
    billing: { first_name: "Keith", last_name: "Martin", email: "buyer2@example.com" },
    line_items: [{ name: "DMAI Starter Theme License", quantity: 1, total: "49.00" }],
  },
];

/** Helper: a filtered/limited slice that mimics WP's search + per_page behaviour. */
export function paginate<T>(items: T[], perPage = 10, page = 1): T[] {
  const start = (Math.max(1, page) - 1) * perPage;
  return items.slice(start, start + perPage);
}
