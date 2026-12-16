An AI agent can find an API, read its documentation and write a correct request. Then it reaches a sign-up form that asks for an email address, a card and a monthly plan, and it stops. Much of the web's commerce assumes that a person is present.

## Why the usual options fit badly

**API keys** have to be arranged in advance. Somebody creates each account, stores each key and pays each invoice, so an agent can only use services that were chosen for it beforehand.

**Subscriptions** charge for a month when an agent may need one answer.

**Cards** were designed for people. Handing an agent a card number gives it broad spending power, and the fixed fee on many card transactions makes a one-cent purchase impractical.

## What x402 changes

With x402, the price is part of the response. The agent requests a resource, receives a 402 status with machine-readable terms, signs a payment and tries again. It needs no account, and it can do this with a service it has never used before.

Pay-per-request pricing also suits how agents work. They call many services, often once each, in an order nobody planned.

x402 isn't limited to ordinary web requests. The specification is independent of the transport, and the project also covers the Model Context Protocol (MCP), which many agents use to call tools.

## The hard part is control

Giving software the ability to spend money raises an obvious question: what stops it from spending too much? Most of the answer sits outside the protocol, with whoever runs the agent.

- **Set a limit per payment.** The TypeScript client has spend controls for this, such as `maxAmountPerPayment`.
- **Set a total budget.** Put only as much in the agent's wallet as you're prepared to lose.
- **Use a separate wallet.** Never give an agent the key to your main one.
- **Check who you're paying.** A valid 402 response proves only that somebody wants money.
- **Keep records.** Log what was bought, for how much, and why.

Agents also read untrusted text, and a malicious page may try to talk one into a purchase. Enforce limits in code, where a prompt can't change them.

## Still open

An agent can learn the price of a service before paying, but not whether the answer will be any good. Directories, reputation systems and refunds are all being worked on, and none is settled. For now, small payments limit the damage: a bad purchase costs a fraction of a cent, not a month's subscription.

To try it, follow [Building Your First x402 API Endpoint](/blog/building-first-x402-api), which includes a client with a spending limit.
