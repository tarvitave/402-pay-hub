Version 2 of x402 changed how payment data travels over HTTP, how networks are named, and how the protocol is extended. The first v2 TypeScript packages were published to npm in December 2025. If you built against v1, these are the differences that will affect your code.

## Payment data moved into headers

In v1, a server described its price in the JSON body of the 402 response. The client paid with an `X-PAYMENT` header and got its receipt in `X-PAYMENT-RESPONSE`.

Version 2 uses three headers, each holding base64-encoded JSON:

- `PAYMENT-REQUIRED`: sent by the server with the 402 status. It lists what the server accepts.
- `PAYMENT-SIGNATURE`: sent by the client with the retried request. It carries the signed payment.
- `PAYMENT-RESPONSE`: sent by the server with the result. It carries the settlement details, including the transaction hash.

Because the price is in a header, the response body is free for something else, such as a paywall page for people using a browser.

## Networks have standard names

Version 1 used short names such as `base-sepolia`. Version 2 uses [CAIP-2](https://chainagnostic.org/CAIPs/caip-2) identifiers, which combine a namespace and a chain reference. Base Sepolia is `eip155:84532`, and Base mainnet is `eip155:8453`. Every chain has one unambiguous name, so nobody has to maintain a list of nicknames.

## The message format is tidier

A decoded v2 challenge looks like this:

```json
{
  "x402Version": 2,
  "resource": {
    "url": "https://api.example.com/premium-data",
    "description": "Access to premium market data",
    "mimeType": "application/json"
  },
  "accepts": [
    {
      "scheme": "exact",
      "network": "eip155:84532",
      "amount": "10000",
      "asset": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
      "payTo": "0x209693Bc6afc0C5328bA36FaF03C514EF312287C",
      "maxTimeoutSeconds": 60,
      "extra": { "name": "USDC", "version": "2" }
    }
  ]
}
```

The resource is described once, instead of being repeated for every payment option. The v1 field `maxAmountRequired` is now `amount`. The client also sends back the option it picked, in a field called `accepted`, so the server can see exactly which terms were signed.

## More ways to charge

The `exact` scheme charges a fixed amount per request. The specification now also covers `upto`, where the client authorizes a maximum and the seller settles the actual usage, and `batch-settlement`, where many small charges are redeemed together. Support differs by network, so check that your client, server and facilitator all handle the pair you want.

## Extensions have a defined place

Optional features now go in an `extensions` object. Servers advertise the extensions they support, and clients echo them back. New features can be added without changing the core message.

## Moving from v1

1. Replace the old `x402-*` packages with the `@x402/*` ones.
2. Change network names to CAIP-2 identifiers.
3. Update any code that reads the challenge from the response body or sets `X-PAYMENT` itself.
4. Test on a testnet before switching a production route.

Our [validator](/validator) reads a live endpoint's challenge and reports what is missing. The full text is in the [v2 specification](https://github.com/x402-foundation/x402/blob/main/specs/x402-specification-v2.md).
