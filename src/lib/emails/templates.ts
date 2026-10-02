export type EmailTemplateName =
  | 'contact-ack'
  | 'new-query-notification'
  | 'reply'
  | 'contact-confirmation'
  | 'contact-notification'
  | 'admin-login-alert'
  | 'generic-reply'
  | 'cleanup-report'
  | 'learning-weekly-digest'
  | 'token-expiring'
  | 'chat-query-notification'
  | 'chat-weekly-digest'
  | 'linkedin-daily-report'
  | 'post-blocked';

const BASE_STYLES = `
  body { margin: 0; padding: 0; background-color: #050A14; color: #E2E8F0; font-family: 'Rubik', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
  table { border-collapse: collapse; }
  .wrapper { width: 100%; max-width: 640px; margin: 0 auto; padding: 32px 16px; box-sizing: border-box; }
  .accent-bar { height: 4px; width: 100%; background: linear-gradient(90deg, #14B8A6 0%, #0EA5E9 100%); border-radius: 14px 14px 0 0; }
  .card { background-color: #0B1221; border: 1px solid #1E293B; border-top: none; border-radius: 0 0 14px 14px; padding: 32px 28px; }
  .brand-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; border-bottom: 1px solid #1E293B; padding-bottom: 16px; }
  .brand { font-size: 18px; font-weight: 700; color: #F8FAFC; letter-spacing: -0.01em; }
  .brand-accent { color: #14B8A6; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background-color: rgba(20, 184, 166, 0.14); border: 1px solid rgba(20, 184, 166, 0.35); color: #2DD4BF; font-size: 12px; font-weight: 600; letter-spacing: 0.02em; }
  h1 { font-size: 21px; line-height: 1.35; font-weight: 600; color: #F8FAFC; margin: 0 0 14px; }
  p { font-size: 15px; line-height: 1.65; color: #CBD5E1; margin: 0 0 16px; }
  .meta { background: #0F172A; border: 1px solid #1E293B; border-radius: 10px; padding: 16px 18px; margin: 20px 0; font-size: 14px; line-height: 1.7; color: #CBD5E1; }
  .meta-label { color: #94A3B8; font-weight: 500; }
  .message-box { background: #070E1D; border-left: 3px solid #14B8A6; border-radius: 0 10px 10px 0; padding: 16px 18px; margin: 20px 0; font-size: 15px; line-height: 1.65; color: #E2E8F0; white-space: pre-wrap; word-break: break-word; }
  .reply-body { font-size: 15px; line-height: 1.7; color: #E2E8F0; white-space: pre-wrap; word-break: break-word; margin: 0 0 22px; }
  .attachments-box { background: #0F172A; border: 1px solid #1E293B; border-radius: 10px; padding: 14px 16px; margin: 18px 0; font-size: 13px; color: #CBD5E1; }
  .attachments-box a { color: #38BDF8; text-decoration: none; font-weight: 500; }
  .quoted-block { margin-top: 26px; padding-top: 18px; border-top: 1px solid #1E293B; }
  .quoted-header { font-size: 12px; color: #94A3B8; margin-bottom: 10px; }
  .quoted-message { border-left: 2px solid #334155; padding-left: 14px; color: #94A3B8; font-size: 14px; line-height: 1.6; white-space: pre-wrap; word-break: break-word; }
  .signature { margin-top: 24px; padding-top: 16px; border-top: 1px solid #1E293B; font-size: 14px; line-height: 1.6; color: #CBD5E1; }
  .signature-name { font-weight: 700; color: #F8FAFC; font-size: 15px; }
  .signature-role { color: #2DD4BF; font-size: 13px; }
  .signature-links { margin-top: 6px; font-size: 12px; color: #94A3B8; }
  .signature-links a { color: #38BDF8; text-decoration: none; }
  .cta { display: inline-block; padding: 12px 24px; border-radius: 10px; background: linear-gradient(135deg, #14B8A6, #0EA5E9); color: #050A14 !important; font-weight: 600; font-size: 14px; text-decoration: none; }
  .footer { margin-top: 22px; font-size: 12px; line-height: 1.6; color: #64748B; text-align: center; }
  .footer a { color: #38BDF8; text-decoration: none; }
  @media only screen and (max-width: 600px) {
    .wrapper { padding: 16px 10px !important; }
    .card { padding: 22px 18px !important; }
    h1 { font-size: 19px !important; }
    .cta { display: block !important; text-align: center !important; }
  }
`;

