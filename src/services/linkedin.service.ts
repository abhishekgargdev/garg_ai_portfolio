import { z } from 'zod';
import { getPublicSiteUrl } from '@/config/env';
import { ERROR_CODES } from '@/constants/errors';
import {
  LINKEDIN_MAX_HASHTAGS,
  LINKEDIN_MAX_POST_CHARS,
  LINKEDIN_TOKEN_EXPIRY_WARNING_DAYS,
  type LinkedinPostStatus,
} from '@/constants/linkedin';
import { API_ROUTES } from '@/constants/routes';
import certificationsSample from '@/data/samples/certifications.json';
import experienceSample from '@/data/samples/experience.json';
import profileSample from '@/data/samples/profile.json';
import projectsSample from '@/data/samples/projects.json';
import skillsSample from '@/data/samples/skills.json';
import { generate } from '@/lib/ai';
import { AppError } from '@/lib/errors';
import { invalidateCalendarCache } from '@/lib/calendar/cache';
import { isLinkedinOAuthConfigured } from '@/lib/linkedin/api';
import {
  buildOwnActivityIdeas,
  deduplicateContentIdeas,
  harvestAllContentSources,
} from '@/lib/linkedin/sources';
import { getBuiltinUpcomingCelebrations } from '@/lib/linkedin/sources/celebrations';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { connectedAccountRepository } from '@/repositories/connected-account.repository';
import { linkedinRepository } from '@/repositories/linkedin.repository';
import { newsRepository } from '@/repositories/news.repository';
import { targetRepository } from '@/repositories/target.repository';
import { canAutoScheduleLinkedinPost } from '@/services/news.service';
import { tokenService } from '@/services/token.service';
import type {
  ArticleCreateInput,
  ArticleRecord,
  ArticleUpdateInput,
  ContentIdeaRecord,
  ContentIdeasFilterInput,
  GenerateLinkedinPostInput,
  GeneratePostResponseData,
  GeneratedPostVariant,
  LinkedinConnectionStatus,
  LinkedinPostCreateInput,
  LinkedinPostRecord,
  LinkedinPostUpdateInput,
  ProfileSyncBlock,
  ProfileSyncData,
  UpcomingCelebrationRecord,
} from '@/types/linkedin';

export interface ServiceActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

const aiVariantsResponseSchema = z.object({
  variants: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        hook: z.string().trim().min(1).max(320),
        body: z.string().trim().min(20).max(3500),
        hashtags: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
        imageIdea: z.string().trim().max(400).default(''),
        suggestedMentions: z.array(z.string().trim().max(120)).max(6).default([]),
      }),
    )
    .min(1)
    .max(3),
});

const aiProfileEnhanceSchema = z.object({
  headlineOptions: z.array(z.string().trim().min(10).max(220)).min(1).max(3),
  aboutText: z.string().trim().min(40).max(2600),
  featuredText: z.string().trim().min(20).max(1200),
});

/**
 * Normalizes hashtags (prefixed with #, deduplicated, capped at 5) and composes the final
 * LinkedIn commentary strictly within the 3,000-character LinkedIn API limit.
 */
export function formatLinkedinPostText(body: string, hashtags: string[]): string {
  const cleanBody = body.trim();
  const normalizedTags: string[] = [];
  const seen = new Set<string>();

  for (const raw of hashtags) {
    const cleaned = raw
      .trim()
      .replace(/^#+/, '')
      .replace(/[^a-zA-Z0-9_]/g, '');
    if (!cleaned) continue;
    const tag = `#${cleaned}`;
    const lower = tag.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      normalizedTags.push(tag);
    }
    if (normalizedTags.length >= LINKEDIN_MAX_HASHTAGS) break;
  }

  const tagsLine = normalizedTags.join(' ');
  const bodyAlreadyHasTags =
    tagsLine.length > 0 && normalizedTags.every((tag) => cleanBody.toLowerCase().includes(tag.toLowerCase()));

  const combined =
    tagsLine && !bodyAlreadyHasTags ? `${cleanBody}\n\n${tagsLine}` : cleanBody;

  if (combined.length <= LINKEDIN_MAX_POST_CHARS) {
    return combined;
  }

  if (tagsLine && !bodyAlreadyHasTags) {
    const maxBodyLength = Math.max(20, LINKEDIN_MAX_POST_CHARS - tagsLine.length - 5);
    return `${cleanBody.slice(0, maxBodyLength).trimEnd()}...\n\n${tagsLine}`.slice(
      0,
      LINKEDIN_MAX_POST_CHARS,
    );
  }

  return `${combined.slice(0, LINKEDIN_MAX_POST_CHARS - 3).trimEnd()}...`;
}

