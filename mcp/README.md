# zh-events MCP server

Lets Claude answer questions about the events in this app. Runs on your own
computer (Node 24+), is started by Claude, and reads from the deployed app's API.

```sh
npm ci
```

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`, then
quit and reopen Claude:

```json
{
  "mcpServers": {
    "zh-events": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/zh-events/mcp/src/index.ts"],
      "env": { "ZH_EVENTS_URL": "http://your-nas:8420" }
    }
  }
}
```

Use a direct address: one behind a login page such as Cloudflare Access won't work.
