import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { EventsApi } from "./api.ts";
import { createServer } from "./server.ts";

// stdout carries the MCP protocol, so diagnostics go to stderr only.
const url = process.env.ZH_EVENTS_URL;
if (!url) {
  console.error("[zh-events-mcp] ZH_EVENTS_URL is not set (e.g. http://my-nas:8420)");
  process.exit(1);
}
await createServer(new EventsApi(url)).connect(new StdioServerTransport());