/**
 * Computes LinkedIn OAuth access token expiry status for reconnect banners and alerts.
 */
export function computeTokenExpiryInfo(expiresAt: string | null): {
  daysUntilExpiry: number | null;
  expiringSoon: boolean;
  expired: boolean;
} {
  if (!expiresAt) {
    return { daysUntilExpiry: null, expiringSoon: false, expired: false };
  }
  const expiresMs = Date.parse(expiresAt);
  if (Number.isNaN(expiresMs) || expiresMs <= 0) {
    return { daysUntilExpiry: null, expiringSoon: false, expired: false };
  }
  const diffMs = expiresMs - Date.now();
  const daysUntilExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const expired = diffMs <= 0;
  const expiringSoon = !expired && daysUntilExpiry <= LINKEDIN_TOKEN_EXPIRY_WARNING_DAYS;
  return { daysUntilExpiry, expiringSoon, expired };
}

/**
 * Resolves the LinkedIn OAuth redirect URI, supporting runtime preview origins cleanly.
 */
export function resolveLinkedinRedirectUri(requestedOrigin?: string | null): string {
  if (requestedOrigin) {
    try {
      const parsed = new URL(requestedOrigin);
      const isHttps = parsed.protocol === 'https:';
      const isLocal =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (isHttps || isLocal) {
        return `${parsed.origin}${API_ROUTES.ADMIN_LINKEDIN_CALLBACK}`;
      }
    } catch {
      // Fallback to public site URL
    }
  }
  return `${getPublicSiteUrl()}${API_ROUTES.ADMIN_LINKEDIN_CALLBACK}`;
}

/**
 * Formats a portfolio Markdown article into clean, paste-ready LinkedIn Article text.
 */
export function formatArticleAsLinkedinCopy(article: ArticleRecord, siteUrl: string): string {
  const cleanedBody = article.content
    .replace(/```[\s\S]*?```/g, (block) => {
      const inner = block.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '').trim();
      return `\n[Code]\n${inner}\n`;
    })
    .replace(/^#{1,6}\s+(.+)$/gm, (_m, heading: string) => `\n${heading.toUpperCase()}\n`)
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const hashtags = article.tags
    .slice(0, LINKEDIN_MAX_HASHTAGS)
    .map((tag) => `#${tag.replace(/[^a-zA-Z0-9]/g, '')}`)
    .filter((tag) => tag.length > 1)
    .join(' ');

  const canonicalUrl = `${siteUrl}/articles/${article.slug}`;

  return [
    article.title,
    '',
    article.excerpt,
    '',
    cleanedBody,
    '',
    `Originally published on my portfolio: ${canonicalUrl}`,
    hashtags ? `\n${hashtags}` : '',
  ]
    .join('\n')
    .trim();
}

