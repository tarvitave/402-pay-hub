import { Link, Navigate, useParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft, Calendar, Clock } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Newsletter from "@/components/Newsletter";
import SocialShareButtons from "@/components/SocialShareButtons";
import ArticleMarkdown from "@/components/ArticleMarkdown";
import { blogPosts, formatPostDate } from "@/data/blogPosts";

const BlogPost = () => {
  const { slug } = useParams();
  const post = blogPosts.find((p) => p.slug === slug);

  if (!post) return <Navigate to="/blog" replace />;

  return (
    <div className="min-h-screen bg-background">
      <Helmet>
        <title>{post.title} | x402 Blog</title>
        <meta name="description" content={post.excerpt} />
        <link rel="canonical" href={`https://x402info.com/blog/${post.slug}`} />
      </Helmet>
      <Navbar />

      <main className="pt-24 pb-16">
        <article className="container mx-auto px-4 py-16 max-w-3xl">
          <Link
            to="/blog"
            className="inline-flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-8"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Blog
          </Link>

          <header className="mb-8">
            <span className="inline-block px-3 py-1 mb-4 text-xs font-mono rounded-full bg-primary/10 text-primary">
              {post.category}
            </span>
            <h1 className="font-display text-3xl md:text-5xl font-bold mb-6">{post.title}</h1>
            <div className="flex items-center gap-6 text-sm text-muted-foreground mb-6">
              <span className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                {formatPostDate(post.date)}
              </span>
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                {post.readTime}
              </span>
            </div>
            <SocialShareButtons url={`/blog/${post.slug}`} title={post.title} description={post.excerpt} />
          </header>

          <ArticleMarkdown>{post.content}</ArticleMarkdown>
        </article>
      </main>

      <Newsletter />
      <Footer />
    </div>
  );
};

export default BlogPost;
