import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Marked } from "npm:marked@15";
import { isAdmin } from "../_shared/admin.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });

const SITE = "https://x402info.com";
const HOUR = 3_600_000;
// US law (CAN-SPAM) requires a postal address in commercial email.
const ADDRESS = "67 Walnut Ave, Suite 405, Clark, NJ 07066";

// Issues hold markdown only, so raw HTML and images are dropped.
const marked = new Marked({ renderer: { html: () => "", image: () => "" } });

interface Issue { id: number; slug: string; title: string; date: string; excerpt: string; content: string }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Postmark replaces {{{ pm:unsubscribe }}} with a link for each recipient.
function buildEmail(issue: Issue) {
  const url = `${SITE}/newsletters/${issue.slug}`;
  return {
    Subject: `${issue.title}: ${issue.excerpt}`.slice(0, 150),
    HtmlBody: `<!doctype html><html><body style="margin:0;padding:24px;background:#f7f9fb;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a2027">
<div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e6eaee;border-radius:12px;padding:28px;font-size:16px;line-height:1.6">
<h1 style="margin:0 0 4px;font-size:24px">${esc(issue.title)}</h1>
<p style="margin:0 0 20px;color:#667">${esc(issue.date)} · <a href="${url}" style="color:#0891b2">Read on the web</a></p>
${marked.parse(issue.content) as string}
<hr style="border:none;border-top:1px solid #e6eaee;margin:28px 0 16px">
<p style="font-size:12px;color:#778">You get this because you subscribed at x402info.com. <a href="{{{ pm:unsubscribe }}}" style="color:#778">Unsubscribe</a><br>x402info.com, ${ADDRESS}</p>
</div></body></html>`,
    TextBody: `${issue.title}\n${issue.date}\n\n${issue.content}\n\nRead on the web: ${url}\n\nYou get this because you subscribed at x402info.com.\nUnsubscribe: {{{ pm:unsubscribe }}}\n\nx402info.com, ${ADDRESS}`,
  };
}

// Emails the newest issue to subscribers, once. The cron job calls this a few hours after the issue is
// generated, so there is time to edit or unpublish it first. Admins can pass { "dry_run": true } to see it.
const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({})) ?? {};
    if (body.dry_run && !isAdmin(req)) return json({ error: "Not allowed" }, 403);

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: issue, error: issueError } = await supabase
      .from("newsletters").select("*").filter("slug", "match", "^week-[0-9]+$")
      .order("id", { ascending: false }).limit(1).maybeSingle();
    if (issueError) throw issueError;
    if (!issue) return json({ skipped: true, reason: "No issue" });

    // The cron job uses the public key, so anyone can call this. These checks mean that all they could do
    // is send a due issue to subscribers a little early. Old issues are never sent.
    const age = Date.now() - new Date(issue.created_at).getTime();
    if (!body.dry_run) {
      if (!issue.published) return json({ skipped: true, reason: "The newest issue is unpublished" });
      if (issue.sent_at) return json({ skipped: true, reason: "The newest issue was already sent" });
      if (age < 3 * HOUR || age > 24 * HOUR) return json({ skipped: true, reason: "No issue is due" });
    }

    const { data: subscribers, error: subscriberError } = await supabase
      .from("subscribers").select("email").eq("confirmed", true).is("unsubscribed_at", null);
    if (subscriberError) throw subscriberError;

    const recipients: string[] = [];
    for (let i = 0; i < subscribers.length; i += 100) {
      const emails = subscribers.slice(i, i + 100).map((s: { email: string }) => s.email.toLowerCase());
      const { data: suppressed, error } = await supabase.from("email_suppressions").select("email").in("email", emails);
      if (error) throw error;
      const blocked = new Set(suppressed.map((s: { email: string }) => s.email));
      recipients.push(...emails.filter((e: string) => !blocked.has(e)));
    }

    const email = buildEmail(issue);
    if (body.dry_run) return json({ slug: issue.slug, recipients: recipients.length, ...email });
    if (!recipients.length) return json({ skipped: true, reason: "No subscribers" });

    const postmarkApiKey = Deno.env.get("POSTMARK_API_KEY");
    if (!postmarkApiKey) throw new Error("POSTMARK_API_KEY is not configured");

    // Claim the issue before sending, so overlapping calls can't send it twice.
    const { data: claimed, error: claimError } = await supabase
      .from("newsletters").update({ sent_at: new Date().toISOString() })
      .eq("id", issue.id).is("sent_at", null).select("id");
    if (claimError) throw claimError;
    if (!claimed.length) return json({ skipped: true, reason: "The newest issue was already sent" });

    let sent = 0;
    let rejected = 0;
    for (let i = 0; i < recipients.length; i += 500) {
      const res = await fetch("https://api.postmarkapp.com/email/batch", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-Postmark-Server-Token": postmarkApiKey },
        body: JSON.stringify(recipients.slice(i, i + 500).map((To) => ({
          From: "x402info <newsletter@x402info.com>", To, ...email, MessageStream: "broadcast",
        }))),
      });
      if (!res.ok) {
        // An HTTP error means Postmark refused the whole batch. If nothing has gone out, let it be retried.
        if (!sent) await supabase.from("newsletters").update({ sent_at: null }).eq("id", issue.id);
        throw new Error(`Postmark answered ${res.status} after ${sent} emails: ${(await res.text()).slice(0, 300)}`);
      }
      for (const r of await res.json() as { ErrorCode: number; Message: string }[]) {
        if (r.ErrorCode === 0) sent++;
        else { rejected++; console.error("Postmark rejected a recipient:", r.ErrorCode); }
      }
    }

    console.log(`Emailed ${issue.slug}: ${sent} sent, ${rejected} rejected`);
    return json({ success: true, slug: issue.slug, sent, rejected });
  } catch (error) {
    console.error("Error emailing newsletter:", error);
    return json({ error: "Unable to send the newsletter" }, 500);
  }
};

serve(handler);