function buildDeterministicProfileSyncBlocks(articles: ArticleRecord[]): ProfileSyncBlock[] {
  const headlineOpt1 =
    'Senior AI & Full Stack Engineer at Bajaj Finserv | Building Production LLM Systems, Next.js, TypeScript, Node.js & Python Microservices';
  const headlineOpt2 =
    'Senior Software & AI Engineer | Production Conversational AI (OpenAI, Claude, Gemini) + Scalable MERN / Next.js Architecture';
  const headlineOpt3 =
    'Senior AI Engineer · Full Stack Architect | TypeScript · Next.js · Node.js · Python · FastAPI · RAG & Multi-Model LLM Systems';

  const portfolioHeadline = profileSample.headline;

  const portfolioAbout = [
    profileSample.headline,
    ...profileSample.typewriterLines,
    `Availability: ${profileSample.availability.label}`,
  ].join('\n');

  const linkedinAbout = [
    'I build production AI and full-stack software systems that stay reliable beyond the demo stage.',
    '',
    'Currently Senior AI Engineer at Bajaj Finserv, architecting conversational AI chatbot microservices in Python with OpenAI and Anthropic Claude, deterministic guardrails, Redis session memory, and CI/CD pipelines on Azure DevOps.',
    '',
    'Previously led full-stack delivery at Chicmic Studios and progressed across 5 engineering levels at Talentelgia Technologies — shipping scalable MERN, Next.js, TypeScript, Node.js, MongoDB, and PostgreSQL platforms.',
    '',
    'Core strengths:',
    '• Production LLM Engineering: Multi-provider routing (OpenAI, Claude, Gemini), RAG grounding, structured tool calling, prompt eval harnesses, PII redaction.',
    '• Full-Stack Systems: Next.js App Router, React, TypeScript, Node.js, FastAPI, MongoDB, PostgreSQL, Redis, WebSockets.',
    '• Architecture & Delivery: Microservices, AWS, Docker, Azure DevOps, OWASP-first security, and maintainable team codebases.',
    '',
    'Always glad to connect with engineering leaders and builders working on practical AI products and distributed web platforms.',
  ].join('\n');

  const experienceBlocks: ProfileSyncBlock[] = experienceSample.map((exp) => {
    const startLabel = exp.start.slice(0, 7);
    const endLabel = exp.end ? exp.end.slice(0, 7) : 'Present';
    const techNames = exp.technologies.map((t) => t.name).join(', ');
    const portfolioText = [
      `${exp.role} · ${exp.company} (${startLabel} – ${endLabel})`,
      exp.location,
      '',
      exp.summary,
      '',
      ...exp.achievements.map((a) => `- ${a}`),
    ].join('\n');

    const linkedinText = [
      `${exp.role} at ${exp.company}`,
      `${startLabel} – ${endLabel} | ${exp.location}`,
      '',
      exp.summary,
      '',
      'Key Impact:',
      ...exp.achievements.map((a) => `• ${a}`),
      '',
      `Tech Stack: ${techNames}`,
    ].join('\n');

    return {
      id: `exp-${exp.id}`,
      section: 'experience',
      label: `Experience · ${exp.company} (${exp.role})`,
      portfolioText,
      linkedinText,
      charLimit: 2000,
    };
  });

  const flatSkills = skillsSample
    .flatMap((cat) =>
      cat.skills.map((skill) => ({
        name: skill.name,
        category: cat.name,
        featured: skill.featured,
        level: skill.level,
        yearsUsed: skill.yearsUsed,
      })),
    )
    .sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      if (a.level !== b.level) return b.level - a.level;
      return b.yearsUsed - a.yearsUsed;
    });

  const top50Skills = flatSkills.slice(0, 50);
  const skillsPortfolioText = skillsSample
    .map((cat) => `${cat.name}: ${cat.skills.map((s) => s.name).join(', ')}`)
    .join('\n');
  const skillsLinkedinText = top50Skills
    .map((skill, idx) => `${idx + 1}. ${skill.name} (${skill.category})`)
    .join('\n');

  const siteUrl = getPublicSiteUrl();
  const featuredItems = [
    `1. Portfolio Website — ${siteUrl} ("Abhishek Garg — Senior AI & Full Stack Engineer")`,
    ...projectsSample.slice(0, 2).map((p, i) => `${i + 2}. Project Case Study: ${p.title} — ${p.tagline}`),
    ...articles
      .filter((a) => a.status === 'published')
      .slice(0, 2)
      .map((a, i) => `${i + 4}. Technical Article: ${a.title} (${siteUrl}/articles/${a.slug})`),
  ].join('\n');

  const projectsLinkedinText = projectsSample
    .map((proj) => {
      const stack = proj.techStack.map((t) => t.name).join(', ');
      return [
        `${proj.title} (${proj.duration})`,
        proj.tagline,
        `Role: ${proj.myRole}`,
        `Key Capabilities: ${proj.keyFeatures.slice(0, 3).join(' · ')}`,
        `Tech: ${stack}`,
      ].join('\n');
    })
    .join('\n\n---\n\n');

  const certificationsLinkedinText = certificationsSample
    .map((cert) =>
      [
        cert.title,
        `Issuer: ${cert.issuer} | Issued: ${cert.issueDate.slice(0, 10)}`,
        `Credential ID: ${cert.credentialId}`,
        `Skills: ${cert.skills.join(', ')}`,
      ].join('\n'),
    )
    .join('\n\n');

  return [
    {
      id: 'headline-option-1',
      section: 'headline',
      label: 'Headline Option 1 (Role + Stack Balanced)',
      portfolioText: portfolioHeadline,
      linkedinText: headlineOpt1,
      charLimit: 220,
    },
    {
      id: 'headline-option-2',
      section: 'headline',
      label: 'Headline Option 2 (AI Engineering Focus)',
      portfolioText: portfolioHeadline,
      linkedinText: headlineOpt2,
      charLimit: 220,
    },
    {
      id: 'headline-option-3',
      section: 'headline',
      label: 'Headline Option 3 (Keyword-Rich Recruiter Search)',
      portfolioText: portfolioHeadline,
      linkedinText: headlineOpt3,
      charLimit: 220,
    },
    {
      id: 'about-summary',
      section: 'about',
      label: 'About Section',
      portfolioText: portfolioAbout,
      linkedinText: linkedinAbout,
      charLimit: 2600,
    },
    ...experienceBlocks,
    {
      id: 'skills-top-50',
      section: 'skills',
      label: `Skills (Top ${top50Skills.length} Ordered for LinkedIn)`,
      portfolioText: skillsPortfolioText,
      linkedinText: skillsLinkedinText,
    },
    {
      id: 'featured-section',
      section: 'featured',
      label: 'Featured Section Suggestions',
      portfolioText: `Highlighted projects (${projectsSample.length}) and published articles (${articles.filter((a) => a.status === 'published').length}).`,
      linkedinText: featuredItems,
    },
    {
      id: 'projects-section',
      section: 'projects',
      label: `Projects (${projectsSample.length} Entries)`,
      portfolioText: projectsSample.map((p) => `${p.title}: ${p.tagline}`).join('\n\n'),
      linkedinText: projectsLinkedinText,
    },
    {
      id: 'certifications-section',
      section: 'certifications',
      label: `Licenses & Certifications (${certificationsSample.length} Entries)`,
      portfolioText: certificationsSample.map((c) => `${c.title} — ${c.issuer}`).join('\n'),
      linkedinText: certificationsLinkedinText,
    },
  ];
}

