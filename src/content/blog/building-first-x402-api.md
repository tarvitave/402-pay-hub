This tutorial puts a price on one Express route. When you're done, a request without payment gets a 402 response, and a request with a valid payment gets the data. It uses a test network, so no real money is involved.

## What you need

- A current version of Node.js
- An Ethereum-style wallet address to receive payments
- For the client, a separate test wallet holding test USDC on Base Sepolia

Never use a wallet that holds real funds for testing.

## 1. Install the packages

```bash
npm install express @x402/core @x402/evm @x402/express
```

## 2. Write the server

Save this as `server.ts`:

```typescript
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";

const payTo = process.env.EVM_ADDRESS as `0x${string}`;
const facilitator = new HTTPFacilitatorClient({
  url: "https://x402.org/facilitator",
});

const app = express();

app.use(
  paymentMiddleware(
    {
      "GET /weather": {
        accepts: [
          {
            scheme: "exact",
            price: "$0.001",
            network: "eip155:84532",
            payTo,
          },
        ],
        description: "Weather data",
        mimeType: "application/json",
      },
    },
    new x402ResourceServer(facilitator).register(
      "eip155:84532",
      new ExactEvmScheme(),
    ),
  ),
);

app.get("/weather", (req, res) => {
  res.json({ weather: "sunny", temperature: 70 });
});

app.listen(4021);
```

Three parts do the work:

- **The route table** sets the price. `eip155:84532` is Base Sepolia, a test network.
- **The facilitator** verifies and settles payments, so your server doesn't need to run blockchain software.
- **The scheme** says how money moves. `exact` charges a fixed amount.

Your own route handler doesn't change.

## 3. Check the 402

Start the server, then request the route without paying:

```bash
EVM_ADDRESS=0xYourAddress npx tsx server.ts
curl -i http://localhost:4021/weather
```

You should see `402 Payment Required` and a `PAYMENT-REQUIRED` header. The header is base64-encoded JSON containing your price, network and address.

## 4. Pay for it

Install the client packages:

```bash
npm install @x402/fetch viem
```

Save this as `client.ts`:

```typescript
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";

const signer = privateKeyToAccount(
  process.env.EVM_PRIVATE_KEY as `0x${string}`,
);

const client = new x402Client();
client.setSpendControls({ maxAmountPerPayment: "$0.01" });
client.register("eip155:*", new ExactEvmScheme(signer));

const fetchWithPayment = wrapFetchWithPayment(fetch, client);
const response = await fetchWithPayment("http://localhost:4021/weather");
console.log(await response.json());
```

Run it with `npx tsx client.ts` and the test wallet's key in `EVM_PRIVATE_KEY`. The wrapped `fetch` sees the 402, signs a payment and retries. The spending limit stops it from paying more than you intended.

## Before you charge real money

- **Choose a production facilitator.** The x402 project says not to assume that the public x402.org facilitator is suitable for mainnet.
- **Change the network** to a mainnet such as `eip155:8453` (Base).
- **Keep keys out of your code.** The server needs only a receiving address, never a private key.
- **Decide what happens when settlement fails** after your handler has already done its work.
- **Check your live endpoint** with our [validator](/validator).

This follows the official [Express](https://github.com/x402-foundation/x402/tree/main/examples/typescript/servers/express) and [fetch](https://github.com/x402-foundation/x402/tree/main/examples/typescript/clients/fetch) examples, which also show Solana. For other frameworks, see our [tutorials](/tutorials).
