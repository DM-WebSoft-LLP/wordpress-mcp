/**
 * Offline self-test for the WordPress MCP Server.
 *
 * Exercises the tool layer directly in MOCK mode — no network, no env, no MCP
 * stdio session (so it is safe to run in CI). Prints "SELFTEST OK" and exits 0
 * on success, non-zero on any failure.
 */

import { loadConfig } from "./config.js";
import { makeContext, tools, type ToolResult } from "./tools.js";

function find(name: string) {
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`Tool not found: ${name}`);
  return tool;
}

function textOf(result: ToolResult): string {
  return result.content.map((c) => c.text).join("\n");
}

let failures = 0;
function check(label: string, cond: boolean): void {
  if (cond) {
    console.log(`  ok   ${label}`);
  } else {
    console.error(`  FAIL ${label}`);
    failures++;
  }
}

async function run(): Promise<void> {
  console.log("WordPress MCP Server self-test (mock mode)\n");

  // Force mock mode by passing an env without WP_URL.
  const mockCfg = loadConfig({ WP_MCP_READONLY: "false" } as NodeJS.ProcessEnv);
  const ctx = makeContext(mockCfg);
  check("config resolves to mock mode when WP_URL is unset", mockCfg.mockMode === true);
  check("registered tool count is 19", tools.length === 19);

  // wp_site_info returns the mock site.
  const site = await find("wp_site_info").handler({}, ctx);
  const siteText = textOf(site);
  check("wp_site_info returns content", site.content.length > 0 && !site.isError);
  check("wp_site_info mentions the demo site name", siteText.includes("DMAI Demo Store"));

  // wp_list_posts returns published mock posts (2 of 3 are published).
  const posts = await find("wp_list_posts").handler({}, ctx);
  const postsText = textOf(posts);
  check("wp_list_posts returns content", posts.content.length > 0 && !posts.isError);
  check("wp_list_posts lists 2 published posts by default", postsText.includes("Listing 2 post(s)"));
  check("wp_list_posts includes a known post title", postsText.includes("Headless WordPress"));

  // wp_list_posts with status 'any' should include the draft (3 total).
  const allPosts = await find("wp_list_posts").handler({ status: "any" }, ctx);
  check("wp_list_posts status=any lists all 3 posts", textOf(allPosts).includes("Listing 3 post(s)"));

  // wp_create_post in mock mode -> "mock — not performed".
  const created = await find("wp_create_post").handler({ title: "Hello", content: "<p>Hi</p>" }, ctx);
  const createdText = textOf(created);
  check("wp_create_post is echoed as mock-not-performed", createdText.includes("MOCK") && createdText.includes("NOT performed"));
  check("wp_create_post echoes the submitted title", createdText.includes("Hello"));

  // woo_list_products returns mock products.
  const products = await find("woo_list_products").handler({}, ctx);
  const productsText = textOf(products);
  check("woo_list_products returns content", products.content.length > 0 && !products.isError);
  check("woo_list_products lists 2 products", productsText.includes("Listing 2 product(s)"));

  // woo_list_orders filters by status in mock mode.
  const orders = await find("woo_list_orders").handler({ status: "completed" }, ctx);
  check("woo_list_orders status=completed returns 1 order", textOf(orders).includes("Listing 1 order(s)"));

  // READ-ONLY mode blocks mutating tools.
  const roCfg = loadConfig({ WP_MCP_READONLY: "true" } as NodeJS.ProcessEnv);
  const roCtx = makeContext(roCfg);
  check("config resolves readOnly=true", roCfg.readOnly === true);
  const blocked = await find("wp_create_post").handler({ title: "Blocked", content: "x" }, roCtx);
  check("wp_create_post is blocked when WP_MCP_READONLY=true", blocked.isError === true && textOf(blocked).includes("READ-ONLY"));
  const blockedWoo = await find("woo_create_product").handler({ name: "Blocked" }, roCtx);
  check("woo_create_product is blocked when WP_MCP_READONLY=true", blockedWoo.isError === true && textOf(blockedWoo).includes("READ-ONLY"));

  console.log("");
  if (failures === 0) {
    console.log("SELFTEST OK");
    process.exit(0);
  } else {
    console.error(`SELFTEST FAILED: ${failures} check(s) failed.`);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("SELFTEST FAILED with exception:", err);
  process.exit(1);
});
