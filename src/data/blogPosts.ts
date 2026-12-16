export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  category: string;
  featured: boolean;
  content: string;
  readTime: string;
}

// One markdown file per post in src/content/blog, named after its slug.
const files = import.meta.glob<string>("../content/blog/*.md", { query: "?raw", import: "default", eager: true });

const posts: Omit<BlogPost, "content" | "readTime">[] = [
  {
    slug: "x402-version-2-whats-new",
    title: "x402 Version 2: What's New in the Updated Specification",
    excerpt: "New headers, standard network names, a tidier message format and a defined place for extensions: what changed in x402 version 2, and how to move from version 1.",
    date: "2026-12-15",
    category: "Protocol",
    featured: true,
  },
  {
    slug: "understanding-http-402",
    title: "Understanding HTTP 402: The Original Vision",
    excerpt: "HTTP has had a status code for payments since 1997, defined in a single sentence. Why it went almost unused for decades, and what changed.",
    date: "2026-12-15",
    category: "Protocol",
    featured: true,
  },
  {
    slug: "micropayments-internets-original-sin",
    title: "Micropayments: Solving the Internet's Original Sin",
    excerpt: "Could payments built into the web have prevented the ad-driven internet? The case for micropayments, the strongest objection to them, and what is different now.",
    date: "2026-12-15",
    category: "Opinion",
    featured: false,
  },
  {
    slug: "building-first-x402-api",
    title: "Building Your First x402 API Endpoint",
    excerpt: "Put a price on an Express route with Node.js, check the 402 response, and pay for it from a client with a spending limit, all on a test network.",
    date: "2026-12-15",
    category: "Tutorial",
    featured: false,
  },
  {
    slug: "ai-agents-and-micropayments",
    title: "AI Agents and Micropayments: A Perfect Match",
    excerpt: "Why API keys, subscriptions and cards fit autonomous agents badly, how x402 lets software pay per request, and how to keep its spending under control.",
    date: "2026-12-15",
    category: "Future",
    featured: false,
  },
  {
    slug: "comparing-payment-rails",
    title: "Comparing Payment Rails: Stablecoins, Lightning and Cards",
    excerpt: "The strengths and weaknesses of stablecoins, the Lightning Network and cards for charging by the request, and which one suits which customers.",
    date: "2026-12-15",
    category: "Technical",
    featured: false,
  },
  {
    slug: "content-monetization-without-ads",
    title: "Content Monetization Without Ads: A Reality Check",
    excerpt: "Can micropayments really replace advertising? The break-even arithmetic, what it leaves out, and where charging per article could work.",
    date: "2026-12-15",
    category: "Opinion",
    featured: false,
  },
];

export const blogPosts: BlogPost[] = posts.map((post) => {
  const content = files[`../content/blog/${post.slug}.md`];
  if (!content) throw new Error(`No article file for blog post "${post.slug}"`);
  const minutes = Math.max(1, Math.round(content.split(/\s+/).length / 220));
  return { ...post, content, readTime: `${minutes} min read` };
});

export const formatPostDate = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