export const linkedinService = {
  async getConnectionStatus(requestedOrigin?: string | null): Promise<LinkedinConnectionStatus> {
    const [conn, central] = await Promise.all([
      linkedinRepository.getConnection(),
      connectedAccountRepository.findPrimaryByProvider('linkedin'),
    ]);

    const expiresAt = central?.accessTokenExpiresAt ?? conn.expiresAt;
    const hasToken = Boolean(
      (central && central.accessTokenEnc && central.status !== 'revoked') ||
        (conn.encryptedAccessToken && conn.memberUrn),
    );
    const { daysUntilExpiry, expiringSoon, expired } = computeTokenExpiryInfo(expiresAt);
    const needsReconnect =
      central?.status === 'needs_reconnect' || central?.status === 'revoked' || expired;
    const connected = hasToken && !needsReconnect;

    return {
      connected,
      oauthConfigured: isLinkedinOAuthConfigured(),
      memberUrn: central?.externalId || conn.memberUrn || null,
      memberName: central?.name || conn.memberName || null,
      memberHeadline: conn.memberHeadline || profileSample.headline || null,
      memberAvatarUrl: central?.avatar || conn.memberAvatarUrl || null,
      scopes: central?.scopes.length ? central.scopes : conn.scopes,
      connectedAt: central?.createdAt ?? conn.connectedAt,
      expiresAt,
      daysUntilExpiry: hasToken ? daysUntilExpiry : null,
      expiringSoon: hasToken && (expiringSoon || central?.status === 'expiring'),
      expired: hasToken && needsReconnect,
      approvalRequired: conn.approvalRequired,
      redirectUri: resolveLinkedinRedirectUri(requestedOrigin),
    };
  },

  async getConnectUrl(
    actorEmail: string,
    requestedOrigin?: string | null,
  ): Promise<{ authUrl: string; redirectUri: string }> {
    return tokenService.startLinkedinOAuth({
      actorEmail,
      origin: requestedOrigin ?? undefined,
    });
  },

  async handleOAuthCallback(
    code: string,
    state: string,
    meta: { ipHash: string; userAgent: string },
  ): Promise<{ memberName: string; expiresAt: string }> {
    const result = await tokenService.handleLinkedinOAuthCallback(code, state);

    await auditLogRepository.record({
      action: 'linkedin.connect',
      outcome: 'success',
      actorEmail: result.actorEmail,
      ipHash: meta.ipHash,
      userAgent: meta.userAgent,
      reason: `Connected LinkedIn account (${result.memberName})`,
    });

    return {
      memberName: result.memberName,
      expiresAt: result.expiresAt,
    };
  },

  async updateSettings(approvalRequired: boolean, actor: ServiceActor): Promise<LinkedinConnectionStatus> {
    await linkedinRepository.updateSettings({ approvalRequired });
    await auditLogRepository.record({
      action: 'linkedin.settings',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated approvalRequired=${String(approvalRequired)}`,
    });
    return this.getConnectionStatus();
  },

  async disconnect(actor: ServiceActor): Promise<LinkedinConnectionStatus> {
    const central = await connectedAccountRepository.findPrimaryByProvider('linkedin');
    if (central) {
      await tokenService.disconnectAccount(central.id);
    } else {
      await linkedinRepository.disconnect();
    }
    await auditLogRepository.record({
      action: 'linkedin.disconnect',
      outcome: 'success',
      actorEmail: actor.email,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: 'Disconnected LinkedIn OAuth session and revoked/cleared encrypted token',
    });
    return this.getConnectionStatus();
  },

  async listIdeasWithCelebrations(filters: ContentIdeasFilterInput): Promise<{
    ideas: ContentIdeaRecord[];
    counts: Record<string, number>;
    celebrations: UpcomingCelebrationRecord[];
  }> {
    const { items, counts } = await linkedinRepository.listIdeas(filters);
    const celebrations = getBuiltinUpcomingCelebrations(14);
    return {
      ideas: items,
      counts,
      celebrations,
    };
  },

  async refreshAllIdeas(): Promise<{
    inserted: number;
    total: number;
    sourceCounts: Record<string, number>;
    celebrations: UpcomingCelebrationRecord[];
  }> {
    const [targets, articles] = await Promise.all([
      targetRepository.listTargets(),
      linkedinRepository.listArticles(),
    ]);

    const harvested = await harvestAllContentSources(targets, articles);
    const upsertResult = await linkedinRepository.upsertIdeas(harvested.ideas);

    await Promise.all(targets.slice(0, 5).map((t) => targetRepository.touchNewsFetchedAt(t.id)));

    return {
      inserted: upsertResult.inserted,
      total: harvested.ideas.length,
      sourceCounts: harvested.sourceCounts,
      celebrations: harvested.celebrations,
    };
  },

  async generatePostVariants(input: GenerateLinkedinPostInput): Promise<GeneratePostResponseData> {
    const [idea, target] = await Promise.all([
      input.ideaId ? linkedinRepository.findIdeaById(input.ideaId) : Promise.resolve(null),
      input.targetCompanyId
        ? targetRepository.findTargetById(input.targetCompanyId)
        : Promise.resolve(null),
    ]);

    const resolvedSourceUrl = input.sourceUrl || idea?.url || target?.website || '';
    const resolvedTitle = input.sourceTitle || idea?.title || input.customTopic || target?.company || '';
    const resolvedSummary = input.sourceSummary || idea?.summary || target?.notes || '';

    const lengthGuidance =
      input.length === 'short'
        ? 'Short (500 to 900 characters)'
        : input.length === 'long'
          ? 'Long-form storytelling / deep breakdown (1500 to 2500 characters)'
          : 'Medium (900 to 1500 characters)';

    const targetCompanyBlock = target
      ? `\nTARGET COMPANY CONTEXT (VALUE-FIRST ONLY):\n- Company: ${target.company}\n- Website: ${target.website}\n- Tech stack: ${target.techStack.join(', ')}\n- Roles of interest: ${target.rolesOfInterest.join(', ')}\n- Notes: ${target.notes}\nRULE: Write a genuine product or engineering insight related to this company's domain and stack, naturally connected to Abhishek's expertise (MERN, Next.js, TypeScript, Node.js, Python, Production LLMs). NEVER ask for a job, referral, or interview in the post.`
      : '';

    const isNewsPost = input.postType === 'news-commentary' || Boolean(resolvedSourceUrl);
    const newsEditorialBlock = isNewsPost
      ? [
          'NEWS COMMENTARY GUARDRAILS (MANDATORY):',
          '- Use ONLY facts explicitly present in the supplied summary/source. Do NOT add outside statistics, dates, or claims.',
          '- Include the exact source URL verbatim in the post body.',
          '- State the author’s perspective explicitly as Abhishek’s personal engineering opinion (e.g., "My take:", "From what I’ve seen building production systems...").',
          '- NEVER use sensational claims like "breaking", "exclusive", "leaked", or "confirmed scoop".',
        ].join('\n')
      : '';

    const systemPrompt = [
      'You are Abhishek Garg’s LinkedIn editorial strategist and technical writer.',
      'Author background: Abhishek Garg, Senior AI Engineer at Bajaj Finserv (Python conversational AI microservices, OpenAI, Claude, Azure DevOps) and Senior Full Stack Engineer (MERN, Next.js, TypeScript, Node.js, MongoDB, PostgreSQL, Redis).',
      'STRICT EDITORIAL RULES:',
      '1. Generate EXACTLY 3 distinct post variants with meaningfully different hooks/angles.',
      '2. NEVER fabricate facts, numbers, quotes, or dates about news items or companies. Stick strictly to the supplied context.',
      '3. If a source URL is provided, include that exact URL cleanly in the post body.',
      '4. Avoid hype, clickbait, "breaking", "exclusive", "game-changer", "crushing it", or generic AI filler.',
      '5. Format body with crisp LinkedIn line breaks (short 1-2 line paragraphs, scannable spacing).',
      `6. Keep EVERY variant strictly under ${LINKEDIN_MAX_POST_CHARS} characters including hashtags.`,
      `7. Provide exactly ${input.hashtagCount} relevant hashtags (never more than ${LINKEDIN_MAX_HASHTAGS}).`,
      '8. Provide suggestedMentions (company/author names to consider manually tagging), and NEVER insert @mentions or auto-tags in the body text.',
      '9. Return ONLY valid JSON matching: { "variants": [{ "label": string, "hook": string, "body": string, "hashtags": string[], "imageIdea": string, "suggestedMentions": string[] }] }.',
      newsEditorialBlock,
    ]
      .filter(Boolean)
      .join('\n');

    const userPrompt = [
      `Post type: ${input.postType}`,
      `Tone: ${input.tone}`,
      `Target length: ${lengthGuidance}`,
      `Language: ${input.language}${input.language === 'Hinglish' ? ' (natural urban Indian English with subtle conversational Hindi phrases where organic — keep technical terms in English)' : ''}`,
      `Emoji level: ${input.emojiLevel}`,
      `CTA style: ${input.ctaStyle}`,
      `Topic / Headline: ${resolvedTitle}`,
      resolvedSummary ? `Context / Summary: ${resolvedSummary}` : '',
      resolvedSourceUrl ? `Verified Source URL (MUST include in body): ${resolvedSourceUrl}` : '',
      input.customTopic && input.customTopic !== resolvedTitle
        ? `Additional author angle: ${input.customTopic}`
        : '',
      targetCompanyBlock,
    ]
      .filter(Boolean)
      .join('\n');

    const result = await generate({
      task: 'linkedin-post',
      system: systemPrompt,
      prompt: userPrompt,
      json: aiVariantsResponseSchema,
    });

    const rawVariants = result.data?.variants ?? [];
    if (rawVariants.length === 0) {
      throw new AppError(
        ERROR_CODES.AI_ERROR,
        'AI returned no post variants. Please retry.',
        502,
      );
    }

    const variants: GeneratedPostVariant[] = rawVariants.slice(0, 3).map((variant, index) => {
      const normalizedHashtags = variant.hashtags
        .slice(0, Math.min(input.hashtagCount, LINKEDIN_MAX_HASHTAGS))
        .map((tag) => {
          const cleaned = tag.replace(/^#+/, '').replace(/[^a-zA-Z0-9_]/g, '');
          return cleaned ? `#${cleaned}` : '';
        })
        .filter(Boolean);

      let body = variant.body.trim();
      if (resolvedSourceUrl && !body.includes(resolvedSourceUrl)) {
        body = `${body}\n\nSource: ${resolvedSourceUrl}`;
      }
      const composed = formatLinkedinPostText(body, normalizedHashtags);

      return {
        id: `variant-${index + 1}`,
        label: variant.label || `Variant ${index + 1}`,
        hook: variant.hook.trim(),
        body,
        hashtags: normalizedHashtags,
        imageIdea: variant.imageIdea.trim(),
        suggestedMentions: variant.suggestedMentions.map((m) => m.replace(/^@+/, '').trim()).filter(Boolean),
        charCount: composed.length,
      };
    });

    if (idea) {
      await linkedinRepository.markIdeaUsed(idea.id, true);
    }

    return {
      variants,
      provider: result.provider,
      modelName: result.modelName,
      latencyMs: result.latencyMs,
      sourceUrl: resolvedSourceUrl,
    };
  },

  async listPosts(status?: LinkedinPostStatus): Promise<LinkedinPostRecord[]> {
    return linkedinRepository.listPosts(status);
  },

  async getPost(id: string): Promise<LinkedinPostRecord> {
    const post = await linkedinRepository.findPostById(id);
    if (!post) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    return post;
  },

  async createPost(input: LinkedinPostCreateInput): Promise<LinkedinPostRecord> {
    if (input.status === 'scheduled' && input.sourceIdeaId) {
      const linkedIdea = await newsRepository.findById(input.sourceIdeaId);
      const guard = canAutoScheduleLinkedinPost(input, linkedIdea);
      if (!guard.allowed) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          guard.reason ?? 'Unverified news items cannot be auto-scheduled.',
          400,
        );
      }
    }

    const normalizedBody = formatLinkedinPostText(input.body, []);
    const post = await linkedinRepository.createPost({
      ...input,
      body: normalizedBody,
      hashtags: input.hashtags.slice(0, LINKEDIN_MAX_HASHTAGS),
    });
    if (input.sourceIdeaId) {
      await linkedinRepository.markIdeaUsed(input.sourceIdeaId, true);
    }
    await invalidateCalendarCache();
    return post;
  },

  async updatePost(id: string, patch: LinkedinPostUpdateInput): Promise<LinkedinPostRecord> {
    const existing = await linkedinRepository.findPostById(id);
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    const nextStatus = patch.status ?? existing.status;
    const nextIdeaId = patch.sourceIdeaId !== undefined ? patch.sourceIdeaId : existing.sourceIdeaId;
    if (nextStatus === 'scheduled' && nextIdeaId) {
      const linkedIdea = await newsRepository.findById(nextIdeaId);
      const guard = canAutoScheduleLinkedinPost(
        { sourceIdeaId: nextIdeaId, title: patch.title ?? existing.title },
        linkedIdea,
      );
      if (!guard.allowed) {
        throw new AppError(
          ERROR_CODES.VALIDATION_ERROR,
          guard.reason ?? 'Unverified news items cannot be auto-scheduled.',
          400,
        );
      }
    }

    const nextPatch: LinkedinPostUpdateInput = {
      ...patch,
      ...(patch.hashtags ? { hashtags: patch.hashtags.slice(0, LINKEDIN_MAX_HASHTAGS) } : {}),
    };
    const updated = await linkedinRepository.updatePost(id, nextPatch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    await invalidateCalendarCache();
    return updated;
  },

  async deletePost(id: string): Promise<void> {
    const deleted = await linkedinRepository.deletePost(id);
    if (!deleted) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'LinkedIn post not found.', 404);
    }
    await invalidateCalendarCache();
  },

  async duplicatePost(id: string): Promise<LinkedinPostRecord> {
    const existing = await this.getPost(id);
    return linkedinRepository.createPost({
      title: `${existing.title} (Copy)`.slice(0, 160),
      hook: existing.hook,
      body: existing.body,
      hashtags: existing.hashtags,
      imageIdea: existing.imageIdea,
      postType: existing.postType,
      tone: existing.tone,
      length: existing.length,
      language: existing.language,
      ctaStyle: existing.ctaStyle,
      status: 'draft',
      approved: false,
      autopilot: false,
      verifiedSources: existing.verifiedSources,
      scheduledDate: null,
      preferredTime: null,
      scheduledFor: null,
      graceDays: existing.graceDays,
      mediaUrl: existing.mediaUrl,
      mediaAlt: existing.mediaAlt,
      media: existing.media,
      linkUrl: existing.linkUrl,
      linkTitle: existing.linkTitle,
      linkDescription: existing.linkDescription,
      source: existing.source,
      sourceIdeaId: existing.sourceIdeaId,
      targetCompanyId: existing.targetCompanyId,
      articleId: existing.articleId,
      planRuleId: null,
      createdReason: `Duplicated from "${existing.title}"`,
      notes: existing.notes,
      suggestedMentions: existing.suggestedMentions,
      impressions: 0,
      reactions: 0,
      comments: 0,
    });
  },

  async publishPostNow(id: string, actor: ServiceActor): Promise<LinkedinPostRecord> {
    const { linkedinSchedulerService } = await import('@/services/linkedinScheduler.service');
    return linkedinSchedulerService.publishPostNow(id, actor);
  },

  async listArticles(): Promise<ArticleRecord[]> {
    return linkedinRepository.listArticles();
  },

  async createArticle(input: ArticleCreateInput): Promise<ArticleRecord> {
    const created = await linkedinRepository.createArticle(input);
    if (created.status === 'published') {
      const ownIdeas = deduplicateContentIdeas(buildOwnActivityIdeas([created]));
      await linkedinRepository.upsertIdeas(ownIdeas);
    }
    return created;
  },

  async updateArticle(id: string, patch: ArticleUpdateInput): Promise<ArticleRecord> {
    const updated = await linkedinRepository.updateArticle(id, patch);
    if (!updated) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 'Article not found.', 404);
    }
    if (updated.status === 'published') {
      const ownIdeas = deduplicateContentIdeas(buildOwnActivityIdeas([updated]));
      await linkedinRepository.upsertIdeas(ownIdeas);
    }
    return updated;
  },

  async getProfileSyncData(): Promise<ProfileSyncData> {
    const [conn, articles] = await Promise.all([
      linkedinRepository.getConnection(),
      linkedinRepository.listArticles(),
    ]);

    return {
      notice:
        'Copy-assist mode: LinkedIn does not allow third-party apps to edit personal profiles automatically via API. Copy each refined block below and paste it directly into your LinkedIn profile, then check it off.',
      generatedAt: new Date().toISOString(),
      blocks: buildDeterministicProfileSyncBlocks(articles),
      completedIds: conn.profileSyncCompletedIds,
    };
  },

  async enhanceProfileSyncWithAi(): Promise<ProfileSyncData> {
    const base = await this.getProfileSyncData();

    const prompt = [
      'Refine Abhishek Garg’s LinkedIn Headline (3 options, each strictly under 220 characters), About section (strictly under 2600 characters), and Featured section suggestions.',
      'STRICT RULES: Use ONLY the verified portfolio facts provided below. Never invent metrics, companies, degrees, or roles. Keep any TODO-VERIFY caveats honest.',
      '',
      `Current Headline: ${profileSample.headline}`,
      `Summary lines: ${profileSample.typewriterLines.join(' | ')}`,
      `Experience: ${experienceSample.map((e) => `${e.role} at ${e.company}: ${e.summary}`).join('\n')}`,
      `Top Skills: ${skillsSample.flatMap((c) => c.skills.filter((s) => s.featured).map((s) => s.name)).join(', ')}`,
      `Projects: ${projectsSample.map((p) => `${p.title} — ${p.tagline}`).join('\n')}`,
      '',
      'Return ONLY JSON: { "headlineOptions": [string, string, string], "aboutText": string, "featuredText": string }',
    ].join('\n');

    const aiResult = await generate({
      task: 'content-suggest',
      system:
        'You are an executive technical branding editor for a Senior AI & Full Stack Engineer. Be crisp, authentic, non-hype, and strictly factual.',
      prompt,
      json: aiProfileEnhanceSchema,
    });

    const data = aiResult.data;
    if (!data) {
      return base;
    }

    const updatedBlocks = base.blocks.map((block) => {
      if (block.id === 'headline-option-1' && data.headlineOptions[0]) {
        return { ...block, linkedinText: data.headlineOptions[0] };
      }
      if (block.id === 'headline-option-2' && data.headlineOptions[1]) {
        return { ...block, linkedinText: data.headlineOptions[1] };
      }
      if (block.id === 'headline-option-3' && data.headlineOptions[2]) {
        return { ...block, linkedinText: data.headlineOptions[2] };
      }
      if (block.id === 'about-summary') {
        return { ...block, linkedinText: data.aboutText };
      }
      if (block.id === 'featured-section') {
        return { ...block, linkedinText: data.featuredText };
      }
      return block;
    });

    return {
      ...base,
      generatedAt: new Date().toISOString(),
      blocks: updatedBlocks,
    };
  },

  async saveProfileSyncChecklist(completedIds: string[]): Promise<string[]> {
    return linkedinRepository.saveProfileSyncCompletedIds(completedIds);
  },
};