function wrapLayout(bodyMarkup: string, badgeText: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>Abhishek Garg Portfolio</title>
  <style>${BASE_STYLES}</style>
</head>
<body>
  <div class="wrapper">
    <div class="accent-bar"></div>
    <div class="card">
      <div class="brand-row">
        <div class="brand">Abhishek <span class="brand-accent">Garg</span></div>
        <span class="badge">${badgeText}</span>
      </div>
      ${bodyMarkup}
    </div>
    <div class="footer">
      Sent via <a href="<%= siteUrl %>"><%= siteUrl %></a><br/>
      Senior AI &amp; Full Stack Engineer Portfolio
    </div>
  </div>
</body>
</html>`;
}

const CONTACT_ACK_HTML = wrapLayout(
  `
  <h1>Thanks for reaching out, <%= name %>.</h1>
  <p>I have received your message and will review it personally. You can typically expect a reply within 24 hours.</p>
  <div class="meta">
    <div><span class="meta-label">Subject:</span> <strong><%= subject || 'General Inquiry' %></strong></div>
    <div><span class="meta-label">Received:</span> <%= receivedAt %></div>
    <% if (typeof referenceId !== 'undefined' && referenceId) { %>
      <div><span class="meta-label">Reference ID:</span> <%= referenceId %></div>
    <% } %>
  </div>
  <% if (typeof messagePreview !== 'undefined' && messagePreview) { %>
    <div class="message-box"><%= messagePreview %></div>
  <% } %>
  <p>In the meantime, feel free to explore recent case studies or technical articles on my portfolio.</p>
  <p><a class="cta" href="<%= siteUrl %>/articles">Read Latest Articles</a></p>
  <div class="signature">
    <div class="signature-name">Abhishek Garg</div>
    <div class="signature-role">Senior AI &amp; Full Stack Engineer</div>
    <div class="signature-links"><a href="<%= siteUrl %>"><%= siteUrl %></a></div>
  </div>
`,
  'Message Received',
);

const NEW_QUERY_NOTIFICATION_HTML = wrapLayout(
  `
  <h1>New inquiry: <%= subject || 'General Inquiry' %></h1>
  <p>A visitor submitted the portfolio contact form. Review details below or open the admin console to respond.</p>
  <div class="meta">
    <div><span class="meta-label">From:</span> <strong><%= name %></strong> (&lt;<%= email %>&gt;)</div>
    <% if (typeof phone !== 'undefined' && phone) { %>
      <div><span class="meta-label">Phone:</span> <%= phone %></div>
    <% } %>
    <div><span class="meta-label">Subject:</span> <%= subject || 'No subject' %></div>
    <div><span class="meta-label">Source:</span> <%= typeof source !== 'undefined' && source ? source : 'portfolio' %></div>
    <div><span class="meta-label">Spam Score:</span> <%= typeof spamScore !== 'undefined' ? spamScore : 0 %> / 100</div>
    <div><span class="meta-label">Received:</span> <%= receivedAt %></div>
  </div>
  <div class="message-box"><%= message %></div>
  <% if (typeof chatTranscript !== 'undefined' && chatTranscript) { %>
    <div class="quoted-block">
      <div class="quoted-header">Chat Transcript<% if (typeof conversationId !== 'undefined' && conversationId) { %> (Conversation <%= conversationId %>)<% } %></div>
      <div class="quoted-message"><%= chatTranscript %></div>
    </div>
  <% } %>
  <% if (typeof adminQueryUrl !== 'undefined' && adminQueryUrl) { %>
    <p><a class="cta" href="<%= adminQueryUrl %>">Open Query in Admin Console</a></p>
  <% } %>
`,
  'New Contact Query',
);

const REPLY_HTML = wrapLayout(
  `
  <h1><%= subject %></h1>
  <div class="reply-body"><%= replyBody %></div>
  <% if (typeof linkedAttachments !== 'undefined' && Array.isArray(linkedAttachments) && linkedAttachments.length > 0) { %>
    <div class="attachments-box">
      <div style="font-weight:600;color:#F8FAFC;margin-bottom:6px;">Shared Links / Attachments</div>
      <% linkedAttachments.forEach(function(item) { %>
        <div style="margin:4px 0;">&bull; <a href="<%= item.url %>"><%= item.filename %></a></div>
      <% }); %>
    </div>
  <% } %>
  <div class="signature">
    <div class="signature-name"><%= typeof signatureName !== 'undefined' && signatureName ? signatureName : 'Abhishek Garg' %></div>
    <div class="signature-role"><%= typeof signatureTitle !== 'undefined' && signatureTitle ? signatureTitle : 'Senior AI & Full Stack Engineer' %></div>
    <div class="signature-links">
      <a href="<%= siteUrl %>"><%= siteUrl %></a>
      <% if (typeof signatureEmail !== 'undefined' && signatureEmail) { %>
        &nbsp;&middot;&nbsp;<%= signatureEmail %>
      <% } %>
    </div>
  </div>
  <% if (typeof originalMessage !== 'undefined' && originalMessage) { %>
    <div class="quoted-block">
      <div class="quoted-header">
        On <%= typeof originalReceivedAt !== 'undefined' && originalReceivedAt ? originalReceivedAt : 'earlier' %>, <%= typeof senderName !== 'undefined' && senderName ? senderName : 'you' %> wrote:
      </div>
      <div class="quoted-message"><%= originalMessage %></div>
    </div>
  <% } %>
`,
  'Reply',
);

/**
 * Bundled HTML EJS templates stored as TypeScript string constants for serverless compatibility.
 * Every user-supplied variable uses <%= ... %> so EJS auto-escapes HTML entities.
 */
export const EMAIL_TEMPLATES: Record<EmailTemplateName, string> = {
  'contact-ack': CONTACT_ACK_HTML,
  'new-query-notification': NEW_QUERY_NOTIFICATION_HTML,
  reply: REPLY_HTML,
  'contact-confirmation': CONTACT_ACK_HTML,
  'contact-notification': NEW_QUERY_NOTIFICATION_HTML,
  'admin-login-alert': wrapLayout(
    `
    <h1>Admin sign-in detected</h1>
    <p>A new admin session was created for <strong><%= email %></strong>.</p>
    <div class="meta">
      <div><span class="meta-label">Time:</span> <%= timestamp %></div>
      <div><span class="meta-label">User Agent:</span> <%= userAgent || 'Unknown' %></div>
    </div>
    <p>If this was not you, rotate your credentials and JWT secret immediately.</p>
  `,
    'Security Notice',
  ),
  'generic-reply': wrapLayout(
    `
    <h1><%= heading %></h1>
    <div class="reply-body"><%= body %></div>
    <% if (typeof ctaUrl !== 'undefined' && ctaUrl && typeof ctaLabel !== 'undefined' && ctaLabel) { %>
      <p><a class="cta" href="<%= ctaUrl %>"><%= ctaLabel %></a></p>
    <% } %>
    <div class="signature">
      <div class="signature-name">Abhishek Garg</div>
      <div class="signature-role">Senior AI &amp; Full Stack Engineer</div>
    </div>
  `,
    'Portfolio Reply',
  ),
  'cleanup-report': wrapLayout(
    `
    <h1>Mailbox Cleanup Summary (<%= runDate %>)</h1>
    <p>Scheduled mailbox cleanup completed across <strong><%= totalAccounts %></strong> account(s) and <strong><%= totalRules %></strong> rule(s).</p>
    <div class="meta">
      <div><span class="meta-label">Total Matched:</span> <strong><%= totalMatched %></strong></div>
      <div><span class="meta-label">Trashed:</span> <strong><%= totalTrashed %></strong> (recoverable for 30 days)</div>
      <div><span class="meta-label">Permanently Deleted:</span> <strong><%= totalDeleted %></strong></div>
      <div><span class="meta-label">Dry-Run Matches:</span> <strong><%= totalDryRun %></strong></div>
      <div><span class="meta-label">Errors:</span> <strong><%= totalErrors %></strong></div>
    </div>
    <% if (Array.isArray(runs) && runs.length > 0) { %>
      <div class="message-box">
        <% runs.forEach(function(r) { %>
          <div style="margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid #1E293B;">
            <strong style="color:#F8FAFC;"><%= r.ruleName %></strong> &middot; <%= r.accountEmail %>
            <% if (r.dryRun) { %> [DRY RUN]<% } %><br/>
            Matched: <%= r.matched %> | Trashed: <%= r.trashed %> | Deleted: <%= r.deleted %> | <%= r.durationMs %>ms
            <% if (r.errors && r.errors.length > 0) { %>
              <div style="color:#FB7185;margin-top:4px;">Errors: <%= r.errors.join('; ') %></div>
            <% } %>
          </div>
        <% }); %>
      </div>
    <% } %>
    <p><a class="cta" href="<%= adminMailboxesUrl %>">Review Logs &amp; Undo Runs</a></p>
  `,
    'Cleanup Report',
  ),
  'learning-weekly-digest': wrapLayout(
    `
    <h1>Weekly Learning Digest — <%= weekLabel %></h1>
    <p>Here is your weekly growth recap from your Personal Learning Coach. Keep compounding every day.</p>
    <div class="meta">
      <div><span class="meta-label">Current Streak:</span> <strong><%= streakDays %> day<%= streakDays === 1 ? '' : 's' %></strong></div>
      <div><span class="meta-label">Weekly Goal Progress:</span> <strong><%= completedThisWeek %> / <%= weeklyGoal %> topics</strong></div>
      <div><span class="meta-label">Average Quiz Score:</span> <strong><%= averageQuizScore !== null ? averageQuizScore + '%' : 'Not graded yet' %></strong></div>
      <div><span class="meta-label">Topics Due for Spaced Review:</span> <strong><%= dueForReviewCount %></strong></div>
    </div>
    <% if (Array.isArray(completedTopics) && completedTopics.length > 0) { %>
      <p><strong>Completed This Week:</strong></p>
      <div class="meta">
        <% completedTopics.forEach(function(item) { %>
          <div>• <strong><%= item.title %></strong> (<%= item.domain %>)<% if (item.quizScore !== null) { %> — Quiz: <%= item.quizScore %>%<% } %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (Array.isArray(weakTopics) && weakTopics.length > 0) { %>
      <p><strong>Focus Areas to Revisit:</strong></p>
      <div class="meta">
        <% weakTopics.forEach(function(item) { %>
          <div>• <strong><%= item.title %></strong> (<%= item.domain %>)<% if (item.quizScore !== null) { %> — Last Score: <%= item.quizScore %>%<% } %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (typeof adminLearningUrl !== 'undefined' && adminLearningUrl) { %>
      <p><a class="cta" href="<%= adminLearningUrl %>">Open Learning Coach</a></p>
    <% } %>
  `,
    'Weekly Digest',
  ),
  'token-expiring': wrapLayout(
    `
    <h1><%= heading %></h1>
    <p><%= message %></p>
    <div class="meta">
      <div><span class="meta-label">Provider:</span> <strong><%= providerLabel %></strong></div>
      <div><span class="meta-label">Account:</span> <strong><%= accountLabel %></strong></div>
      <div><span class="meta-label">Status:</span> <strong><%= statusLabel %></strong></div>
      <% if (typeof expiresAtLabel !== 'undefined' && expiresAtLabel) { %>
        <div><span class="meta-label">Access Token Expiry:</span> <strong><%= expiresAtLabel %></strong></div>
      <% } %>
      <% if (typeof daysRemaining !== 'undefined' && daysRemaining !== null) { %>
        <div><span class="meta-label">Days Remaining:</span> <strong><%= daysRemaining <= 0 ? 'Expired' : daysRemaining + (daysRemaining === 1 ? ' day' : ' days') %></strong></div>
      <% } %>
      <% if (typeof reason !== 'undefined' && reason) { %>
        <div><span class="meta-label">Details:</span> <%= reason %></div>
      <% } %>
    </div>
    <p><a class="cta" href="<%= reconnectUrl %>">Reconnect Account Now</a></p>
    <p style="font-size:13px;color:#94A3B8;">You are receiving this alert because email alerts are enabled for this connected account in Admin &rarr; Connections.</p>
  `,
    'Connection Alert',
  ),
  'chat-query-notification': wrapLayout(
    `
    <h1>New Chat Inquiry from <%= name %></h1>
    <p>A visitor submitted a contact inquiry directly from your Portfolio Chatbot.</p>
    <div class="meta">
      <div><span class="meta-label">Visitor:</span> <strong><%= name %></strong> (<a href="mailto:<%= email %>" style="color:#38BDF8;text-decoration:none;"><%= email %></a>)</div>
      <div><span class="meta-label">Subject:</span> <strong><%= subject %></strong></div>
      <div><span class="meta-label">Page:</span> <%= pageUrl || '/' %></div>
      <div><span class="meta-label">Received:</span> <%= receivedAt %></div>
    </div>
    <div class="message-box"><%= message %></div>
    <% if (typeof chatTranscript !== 'undefined' && chatTranscript) { %>
      <p><strong>Conversation Transcript:</strong></p>
      <div class="message-box" style="font-size:13px;border-left-color:#0EA5E9;"><%= chatTranscript %></div>
    <% } %>
    <p>
      <% if (typeof adminQueryUrl !== 'undefined' && adminQueryUrl) { %>
        <a class="cta" href="<%= adminQueryUrl %>" style="margin-right:8px;">Open Linked Query</a>
      <% } %>
      <% if (typeof adminChatUrl !== 'undefined' && adminChatUrl) { %>
        <a class="cta" href="<%= adminChatUrl %>">Inspect Chat Transcript</a>
      <% } %>
    </p>
  `,
    'Chatbot Inquiry',
  ),
  'chat-weekly-digest': wrapLayout(
    `
    <h1>Weekly Chatbot Insights — <%= weekLabel %></h1>
    <p>Here is your weekly summary of visitor conversations, helpfulness, and unanswered questions from your Portfolio Chatbot.</p>
    <div class="meta">
      <div><span class="meta-label">Conversations:</span> <strong><%= totalConversations %></strong> (<%= totalMessages %> messages, avg <%= avgMessagesPerChat %>/chat)</div>
      <div><span class="meta-label">Queries Generated:</span> <strong><%= queriesGenerated %></strong></div>
      <div><span class="meta-label">Answer Helpfulness:</span> <strong><%= helpfulnessRate !== null ? helpfulnessRate + '%' : 'No ratings yet' %></strong></div>
      <div><span class="meta-label">Unanswered Rate:</span> <strong><%= unansweredRate %>%</strong></div>
      <div><span class="meta-label">Avg Response Latency:</span> <strong><%= avgLatencyMs %> ms</strong></div>
      <div><span class="meta-label">Flagged / Injection Attempts:</span> <strong><%= flaggedCount %></strong></div>
    </div>
    <% if (Array.isArray(topTopics) && topTopics.length > 0) { %>
      <p><strong>Top Visitor Topics:</strong></p>
      <div class="meta">
        <% topTopics.forEach(function(topic) { %>
          <div>• <strong><%= topic.label %></strong> — <%= topic.count %> conversation<%= topic.count === 1 ? '' : 's' %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (Array.isArray(topUnanswered) && topUnanswered.length > 0) { %>
      <p><strong>Top Unanswered Questions (consider adding FAQs):</strong></p>
      <div class="meta">
        <% topUnanswered.forEach(function(item) { %>
          <div>• <%= item.question %> (<%= item.count %>x)</div>
        <% }); %>
      </div>
    <% } %>
    <% if (typeof adminChatsUrl !== 'undefined' && adminChatsUrl) { %>
      <p><a class="cta" href="<%= adminChatsUrl %>">Open AI Chats Dashboard</a></p>
    <% } %>
  `,
    'Weekly Chat Digest',
  ),
  'linkedin-daily-report': wrapLayout(
    `
    <h1>LinkedIn Daily Scheduler Report — <%= todayDate %></h1>
    <p>Summary of today's scheduled LinkedIn publishing run (<%= timezone %>).</p>
    <div class="meta">
      <div><span class="meta-label">Posted:</span> <strong><%= posted.length %></strong></div>
      <div><span class="meta-label">Blocked (token / auth):</span> <strong><%= blocked.length %></strong></div>
      <div><span class="meta-label">Failed:</span> <strong><%= failed.length %></strong></div>
      <div><span class="meta-label">Skipped (past grace):</span> <strong><%= skipped.length %></strong></div>
      <% if (typeof rolledOver !== 'undefined' && rolledOver.length > 0) { %>
        <div><span class="meta-label">Rolled to next day:</span> <strong><%= rolledOver.length %></strong></div>
      <% } %>
      <% if (typeof downgradedToReview !== 'undefined' && downgradedToReview.length > 0) { %>
        <div><span class="meta-label">Moved to Review Queue:</span> <strong><%= downgradedToReview.length %></strong></div>
      <% } %>
    </div>
    <% if (Array.isArray(posted) && posted.length > 0) { %>
      <p><strong>Published Posts:</strong></p>
      <div class="meta">
        <% posted.forEach(function(item) { %>
          <div>• <strong><%= item.title %></strong><% if (item.autopilot) { %> (autopilot)<% } %><% if (item.linkedinUrl) { %> — <a href="<%= item.linkedinUrl %>" style="color:#38BDF8;">View on LinkedIn</a><% } %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (Array.isArray(blocked) && blocked.length > 0) { %>
      <p><strong>Blocked Posts (Action Required):</strong></p>
      <div class="meta">
        <% blocked.forEach(function(item) { %>
          <div>• <strong><%= item.title %></strong> — <%= item.reason %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (Array.isArray(failed) && failed.length > 0) { %>
      <p><strong>Failed Posts:</strong></p>
      <div class="meta">
        <% failed.forEach(function(item) { %>
          <div>• <strong><%= item.title %></strong> (attempt <%= item.attempts %>) — <%= item.reason %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (Array.isArray(skipped) && skipped.length > 0) { %>
      <p><strong>Skipped Posts:</strong></p>
      <div class="meta">
        <% skipped.forEach(function(item) { %>
          <div>• <strong><%= item.title %></strong> — <%= item.reason %></div>
        <% }); %>
      </div>
    <% } %>
    <% if (typeof celebrationSummary !== 'undefined' && celebrationSummary) { %>
      <div class="meta">
        <div><span class="meta-label">Celebration Dates:</span> <%= celebrationSummary %></div>
      </div>
    <% } %>
    <% if (typeof missingImagesSummary !== 'undefined' && missingImagesSummary) { %>
      <div class="meta">
        <div><span class="meta-label">Post Images:</span> <%= missingImagesSummary %></div>
      </div>
    <% } %>
    <p>
      <a class="cta" href="<%= typeof adminLinkedinUrl !== 'undefined' ? adminLinkedinUrl : studioUrl %>">Open LinkedIn Studio</a>
      <% if (typeof adminReviewUrl !== 'undefined' && adminReviewUrl) { %>
        &nbsp; <a class="cta" href="<%= adminReviewUrl %>">Review Queue</a>
      <% } else if (typeof reviewQueueUrl !== 'undefined' && reviewQueueUrl) { %>
        &nbsp; <a class="cta" href="<%= reviewQueueUrl %>">Review Queue</a>
      <% } %>
      <% if (typeof imagesWorklistUrl !== 'undefined' && imagesWorklistUrl) { %>
        &nbsp; <a class="cta" href="<%= imagesWorklistUrl %>">Image Worklist</a>
      <% } %>
    </p>
  `,
    'LinkedIn Daily Report',
  ),
  'post-blocked': wrapLayout(
    `
    <h1>Scheduled LinkedIn post blocked</h1>
    <p>Your scheduled post could not be published because your LinkedIn connection requires attention.</p>
    <div class="meta">
      <div><span class="meta-label">Post Title:</span> <strong><%= postTitle %></strong></div>
      <div><span class="meta-label">Scheduled Date:</span> <%= scheduledDate || 'Due today' %></div>
      <div><span class="meta-label">Reason:</span> <%= reason %></div>
    </div>
    <p>Reconnect your LinkedIn account in Admin → Connections. Once reconnected, blocked posts still within their grace window can be retried automatically or posted from LinkedIn Studio.</p>
    <p>
      <a class="cta" href="<%= reconnectUrl %>">Reconnect LinkedIn</a>
      <% if (typeof adminLinkedinUrl !== 'undefined' && adminLinkedinUrl) { %>
        &nbsp; <a class="cta" href="<%= adminLinkedinUrl %>">Open Post in Studio</a>
      <% } %>
    </p>
  `,
    'Post Blocked',
  ),
};

const CONTACT_ACK_TEXT = [
  'Hi <%- name %>,',
  '',
  'Thanks for reaching out! I have received your message and will reply as soon as possible (typically within 24 hours).',
  '',
  'Subject: <%- subject || "General Inquiry" %>',
  'Received: <%- receivedAt %>',
  '<% if (typeof referenceId !== "undefined" && referenceId) { %>Reference ID: <%- referenceId %>\n<% } %>',
  '<% if (typeof messagePreview !== "undefined" && messagePreview) { %>Your message:\n<%- messagePreview %>\n<% } %>',
  'Best regards,',
  'Abhishek Garg',
  'Senior AI & Full Stack Engineer',
  '<%- siteUrl %>',
].join('\n');

const NEW_QUERY_NOTIFICATION_TEXT = [
  'New portfolio contact inquiry',
  '=============================',
  'From: <%- name %> <<%- email %>>',
  '<% if (typeof phone !== "undefined" && phone) { %>Phone: <%- phone %>\n<% } %>Subject: <%- subject || "No subject" %>',
  'Source: <%- typeof source !== "undefined" && source ? source : "portfolio" %>',
  'Spam Score: <%- typeof spamScore !== "undefined" ? spamScore : 0 %>/100',
  'Received: <%- receivedAt %>',
  '',
  'Message:',
  '<%- message %>',
  '<% if (typeof chatTranscript !== "undefined" && chatTranscript) { %>',
  'Chat Transcript:',
  '<%- chatTranscript %>',
  '<% } %>',
  '',
  '<% if (typeof adminQueryUrl !== "undefined" && adminQueryUrl) { %>Open in Admin Console: <%- adminQueryUrl %><% } %>',
].join('\n');

const REPLY_TEXT = [
  '<%- replyBody %>',
  '<% if (typeof linkedAttachments !== "undefined" && Array.isArray(linkedAttachments) && linkedAttachments.length > 0) { %>',
  'Attachments:',
  '<% linkedAttachments.forEach(function(item) { %>- <%- item.filename %>: <%- item.url %>\n<% }); %><% } %>',
  '--',
  '<%- typeof signatureName !== "undefined" && signatureName ? signatureName : "Abhishek Garg" %>',
  '<%- typeof signatureTitle !== "undefined" && signatureTitle ? signatureTitle : "Senior AI & Full Stack Engineer" %>',
  '<%- siteUrl %>',
  '<% if (typeof originalMessage !== "undefined" && originalMessage) { %>',
  '---',
  'On <%- typeof originalReceivedAt !== "undefined" && originalReceivedAt ? originalReceivedAt : "earlier" %>, <%- typeof senderName !== "undefined" && senderName ? senderName : "you" %> wrote:',
  '> <%- String(originalMessage).split("\\n").join("\\n> ") %><% } %>',
].join('\n');

/**
 * Plain-text EJS templates paired with every HTML template for clean email client fallback.
 */
export const EMAIL_TEXT_TEMPLATES: Record<EmailTemplateName, string> = {
  'contact-ack': CONTACT_ACK_TEXT,
  'new-query-notification': NEW_QUERY_NOTIFICATION_TEXT,
  reply: REPLY_TEXT,
  'contact-confirmation': CONTACT_ACK_TEXT,
  'contact-notification': NEW_QUERY_NOTIFICATION_TEXT,
  'admin-login-alert': [
    'Admin sign-in detected',
    'Account: <%- email %>',
    'Time: <%- timestamp %>',
    'User Agent: <%- userAgent || "Unknown" %>',
    '',
    'If this was not you, rotate your credentials and JWT secret immediately.',
  ].join('\n'),
  'generic-reply': [
    '<%- heading %>',
    '',
    '<%- body %>',
    '<% if (typeof ctaUrl !== "undefined" && ctaUrl && typeof ctaLabel !== "undefined" && ctaLabel) { %>\n<%- ctaLabel %>: <%- ctaUrl %><% } %>',
    '',
    'Best regards,',
    'Abhishek Garg',
    '<%- siteUrl %>',
  ].join('\n'),
  'cleanup-report': [
    'Mailbox Cleanup Summary (<%- runDate %>)',
    '========================================',
    'Accounts processed: <%- totalAccounts %> | Rules processed: <%- totalRules %>',
    'Matched: <%- totalMatched %> | Trashed: <%- totalTrashed %> | Deleted: <%- totalDeleted %> | Dry-Run: <%- totalDryRun %> | Errors: <%- totalErrors %>',
    '',
    '<% if (Array.isArray(runs)) { runs.forEach(function(r) { %>- <%- r.ruleName %> (<%- r.accountEmail %>)<% if (r.dryRun) { %> [DRY RUN]<% } %>: matched=<%- r.matched %>, trashed=<%- r.trashed %>, deleted=<%- r.deleted %> (<%- r.durationMs %>ms)',
    '<% if (r.errors && r.errors.length > 0) { %>  Errors: <%- r.errors.join("; ") %>\n<% } %><% }); } %>',
    'Review logs & undo trashed runs: <%- adminMailboxesUrl %>',
  ].join('\n'),
  'learning-weekly-digest': [
    'Weekly Learning Digest — <%- weekLabel %>',
    '========================================',
    'Streak: <%- streakDays %> days | Weekly Goal: <%- completedThisWeek %>/<%- weeklyGoal %> | Avg Quiz: <%- averageQuizScore !== null ? averageQuizScore + "%" : "N/A" %> | Due for Review: <%- dueForReviewCount %>',
    '',
    '<% if (Array.isArray(completedTopics) && completedTopics.length > 0) { %>Completed This Week:',
    '<% completedTopics.forEach(function(item) { %>- <%- item.title %> (<%- item.domain %>)<% if (item.quizScore !== null) { %> [<%- item.quizScore %>%]<% } %>\n<% }); %><% } %>',
    '<% if (Array.isArray(weakTopics) && weakTopics.length > 0) { %>Focus Areas to Revisit:',
    '<% weakTopics.forEach(function(item) { %>- <%- item.title %> (<%- item.domain %>)\n<% }); %><% } %>',
    '<% if (typeof adminLearningUrl !== "undefined" && adminLearningUrl) { %>Open Learning Coach: <%- adminLearningUrl %><% } %>',
  ].join('\n'),
  'token-expiring': [
    '<%- heading %>',
    '========================================',
    '<%- message %>',
    '',
    'Provider: <%- providerLabel %>',
    'Account: <%- accountLabel %>',
    'Status: <%- statusLabel %>',
    '<% if (typeof expiresAtLabel !== "undefined" && expiresAtLabel) { %>Expires: <%- expiresAtLabel %>\n<% } %><% if (typeof daysRemaining !== "undefined" && daysRemaining !== null) { %>Days remaining: <%- daysRemaining <= 0 ? "Expired" : daysRemaining %>\n<% } %><% if (typeof reason !== "undefined" && reason) { %>Details: <%- reason %>\n<% } %>',
    'Reconnect now: <%- reconnectUrl %>',
  ].join('\n'),
  'chat-query-notification': [
    'New Chatbot Inquiry from <%- name %>',
    '========================================',
    'From: <%- name %> <<%- email %>>',
    'Subject: <%- subject %>',
    'Page: <%- pageUrl || "/" %>',
    'Received: <%- receivedAt %>',
    '',
    'Message:',
    '<%- message %>',
    '<% if (typeof chatTranscript !== "undefined" && chatTranscript) { %>',
    'Chat Transcript:',
    '<%- chatTranscript %>',
    '<% } %>',
    '<% if (typeof adminQueryUrl !== "undefined" && adminQueryUrl) { %>Query: <%- adminQueryUrl %>\n<% } %><% if (typeof adminChatUrl !== "undefined" && adminChatUrl) { %>Transcript: <%- adminChatUrl %><% } %>',
  ].join('\n'),
  'chat-weekly-digest': [
    'Weekly Chatbot Insights — <%- weekLabel %>',
    '========================================',
    'Conversations: <%- totalConversations %> (<%- totalMessages %> messages, avg <%- avgMessagesPerChat %>/chat)',
    'Queries Generated: <%- queriesGenerated %> | Helpfulness: <%- helpfulnessRate !== null ? helpfulnessRate + "%" : "N/A" %> | Unanswered: <%- unansweredRate %>%',
    'Avg Response Time: <%- avgLatencyMs %> ms | Flagged: <%- flaggedCount %>',
    '',
    '<% if (Array.isArray(topTopics) && topTopics.length > 0) { %>Top Topics:',
    '<% topTopics.forEach(function(topic) { %>- <%- topic.label %> (<%- topic.count %>)\n<% }); %><% } %>',
    '<% if (Array.isArray(topUnanswered) && topUnanswered.length > 0) { %>Top Unanswered Questions:',
    '<% topUnanswered.forEach(function(item) { %>- <%- item.question %> (<%- item.count %>x)\n<% }); %><% } %>',
    '<% if (typeof adminChatsUrl !== "undefined" && adminChatsUrl) { %>Dashboard: <%- adminChatsUrl %><% } %>',
  ].join('\n'),
  'linkedin-daily-report': [
    'LinkedIn Daily Scheduler Report — <%- todayDate %> (<%- timezone %>)',
    '========================================',
    'Posted: <%- posted.length %> | Blocked: <%- blocked.length %> | Failed: <%- failed.length %> | Skipped: <%- skipped.length %>',
    '',
    '<% if (Array.isArray(posted) && posted.length > 0) { %>Published:',
    '<% posted.forEach(function(item) { %>- <%- item.title %><% if (item.linkedinUrl) { %> (<%- item.linkedinUrl %>)<% } %>\n<% }); %><% } %>',
    '<% if (Array.isArray(blocked) && blocked.length > 0) { %>Blocked:',
    '<% blocked.forEach(function(item) { %>- <%- item.title %>: <%- item.reason %>\n<% }); %><% } %>',
    '<% if (Array.isArray(failed) && failed.length > 0) { %>Failed:',
    '<% failed.forEach(function(item) { %>- <%- item.title %> (attempt <%- item.attempts %>): <%- item.reason %>\n<% }); %><% } %>',
    '<% if (Array.isArray(skipped) && skipped.length > 0) { %>Skipped:',
    '<% skipped.forEach(function(item) { %>- <%- item.title %>: <%- item.reason %>\n<% }); %><% } %>',
    '<% if (typeof celebrationSummary !== "undefined" && celebrationSummary) { %>Celebration Dates: <%- celebrationSummary %>\n<% } %>',
    '<% if (typeof missingImagesSummary !== "undefined" && missingImagesSummary) { %>Post Images: <%- missingImagesSummary %>\n<% } %>',
    'LinkedIn Studio: <%- typeof adminLinkedinUrl !== "undefined" ? adminLinkedinUrl : studioUrl %>',
  ].join('\n'),
  'post-blocked': [
    'Scheduled LinkedIn post blocked',
    '========================================',
    'Post: <%- postTitle %>',
    'Scheduled Date: <%- scheduledDate || "Due today" %>',
    'Reason: <%- reason %>',
    '',
    'Reconnect LinkedIn: <%- reconnectUrl %>',
    '<% if (typeof adminLinkedinUrl !== "undefined" && adminLinkedinUrl) { %>LinkedIn Studio: <%- adminLinkedinUrl %><% } %>',
  ].join('\n'),
};
