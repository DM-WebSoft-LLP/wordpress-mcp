#!/usr/bin/env node
/**
 * WordPress MCP Server — entry point.
 *
 * An AI Pod by DMAI, the AI studio at DM WebSoft.
 * Lets Claude (or any MCP client) read and manage a WordPress + WooCommerce
 * site in natural language over the WordPress REST API, via stdio transport.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { makeContext, tools } from "./tools.js";

async function main(): Promise<void> {
  const cfg = loadConfig();
  const ctx = makeContext(cfg);

  const server = new McpServer({
    name: "wordpress-mcp",
    version: "0.1.0",
  });

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
        annotations: {
          readOnlyHint: !tool.mutating,
          destructiveHint: tool.name.includes("delete"),
          openWorldHint: true,
        },
      },
      // The SDK validates args against the zod shape before calling us.
      async (args: Record<string, unknown>) => {
        const result = await tool.handler(args ?? {}, ctx);
        return result;
      },
    );
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Diagnostics go to stderr so they never corrupt the stdio JSON-RPC stream.
  const mode = cfg.mockMode ? "MOCK (no WP_URL set)" : `LIVE (${cfg.wpUrl})`;
  const ro = cfg.readOnly ? " [READ-ONLY]" : "";
  process.stderr.write(`WordPress MCP Server running on stdio — mode: ${mode}${ro}. ${tools.length} tools registered.\n`);
}

main().catch((err) => {
  process.stderr.write(`Fatal error starting WordPress MCP Server: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
