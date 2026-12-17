import ReactMarkdown from "react-markdown";

// Renders newsletter issues and blog posts.
const ArticleMarkdown = ({ children }: { children: string }) => (
  <ReactMarkdown
    components={{
      h1: ({ children }) => (
        <h1 className="font-display text-3xl font-bold mt-12 mb-6 text-foreground">{children}</h1>
      ),
      h2: ({ children }) => (
        <h2 className="font-display text-2xl font-bold mt-10 mb-4 text-foreground">{children}</h2>
      ),
      h3: ({ children }) => (
        <h3 className="font-display text-xl font-semibold mt-8 mb-3 text-foreground">{children}</h3>
      ),
      p: ({ children }) => (
        <p className="text-muted-foreground mb-4 leading-relaxed">{children}</p>
      ),
      a: ({ href, children }) => (
        <a
          href={href} 
          {...(href?.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}
          className="text-primary hover:text-primary/80 underline underline-offset-4"
        >
          {children}
        </a>
      ),
      ul: ({ children }) => (
        <ul className="list-disc list-inside space-y-2 text-muted-foreground mb-6">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal list-inside space-y-2 text-muted-foreground mb-6">{children}</ol>
      ),
      li: ({ children }) => (
        <li className="text-muted-foreground">{children}</li>
      ),
      strong: ({ children }) => (
        <strong className="font-semibold text-foreground">{children}</strong>
      ),
      code: ({ children }) => (
        <code className="bg-muted px-2 py-1 rounded text-sm font-mono text-primary">{children}</code>
      ),
      pre: ({ children }) => (
        <pre className="bg-muted p-4 rounded-lg overflow-x-auto mb-6 text-sm [&_code]:p-0 [&_code]:bg-transparent">{children}</pre>
      ),
      hr: () => (
        <hr className="border-border my-8" />
      ),
      blockquote: ({ children }) => (
        <blockquote className="border-l-4 border-primary pl-4 italic text-muted-foreground my-6">
          {children}
        </blockquote>
      ),
    }}
  >
    {children}
  </ReactMarkdown>
);

export default ArticleMarkdown;
