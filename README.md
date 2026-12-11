# WordPress MCP Server

![MCP](https://img.shields.io/badge/MCP-Model_Context_Protocol-0A0A0A?style=flat&logo=anthropic&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Node](https://img.shields.io/badge/Node-%E2%89%A518-339933?style=flat&logo=nodedotjs&logoColor=white)
![19 tools](https://img.shields.io/badge/tools-19-5A4FCF?style=flat)
![License: MIT](https://img.shields.io/badge/license-MIT-green?style=flat)
![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat)

> An AI Pod by DMAI — the AI studio at DM WebSoft.

**Let Claude read and manage your WordPress & WooCommerce site — in plain English.**

A [Model Context Protocol](https://modelcontextprotocol.io) server that connects Claude (or any MCP client) to a WordPress site over the WordPress REST API. Ask for your latest drafts, publish a post, spin up a page, check WooCommerce orders, or update a product price — in natural language — and Claude does it through typed, permission-aware tools.

Built on the official [`@modelcontextprotocol/sdk`](https://www.npmjs.com/package/@modelcontextprotocol/sdk) with the **stdio** transport. TypeScript, ESM, Node 18+.

---

## What it does

19 tools, grouped:

**Content**
- `wp_site_info` — read the REST root (name, description, URL, namespaces)
- `wp_search` — full-text search across posts/pages
- `wp_list_posts` · `wp_get_post` · `wp_create_post` · `wp_update_post` · `wp_delete_post`
- `wp_list_pages` · `wp_create_page`

**Taxonomy**
- `wp_list_categories` · `wp_list_tags`

**Users & media**
- `wp_list_users` · `wp_list_media`

**WooCommerce**
- `woo_list_products` · `woo_get_product` · `woo_create_product` · `woo_update_product`
- `woo_list_orders` · `woo_get_order`

Tools that create, update, or delete are clearly marked and modify your **live** site.

---

## Quickstart — one command, no clone, no install

Run the latest straight from GitHub. It builds on first run; with no `WP_URL` it starts in **mock mode** so you can try it instantly:

```bash
npx -y github:DM-WebSoft-LLP/wordpress-mcp
```

Add it to **Claude Desktop** (`claude_desktop_config.json`) or **Claude Code** (`.mcp.json`):

```json
{
  "mcpServers": {
    "wordpress": {
      "command": "npx",
      "args": ["-y", "github:DM-WebSoft-LLP/wordpress-mcp"],
      "env": {
        "WP_URL": "https://your-site.com",
        "WP_USERNAME": "admin",
        "WP_APP_PASSWORD": "xxxx xxxx xxxx xxxx"
      }
    }
  }
}
```

Restart the client and ask: *"List my 5 most recent draft posts."*

### Other ways to run it

<details>
<summary><b>Local build</b></summary>

```bash
git clone https://github.com/DM-WebSoft-LLP/wordpress-mcp.git
cd wordpress-mcp && npm install && npm run build
node build/index.js        # point the client's command/args at this absolute path
```
</details>

<details>
<summary><b>Docker</b></summary>

```bash
docker build -t wordpress-mcp .
docker run -i --rm \
  -e WP_URL=https://your-site.com \
  -e WP_USERNAME=admin \
  -e WP_APP_PASSWORD="xxxx xxxx xxxx xxxx" \
  wordpress-mcp
```
</details>

<details>
<summary><b>Smithery</b></summary>

One-click install on [smithery.ai](https://smithery.ai) — configured via <a href="smithery.yaml"><code>smithery.yaml</code></a>.
</details>

---

## Zero-setup demo

Leave `WP_URL` **unset** and the server runs in **mock mode**: read tools return realistic bundled sample data, and write tools return a clear "mock — not performed" result. Great for trying it out with no WordPress site at all.

```bash
# Run against bundled sample data:
node build/index.js      # no WP_URL -> mock mode

# Offline self-test (no network, no env, no live MCP session):
npm run selftest         # prints "SELFTEST OK"
```

---

## Get your credentials

**WordPress Application Password** (for `wp_*` tools)
1. In wp-admin, go to **Users → Profile** (your user).
2. Scroll to **Application Passwords**, enter a name (e.g. `MCP`), click **Add New Application Password**.
3. Copy the generated password (shown with spaces — that's fine) into `WP_APP_PASSWORD`.

Requires HTTPS and WordPress 5.6+. The server authenticates with HTTP Basic auth.

**WooCommerce REST keys** (for `woo_*` tools)
1. Go to **WooCommerce → Settings → Advanced → REST API**.
2. **Add key**, give it Read/Write permission, and copy the **Consumer key** / **Consumer secret**.
3. Set them as `WOO_CONSUMER_KEY` and `WOO_CONSUMER_SECRET`.

If the Woo keys are missing (and you're not in mock mode), the `woo_*` tools return a clear "WooCommerce not configured" message — the WordPress tools still work.

---

## Safety

- **`WP_MCP_READONLY=true`** disables every mutating tool (`*_create_*`, `*_update_*`, `*_delete_*`). They return a clear blocked message instead of touching your site. Start here if you just want Claude to *read*.
- Create / update / delete tools modify the **live site**. `wp_delete_post` trashes by default and only hard-deletes when you pass `force: true`.
- Credentials live in the MCP client's `env` block and are sent only to your own `WP_URL` over HTTPS.

---

## What it does / does NOT do

| Does | Does NOT |
| --- | --- |
| Read posts, pages, categories, tags, users, media | Install or update plugins/themes |
| Create / update / delete posts and pages | Edit site files or run PHP |
| Full-text search | Manage WordPress multisite networks |
| List & read WooCommerce products and orders | Process payments or refunds |
| Create & update WooCommerce products | Delete products or orders |
| Honor a global read-only switch | Bypass WordPress user capabilities (your credentials' permissions still apply) |

It is a thin, honest wrapper over the WordPress & WooCommerce REST APIs — nothing more, nothing hidden.

---

## Development

```bash
npm run build      # compile TypeScript -> build/
npm run start      # run the server over stdio
npm run selftest   # offline mock-mode self-test
```

Source layout: `src/index.ts` (bootstrap + tool registration), `src/tools.ts` (tool defs + handlers), `src/wpClient.ts` / `src/wooClient.ts` (REST clients), `src/mock.ts` (sample data), `src/config.ts` (env), `src/selftest.ts`.

---

## Want more?

Want a custom MCP server for your own stack, or your WordPress built and managed? DM WebSoft → **[dmwebsoft.com](https://www.dmwebsoft.com)**.

📞 ✉️ bhargav@dmwebsoft.com · 💬 WhatsApp [+91 97128 00450](https://wa.me/919712800450)

---

*Built by DMAI — the AI studio at DM WebSoft.*
