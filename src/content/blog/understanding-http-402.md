Most developers know 404, and many know 403. Between 401 and 403 sits a status code that went almost unused for decades: 402 Payment Required.

## One sentence in the standard

The code appeared in [RFC 2068](https://www.rfc-editor.org/rfc/rfc2068), the HTTP/1.1 specification published in January 1997. Its whole definition is one line: "This code is reserved for future use."

That line has barely changed since. [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#section-15.5.3), the current HTTP standard from 2022, still says that 402 "is reserved for future use." The authors gave payment a place in the protocol and left the details to somebody else.

## Why nobody filled it in

A status code can say that payment is needed. It can't say how much, in what currency, to whom, or how to prove that the money was sent. A useful 402 needed answers to all of those, and the web of the 1990s didn't have them.

- **There was no native way to pay.** Cards needed forms, merchant accounts and a person to type the number.
- **Small amounts didn't work.** Card processing usually includes a fixed fee per transaction, which can be larger than a payment of a few cents.
- **There was no agreed format.** Without one, each site would have needed its own client software.

Sites settled on accounts, subscriptions and advertising, none of which needed a status code. Some APIs did return 402 for an unpaid bill or an exhausted quota, but each in its own way.

## What changed

Two things arrived later. Stablecoins made it possible to send a small dollar-denominated amount with software alone. Low-cost networks brought the price of such a transfer down far enough to make small payments practical.

x402 supplies the missing format. The exchange works like this:

1. A client requests a resource.
2. The server answers 402 and states its terms in a `PAYMENT-REQUIRED` header.
3. The client signs a payment and repeats the request with a `PAYMENT-SIGNATURE` header.
4. The server checks the payment, settles it and returns the resource with a `PAYMENT-RESPONSE` header.

The client doesn't need an account or an API key. The payment is the credential.

## Still reserved, now in use

x402 is an open standard developed in public, not part of the HTTP specification itself. As far as the HTTP standard is concerned, 402 remains reserved. x402 is one answer to the question that line left open, and [L402](/compare/x402-vs-l402), which uses the Lightning Network, is another.

To see what a modern 402 response contains, run a paid endpoint through our [validator](/validator).
