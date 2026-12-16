If you want to charge for an API by the request, you have three broad choices: stablecoins, the Lightning Network, or cards. They differ in cost, in who can pay, and in how well x402 supports them.

## Stablecoins

This is what x402 is mostly used with today. The client signs an authorization for an exact amount of a token such as USDC, and a facilitator submits it to the blockchain.

**Strengths**

- Prices are in dollars, so a one-cent request stays one cent.
- With the usual `exact` payments on Ethereum-style networks, the payer signs a message and the facilitator submits the transaction, so the payer doesn't need a separate token for network fees.
- Buyers don't need an account with the seller.

**Weaknesses**

- Buyers need a funded wallet.
- Network fees vary. Somebody pays them, even when it isn't the buyer.
- Transactions are public.
- Tax and accounting are your responsibility.

## Lightning Network

Lightning moves bitcoin through payment channels instead of recording each payment on the blockchain. It was designed for small, fast payments.

**Strengths**

- Fees are typically very low, even for tiny amounts.
- Payments usually complete in seconds.

**Weaknesses**

- Prices are in bitcoin, so the dollar value moves.
- Running a node means managing channels and liquidity, unless you use a hosted service.

Lightning has its own protocol for paid HTTP requests, called L402. It also uses the 402 status code, but it's separate from x402, and a client for one won't work with the other. See [x402 vs L402](/compare/x402-vs-l402).

## Cards

**Strengths**

- Nearly everybody can already pay this way.
- Refunds, disputes and tax tools are mature.

**Weaknesses**

- Pricing usually combines a percentage with a fixed fee. At an illustrative 2.9% plus 30 cents, a one-cent sale loses money, and so does a 30-cent one.
- Buyers need an account and a checkout page.

Card businesses usually get around the fixed fee by selling prepaid credit or billing monthly. That works well when the same customers return. See [x402 vs Stripe](/compare/x402-vs-stripe).

## Which to choose

- **Software or AI agents paying per request:** stablecoins with x402.
- **An audience that already uses bitcoin:** Lightning with L402.
- **People buying a subscription, or spending several dollars at a time:** cards.
- **Both people and software:** offer card subscriptions and an x402 price on the same API.

If you choose x402, you can list several payment options in one response and let the client pick. Check that your facilitator supports each network before you advertise it.
