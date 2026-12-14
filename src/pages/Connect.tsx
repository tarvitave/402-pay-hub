import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

const MCP_URL = "https://mcp.x402info.com/mcp";

const tools = [
  ["validate_endpoint", "Grades a live endpoint's HTTP 402 challenge with the same nine checks as our Validator. One unpaid request; no payment is ever made."],
  ["decode_challenge", "Explains a pasted 402 response or payment-required header: networks, prices and pay-to addresses."],
  ["search_endpoints", "Searches about 50,000 paid APIs in the Coinbase x402 Bazaar and our Registry, by topic, network and price, with real 30-day usage."],
  ["get_endpoint", "Everything known about one endpoint: payment options, input schema, usage and uptime."],
  ["whats_new", "Endpoints added, removed or repriced since a date, and outages among the endpoints we monitor."],
  ["monitored_endpoints", "Our Registry with live uptime."],
  ["ecosystem_stats", "Counts by network, the spread of prices and the most-used endpoints."],
];

const prompts = [
  "Is https://example.com/api/paid a valid x402 endpoint? What does it charge?",
  "Find x402 weather APIs on Base that cost under one cent a call.",
  "What new x402 endpoints appeared this week?",
  "Decode this payment-required header and tell me what network and amount it asks for.",
  "Which x402 endpoints are used the most right now?",
];

const Connect = () => (
  <div className="min-h-screen bg-background">
    <Navbar />
    <main className="container mx-auto px-4 py-24 max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">Connect x402info to your AI assistant</h1>
      <p className="text-muted-foreground mb-8 leading-relaxed">
        The x402info MCP server lets Claude, ChatGPT and other assistants validate x402 endpoints and search the
        x402 ecosystem for you. It is free, needs no account, only reads data, and never makes a payment.
      </p>

      <div className="rounded-lg border border-border p-4 mb-10">
        <p className="text-sm text-muted-foreground mb-1">Server URL (Streamable HTTP, no authentication)</p>
        <code className="text-lg break-all">{MCP_URL}</code>
      </div>

      <div className="space-y-8">
        <section>
          <h2 className="text-2xl font-semibold mb-3">Claude</h2>
          <p className="text-muted-foreground leading-relaxed">
            In Claude (web, desktop or mobile), open Settings → Connectors → Add custom connector, enter the server
            URL above and leave authentication empty. The tools are then available in chats and in Claude Duet.
          </p>
        </section>
        <section>
          <h2 className="text-2xl font-semibold mb-3">Claude Code</h2>
          <pre className="rounded-md bg-muted p-4 overflow-x-auto text-sm"><code>claude mcp add --transport http x402info {MCP_URL}</code></pre>
        </section>
        <section>
          <h2 className="text-2xl font-semibold mb-3">ChatGPT and others</h2>
          <p className="text-muted-foreground leading-relaxed">
            In ChatGPT, turn on Developer mode (Settings → Apps &amp; Connectors → Advanced) and add the server URL as
            an app. Any client that supports remote MCP servers over Streamable HTTP can use the same URL.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-3">Tools</h2>
          <ul className="space-y-3">
            {tools.map(([name, desc]) => (
              <li key={name} className="text-muted-foreground"><code className="text-foreground">{name}</code>: {desc}</li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-3">Things to ask</h2>
          <ul className="list-disc list-inside text-muted-foreground space-y-2">
            {prompts.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </section>

        <section>
          <h2 className="text-2xl font-semibold mb-3">Data and safety</h2>
          <p className="text-muted-foreground leading-relaxed">
            Endpoint listings come from the public Coinbase x402 Bazaar, refreshed every few hours, and from our
            Registry. Validation sends one unpaid request to the URL you give and only to public internet hosts.
            Prices are what each endpoint advertises. We keep daily counts of tool use, not your requests.
            See our <a className="underline" href="/privacy">Privacy Policy</a> and <a className="underline" href="/terms">Terms</a>.
          </p>
        </section>
      </div>
    </main>
    <Footer />
  </div>
);

export default Connect;
