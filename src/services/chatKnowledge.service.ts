import { CACHE_KEYS } from '@/constants/cache';
import {
  CHAT_KNOWLEDGE_CACHE_TTL_SECONDS,
  DEFAULT_CHATBOT_SETTINGS_SEED,
} from '@/constants/chatbot';
import { DEFAULT_CONTACT_INFO } from '@/constants/contact';
import { getOrSet, invalidate } from '@/lib/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { logger } from '@/lib/logger';
import { DEFAULT_ABOUT_DATA } from '@/models/about.model';
import { DEFAULT_PROFILE_DATA } from '@/models/profile.model';
import { DEFAULT_SOCIALS } from '@/models/settings.model';
import { aboutRepository } from '@/repositories/about.repository';
import { articlesRepository } from '@/repositories/articles.repository';
import { chatbotRepository } from '@/repositories/chatbot.repository';
import { credentialsRepository } from '@/repositories/credentials.repository';
import { profileRepository } from '@/repositories/profile.repository';
import { projectsRepository } from '@/repositories/projects.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import { skillsRepository } from '@/repositories/skills.repository';
import type { ChatSourceUsed, ChatbotKnowledgeItem, ChatbotSettingsData } from '@/types/chatbot';
import type { ArticleData } from '@/types/articles';
import type {
  AchievementItemData,
  CertificationItemData,
  EducationItemData,
  ExperienceItemData,
  TestimonialItemData,
} from '@/types/credentials';
import type { ProfileData } from '@/types/profile';
import type { ProjectData } from '@/types/projects';
import type { SkillCategoryData } from '@/types/skills';

export interface KnowledgeRecord {
  id: string;
  section:
    | 'profile'
    | 'about'
    | 'experience'
    | 'projects'
    | 'skills'
    | 'education'
    | 'certifications'
    | 'achievements'
    | 'articles'
    | 'testimonials'
    | 'faq';
  title: string;
  text: string;
  keywords: string[];
  raw: Record<string, unknown>;
}

export interface PortfolioKnowledgeSnapshot {
  generatedAt: string;
  profileSummary: string;
  contactInfo: {
    email: string;
    location: string;
    availability: string;
    availabilityStatus: string;
    resumeEnabled: boolean;
    resumeUrl: string;
    socials: Array<{ label: string; url: string }>;
  };
  projects: ProjectData[];
  experience: ExperienceItemData[];
  skills: SkillCategoryData[];
  articles: ArticleData[];
  education: EducationItemData[];
  certifications: CertificationItemData[];
  achievements: AchievementItemData[];
  testimonials: TestimonialItemData[];
  faqs: ChatbotKnowledgeItem[];
  records: KnowledgeRecord[];
}

export interface RetrievedKnowledgeResult {
  profileSummary: string;
  records: KnowledgeRecord[];
  sourcesUsed: ChatSourceUsed[];
  contextText: string;
  snapshot: PortfolioKnowledgeSnapshot;
}

const STOP_WORDS = new Set([
  'the',
  'is',
  'are',
  'was',
  'were',
  'a',
  'an',
  'of',
  'to',
  'in',
  'on',
  'for',
  'with',
  'at',
  'by',
  'from',
  'about',
  'his',
  'her',
  'he',
  'she',
  'does',
  'do',
  'did',
  'can',
  'could',
  'would',
  'should',
  'tell',
  'me',
  'what',
  'who',
  'where',
  'when',
  'how',
  'and',
  'or',
  'kya',
  'hai',
  'ka',
  'ke',
  'ki',
  'mein',
  'batao',
  'abhishek',
  'garg',
  'give',
  'exact',
  'personal',
  'him',
  'your',
  'please',
]);

/**
 * Recursively strips any key listed in settings.privateFields (supports bare keys and dot paths)
 * so sensitive or admin-only fields can never enter the cached snapshot or LLM prompt.
 */
export function stripPrivateFieldsDeep<T>(value: T, privateFields: string[], pathPrefix = ''): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  const blocked = new Set(privateFields.map((f) => f.trim().toLowerCase()).filter(Boolean));

  if (Array.isArray(value)) {
    return value.map((item) => stripPrivateFieldsDeep(item, privateFields, pathPrefix)) as T;
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const keyLower = key.toLowerCase();
    const fullPath = pathPrefix ? `${pathPrefix}.${keyLower}` : keyLower;
    if (blocked.has(keyLower) || blocked.has(fullPath)) {
      continue;
    }
    out[key] = stripPrivateFieldsDeep(val, privateFields, fullPath);
  }

  return out as T;
}

export function tokenizeQuery(input: string): string[] {
  return Array.from(
    new Set(
      input
        .toLowerCase()
        .replace(/[^a-z0-9+#.\s-]/g, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t)),
    ),
  );
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesToken(haystack: string, token: string): boolean {
  if (token.length <= 4 && /^[a-z0-9]+$/i.test(token)) {
    return new RegExp(`\\b${escapeRegex(token)}\\b`, 'i').test(haystack);
  }
  return haystack.includes(token);
}

/**
 * Deterministic relevance scoring across snapshot records.
 * Combines title/keyword matches, body term frequency, section intent boosts, and MongoDB text matches.
 */
export function scoreKnowledgeRecords(
  query: string,
  records: KnowledgeRecord[],
  textIndexMatchIds: Set<string> = new Set(),
  topK = 8,
): Array<{ record: KnowledgeRecord; score: number }> {
  const lowerQuery = query.toLowerCase();
  const tokens = tokenizeQuery(query);

  const sectionBoosts: Record<KnowledgeRecord['section'], RegExp> = {
    profile: /\b(who is|bio|location|based|summary|headline|available|open to work|resume|cv)\b/i,
    about: /\b(about|philosophy|approach|story|values|background)\b/i,
    experience: /\b(experience|worked|work history|company|companies|employer|role|career|years|job)\b/i,
    projects: /\b(project|projects|built|portfolio|app|system|case study|architecture|demo|repo)\b/i,
    skills: /\b(skill|skills|stack|tech|technology|language|framework|database|react|next|node|ai|llm|mongo|redis|typescript)\b/i,
    education: /\b(education|degree|college|university|b\.?tech|study|graduated)\b/i,
    certifications: /\b(certification|certifications|certificate|certified|credential)\b/i,
    achievements: /\b(achievement|achievements|award|recognition|milestone|hackathon)\b/i,
    articles: /\b(article|articles|blog|post|writing|written|wrote)\b/i,
    testimonials: /\b(testimonial|testimonials|review|recommendation|feedback|colleague)\b/i,
    faq: /\b(faq|notice|salary|contact|email|remote|freelance|consulting|hinglish|hire)\b/i,
  };

  const scored = records.map((record) => {
    let score = 0;
    let matchedTokenCount = 0;
    const titleLower = record.title.toLowerCase();
    const textLower = record.text.toLowerCase();
    const keywordText = record.keywords.join(' ').toLowerCase();

    if (textIndexMatchIds.has(record.id)) {
      score += 10;
    }

    for (const token of tokens) {
      let tokenHit = false;
      if (matchesToken(titleLower, token)) {
        score += 6;
        tokenHit = true;
      }
      if (matchesToken(keywordText, token)) {
        score += 5;
        tokenHit = true;
      }
      if (matchesToken(textLower, token)) {
        const occurrences =
          token.length <= 4 && /^[a-z0-9]+$/i.test(token)
            ? Math.min(3, (textLower.match(new RegExp(`\\b${escapeRegex(token)}\\b`, 'gi')) ?? []).length)
            : Math.min(3, textLower.split(token).length - 1);
        score += occurrences * 2;
        tokenHit = true;
      }
      if (tokenHit) matchedTokenCount += 1;
    }

    if (sectionBoosts[record.section].test(lowerQuery)) {
      // Allow broad questions like "Who is Abhishek?" (0 content tokens) or queries that also match tokens
      if (tokens.length === 0 || matchedTokenCount > 0) {
        score += 5;
      }
    }

    if (
      tokens.length >= 3 &&
      matchedTokenCount > 0 &&
      matchedTokenCount < tokens.length &&
      !textIndexMatchIds.has(record.id)
    ) {
      const coverage = matchedTokenCount / tokens.length;
      score = Math.round(score * coverage);
    }

    return { record, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function formatPeriod(start?: string | null, end?: string | null): string {
  const s = start ? start.slice(0, 7) : 'N/A';
  const e = end ? end.slice(0, 7) : 'Present';
  return `${s} – ${e}`;
}

export function buildKnowledgeSnapshotFromRaw(
  raw: {
    profile: ProfileData;
    about: Record<string, unknown>;
    experience: ExperienceItemData[];
    projects: ProjectData[];
    skills: SkillCategoryData[];
    education: EducationItemData[];
    certifications: CertificationItemData[];
    achievements: AchievementItemData[];
    articles: ArticleData[];
    testimonials: TestimonialItemData[];
    faqs: ChatbotKnowledgeItem[];
    socials: Array<{ label: string; url: string }>;
  },
  privateFields: string[],
): PortfolioKnowledgeSnapshot {
  const cleanProfile = stripPrivateFieldsDeep(raw.profile, privateFields);
  const cleanAbout = stripPrivateFieldsDeep(raw.about, privateFields);
  const cleanExperience = stripPrivateFieldsDeep(raw.experience, privateFields);
  const cleanProjects = stripPrivateFieldsDeep(raw.projects, privateFields);
  const cleanSkills = stripPrivateFieldsDeep(raw.skills, privateFields);
  const cleanEducation = stripPrivateFieldsDeep(raw.education, privateFields);
  const cleanCertifications = stripPrivateFieldsDeep(raw.certifications, privateFields);
  const cleanAchievements = stripPrivateFieldsDeep(raw.achievements, privateFields);
  const cleanArticles = stripPrivateFieldsDeep(raw.articles, privateFields);
  const cleanTestimonials = stripPrivateFieldsDeep(raw.testimonials, privateFields);
  const cleanFaqs = stripPrivateFieldsDeep(raw.faqs, privateFields);

  const records: KnowledgeRecord[] = [];

  const emailSocial = cleanProfile.socials?.find((s) => s.platform === 'email')?.url ?? '';
  const profileEmail = emailSocial.replace(/^mailto:/i, '').trim();

  const profileSummaryParts = [
    `${cleanProfile.fullName || 'Abhishek Garg'} — ${cleanProfile.headline || 'Senior AI & Full Stack Engineer'}`,
    cleanProfile.roles?.length > 0 ? `Roles: ${cleanProfile.roles.join(', ')}` : '',
    cleanProfile.availability?.label
      ? `Availability: ${cleanProfile.availability.label} (${cleanProfile.availability.status})`
      : '',
  ].filter(Boolean);

  const profileSummary = profileSummaryParts.join(' | ');

  records.push({
    id: 'profile-main',
    section: 'profile',
    title: `${cleanProfile.fullName || 'Abhishek Garg'} Profile`,
    text: [
      profileSummary,
      profileEmail ? `Public email: ${profileEmail}` : '',
      cleanProfile.resume?.enabled ? 'Resume PDF download is available on the portfolio.' : '',
    ]
      .filter(Boolean)
      .join(' '),
    keywords: ['abhishek', 'profile', 'bio', 'availability', 'location', 'resume', 'contact'],
    raw: cleanProfile as unknown as Record<string, unknown>,
  });

  const aboutHeadline = typeof cleanAbout.headline === 'string' ? cleanAbout.headline : '';
  const aboutSummary = typeof cleanAbout.summary === 'string' ? cleanAbout.summary : '';
  const aboutStory = typeof cleanAbout.story === 'string' ? cleanAbout.story : '';
  if (aboutHeadline || aboutSummary || aboutStory) {
    records.push({
      id: 'about-main',
      section: 'about',
      title: aboutHeadline || 'About Abhishek',
      text: [aboutHeadline, aboutSummary, aboutStory.slice(0, 600)].filter(Boolean).join(' — '),
      keywords: ['about', 'story', 'philosophy', 'engineering'],
      raw: cleanAbout,
    });
  }

  for (const exp of cleanExperience) {
    const period = formatPeriod(exp.start, exp.end);
    const techNames = exp.technologies.map((t) => (typeof t === 'string' ? t : t.name));
    records.push({
      id: exp.id,
      section: 'experience',
      title: `${exp.role} at ${exp.company}`,
      text: [
        `${exp.role} at ${exp.company} (${period}${exp.location ? `, ${exp.location}` : ''}).`,
        exp.summary,
        exp.achievements.length > 0 ? `Achievements: ${exp.achievements.slice(0, 4).join('; ')}.` : '',
        techNames.length > 0 ? `Tech: ${techNames.join(', ')}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      keywords: [exp.company, exp.role, ...techNames],
      raw: exp as unknown as Record<string, unknown>,
    });
  }

  for (const proj of cleanProjects) {
    const metricsText = (proj.metrics ?? [])
      .slice(0, 3)
      .map((m) => `${m.label}: ${m.value}`)
      .join(', ');
    const stackNames = proj.techStack.map((t) => (typeof t === 'string' ? t : t.name));
    records.push({
      id: proj.id,
      section: 'projects',
      title: proj.title,
      text: [
        `Project "${proj.title}" (slug: ${proj.slug}): ${proj.tagline}.`,
        proj.overview ? `Overview: ${proj.overview.slice(0, 320)}` : '',
        proj.problemStatement ? `Problem: ${proj.problemStatement.slice(0, 200)}` : '',
        proj.myRole ? `Role: ${proj.myRole}` : '',
        proj.architecture?.summary ? `Architecture: ${proj.architecture.summary.slice(0, 220)}` : '',
        stackNames.length > 0 ? `Tech Stack: ${stackNames.join(', ')}.` : '',
        proj.keyFeatures.length > 0 ? `Key Features: ${proj.keyFeatures.slice(0, 4).join('; ')}.` : '',
        metricsText ? `Metrics: ${metricsText}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
      keywords: [proj.title, proj.slug, proj.type, ...stackNames, ...proj.tags],
      raw: proj as unknown as Record<string, unknown>,
    });
  }

  for (const cat of cleanSkills) {
    const skillNames = cat.skills.map((s) => s.name);
    records.push({
      id: cat.id,
      section: 'skills',
      title: `${cat.name} Skills`,
      text: `${cat.name}: ${cat.skills
        .map((s) => `${s.name}${s.level ? ` (${s.level})` : ''}`)
        .join(', ')}.`,
      keywords: [cat.name, ...skillNames],
      raw: cat as unknown as Record<string, unknown>,
    });
  }

  for (const edu of cleanEducation) {
    records.push({
      id: edu.id,
      section: 'education',
      title: `${edu.degree} in ${edu.field} — ${edu.institution}`,
      text: [
        `${edu.degree} in ${edu.field} at ${edu.institution} (${formatPeriod(edu.start, edu.end)}).`,
        edu.grade ? `Grade: ${edu.grade}.` : '',
        edu.description,
      ]
        .filter(Boolean)
        .join(' '),
      keywords: [edu.institution, edu.degree, edu.field, ...(edu.coursework ?? [])],
      raw: edu as unknown as Record<string, unknown>,
    });
  }

  for (const cert of cleanCertifications) {
    records.push({
      id: cert.id,
      section: 'certifications',
      title: `${cert.title} (${cert.issuer})`,
      text: `Certification "${cert.title}" issued by ${cert.issuer}${cert.issueDate ? ` on ${cert.issueDate.slice(0, 10)}` : ''}.${cert.skills.length > 0 ? ` Skills: ${cert.skills.join(', ')}.` : ''}`,
      keywords: [cert.title, cert.issuer, ...cert.skills],
      raw: cert as unknown as Record<string, unknown>,
    });
  }

  for (const ach of cleanAchievements) {
    records.push({
      id: ach.id,
      section: 'achievements',
      title: ach.title,
      text: `${ach.title} (${ach.category}): ${ach.description}${ach.metric ? ` (${ach.metric.value} ${ach.metric.label})` : ''}`,
      keywords: [ach.title, ach.category],
      raw: ach as unknown as Record<string, unknown>,
    });
  }

  for (const article of cleanArticles) {
    records.push({
      id: article.id,
      section: 'articles',
      title: article.title,
      text: `Article "${article.title}" (slug: ${article.slug}, category: ${article.category}, ${article.readingTime} min read): ${article.excerpt}`,
      keywords: [article.title, article.slug, article.category, ...article.tags],
      raw: {
        id: article.id,
        title: article.title,
        slug: article.slug,
        excerpt: article.excerpt,
        category: article.category,
        readingTime: article.readingTime,
        tags: article.tags,
      },
    });
  }

  for (const t of cleanTestimonials) {
    records.push({
      id: t.id,
      section: 'testimonials',
      title: `Testimonial from ${t.name} (${t.role}, ${t.company})`,
      text: `"${t.quote}" — ${t.name}, ${t.role} at ${t.company}.`,
      keywords: [t.name, t.company, t.role, 'testimonial'],
      raw: t as unknown as Record<string, unknown>,
    });
  }

  for (const faq of cleanFaqs) {
    records.push({
      id: faq.id,
      section: 'faq',
      title: faq.question,
      text: `Q: ${faq.question}\nA: ${faq.answer}`,
      keywords: [...faq.tags, 'faq'],
      raw: faq as unknown as Record<string, unknown>,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    profileSummary,
    contactInfo: {
      email: profileEmail || DEFAULT_CONTACT_INFO.email,
      location: DEFAULT_CONTACT_INFO.location,
      availability: cleanProfile.availability?.label || DEFAULT_CONTACT_INFO.availability,
      availabilityStatus: cleanProfile.availability?.status || 'open',
      resumeEnabled: Boolean(cleanProfile.resume?.enabled),
      resumeUrl: cleanProfile.resume?.url || '',
      socials: raw.socials,
    },
    projects: cleanProjects,
    experience: cleanExperience,
    skills: cleanSkills,
    articles: cleanArticles,
    education: cleanEducation,
    certifications: cleanCertifications,
    achievements: cleanAchievements,
    testimonials: cleanTestimonials,
    faqs: cleanFaqs,
    records,
  };
}

async function fetchPublishedPortfolioRaw(): Promise<{
  profile: ProfileData;
  about: Record<string, unknown>;
  experience: ExperienceItemData[];
  projects: ProjectData[];
  skills: SkillCategoryData[];
  education: EducationItemData[];
  certifications: CertificationItemData[];
  achievements: AchievementItemData[];
  articles: ArticleData[];
  testimonials: TestimonialItemData[];
  faqs: ChatbotKnowledgeItem[];
  socials: Array<{ label: string; url: string }>;
}> {
  if (!isDatabaseConfigured()) {
    const faqs = await chatbotRepository.listActivePublicKnowledge();
    return {
      profile: DEFAULT_PROFILE_DATA,
      about: DEFAULT_ABOUT_DATA as unknown as Record<string, unknown>,
      experience: [],
      projects: [],
      skills: [],
      education: [],
      certifications: [],
      achievements: [],
      articles: [],
      testimonials: [],
      faqs,
      socials: DEFAULT_SOCIALS.filter((s) => s.visible).map((s) => ({
        label: s.label,
        url: s.url,
      })),
    };
  }

  const [
    profileDoc,
    aboutDoc,
    experience,
    projects,
    skills,
    education,
    certifications,
    achievements,
    articles,
    testimonials,
    faqs,
    siteSettings,
  ] = await Promise.all([
    profileRepository.getOrCreate().catch(() => null),
    aboutRepository.getOrCreateAbout().catch(() => null),
    credentialsRepository.listPublishedExperience().catch(() => []),
    projectsRepository.listPublished().catch(() => []),
    skillsRepository.listPublished().catch(() => []),
    credentialsRepository.listPublishedEducation().catch(() => []),
    credentialsRepository.listPublishedCertifications().catch(() => []),
    credentialsRepository.listPublishedAchievements().catch(() => []),
    articlesRepository.listPublished().catch(() => []),
    credentialsRepository.listPublishedTestimonials().catch(() => []),
    chatbotRepository.listActivePublicKnowledge().catch(() => []),
    settingsRepository.getOrCreate().catch(() => null),
  ]);

  const socials =
    Array.isArray(siteSettings?.socials) && siteSettings.socials.length > 0
      ? siteSettings.socials
          .filter((s) => s.visible && s.url && !s.url.startsWith('TODO-VERIFY'))
          .map((s) => ({ label: s.label, url: s.url }))
      : DEFAULT_SOCIALS.filter((s) => s.visible).map((s) => ({ label: s.label, url: s.url }));

  return {
    profile: {
      ...DEFAULT_PROFILE_DATA,
      ...(profileDoc ? (profileDoc as unknown as Partial<ProfileData>) : {}),
    },
    about: aboutDoc
      ? (aboutDoc as unknown as Record<string, unknown>)
      : (DEFAULT_ABOUT_DATA as unknown as Record<string, unknown>),
    experience,
    projects,
    skills,
    education,
    certifications,
    achievements,
    articles,
    testimonials,
    faqs,
    socials,
  };
}

async function fetchPortfolioRaw(includeDrafts: boolean): Promise<{
  profile: ProfileData;
  about: Record<string, unknown>;
  experience: ExperienceItemData[];
  projects: ProjectData[];
  skills: SkillCategoryData[];
  education: EducationItemData[];
  certifications: CertificationItemData[];
  achievements: AchievementItemData[];
  articles: ArticleData[];
  testimonials: TestimonialItemData[];
  faqs: ChatbotKnowledgeItem[];
  socials: Array<{ label: string; url: string }>;
}> {
  if (!includeDrafts) {
    return fetchPublishedPortfolioRaw();
  }

  const base = await fetchPublishedPortfolioRaw();
  const allFaqs = await chatbotRepository.listActivePublicKnowledge({ includeDrafts: true }).catch(() => base.faqs);

  if (!isDatabaseConfigured()) {
    return { ...base, faqs: allFaqs };
  }

  // Merge unpublished draft SectionItem documents so the Playground can test draft portfolio updates safely
  try {
    const { SectionItemModel } = await import('@/models/section-item.model');
    const draftDocs = await SectionItemModel.find({ status: 'draft' })
      .sort({ order: 1, createdAt: -1 })
      .limit(120)
      .lean<Array<{ _id: unknown; sectionKey: string; payload: Record<string, unknown> }>>();

    const extraProjects: ProjectData[] = [];
    const extraExperience: ExperienceItemData[] = [];
    const extraArticles: ArticleData[] = [];

    for (const d of draftDocs) {
      const p = d.payload ?? {};
      const id = `draft_${String(d._id)}`;
      if (d.sectionKey === 'projects' && typeof p.title === 'string') {
        extraProjects.push({
          id,
          slug: typeof p.slug === 'string' ? p.slug : id,
          title: `${p.title} [Draft]`,
          tagline: typeof p.tagline === 'string' ? p.tagline : '',
          type: (typeof p.type === 'string' ? p.type : 'personal') as ProjectData['type'],
          overview: typeof p.overview === 'string' ? p.overview : '',
          problemStatement: typeof p.problemStatement === 'string' ? p.problemStatement : '',
          myRole: typeof p.myRole === 'string' ? p.myRole : '',
          techStack: Array.isArray(p.techStack) ? (p.techStack as ProjectData['techStack']) : [],
          keyFeatures: Array.isArray(p.keyFeatures) ? (p.keyFeatures as string[]) : [],
          tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
          metrics: Array.isArray(p.metrics) ? (p.metrics as ProjectData['metrics']) : [],
          featured: Boolean(p.featured),
          order: 999,
          status: 'draft',
          visible: true,
        } as unknown as ProjectData);
      } else if (d.sectionKey === 'experience' && typeof p.company === 'string') {
        extraExperience.push({
          id,
          company: `${p.company} [Draft]`,
          role: typeof p.role === 'string' ? p.role : 'Engineer',
          location: typeof p.location === 'string' ? p.location : '',
          start: typeof p.start === 'string' ? p.start : '',
          end: typeof p.end === 'string' ? p.end : null,
          summary: typeof p.summary === 'string' ? p.summary : '',
          achievements: Array.isArray(p.achievements) ? (p.achievements as string[]) : [],
          technologies: Array.isArray(p.technologies)
            ? (p.technologies as ExperienceItemData['technologies'])
            : [],
          order: 999,
          status: 'draft',
          visible: true,
        } as unknown as ExperienceItemData);
      } else if (d.sectionKey === 'articles' && typeof p.title === 'string') {
        extraArticles.push({
          id,
          slug: typeof p.slug === 'string' ? p.slug : id,
          title: `${p.title} [Draft]`,
          excerpt: typeof p.excerpt === 'string' ? p.excerpt : '',
          category: typeof p.category === 'string' ? p.category : 'Engineering',
          readingTime: typeof p.readingTime === 'number' ? p.readingTime : 5,
          tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
        } as unknown as ArticleData);
      }
    }

    return {
      ...base,
      projects: [...base.projects, ...extraProjects],
      experience: [...base.experience, ...extraExperience],
      articles: [...base.articles, ...extraArticles],
      faqs: allFaqs,
    };
  } catch {
    return { ...base, faqs: allFaqs };
  }
}

/**
 * Invalidates the Redis-cached chatbot knowledge snapshot whenever portfolio sections or FAQs change.
 */
export async function invalidateChatKnowledgeCache(): Promise<void> {
  await Promise.all([
    invalidate(CACHE_KEYS.chatKnowledgeSnapshot()),
    invalidate(CACHE_KEYS.chatSettings()),
  ]);
}

export const chatKnowledgeService = {
  async getSnapshot(
    settings?: ChatbotSettingsData,
    options?: { includeDrafts?: boolean },
  ): Promise<PortfolioKnowledgeSnapshot> {
    const activeSettings = settings ?? (await chatbotRepository.getOrCreateSettings());
    const privateFields =
      activeSettings.privateFields?.length > 0
        ? activeSettings.privateFields
        : [...DEFAULT_CHATBOT_SETTINGS_SEED.privateFields];

    // Admin Playground draft preview bypasses the public Redis cache so unpublished data never leaks
    if (options?.includeDrafts) {
      const raw = await fetchPortfolioRaw(true);
      return buildKnowledgeSnapshotFromRaw(raw, privateFields);
    }

    const cached = await getOrSet<PortfolioKnowledgeSnapshot>(
      CACHE_KEYS.chatKnowledgeSnapshot(),
      CHAT_KNOWLEDGE_CACHE_TTL_SECONDS,
      async () => {
        try {
          const raw = await fetchPublishedPortfolioRaw();
          return buildKnowledgeSnapshotFromRaw(raw, privateFields);
        } catch (err) {
          logger.warn('Failed to build chatbot knowledge snapshot from DB, using defaults', {
            error: err,
          });
          const faqs = await chatbotRepository.listActivePublicKnowledge().catch(() => []);
          return buildKnowledgeSnapshotFromRaw(
            {
              profile: DEFAULT_PROFILE_DATA,
              about: DEFAULT_ABOUT_DATA as unknown as Record<string, unknown>,
              experience: [],
              projects: [],
              skills: [],
              education: [],
              certifications: [],
              achievements: [],
              articles: [],
              testimonials: [],
              faqs,
              socials: DEFAULT_SOCIALS.filter((s) => s.visible).map((s) => ({
                label: s.label,
                url: s.url,
              })),
            },
            privateFields,
          );
        }
      },
      [CACHE_KEYS.chatKnowledgeSnapshot()],
    );

    return cached.value;
  },

  async retrieveRelevantContext(
    question: string,
    settings?: ChatbotSettingsData,
    topK = 8,
    options?: { includeDrafts?: boolean },
  ): Promise<RetrievedKnowledgeResult> {
    const activeSettings = settings ?? (await chatbotRepository.getOrCreateSettings());
    const [snapshot, textMatches] = await Promise.all([
      this.getSnapshot(activeSettings, options),
      chatbotRepository.searchKnowledgeTextIndex(question, 5),
    ]);

    const textMatchIds = new Set(textMatches.map((m) => m.id));
    const ranked = scoreKnowledgeRecords(question, snapshot.records, textMatchIds, topK);

    const records = ranked.map((r) => r.record);
    const sourcesUsed: ChatSourceUsed[] = ranked.map((r) => ({
      section: r.record.section,
      id: r.record.id,
      title: r.record.title,
      score: r.score,
    }));

    const contextLines = [
      `PROFILE SUMMARY (always-on): ${snapshot.profileSummary}`,
      records.length > 0 ? 'RELEVANT PORTFOLIO RECORDS:' : 'RELEVANT PORTFOLIO RECORDS: (none matched)',
      ...records.map(
        (rec, idx) => `[${idx + 1}] (${rec.section}:${rec.id}) ${rec.title}\n${rec.text}`,
      ),
    ];

    return {
      profileSummary: snapshot.profileSummary,
      records,
      sourcesUsed,
      contextText: contextLines.join('\n\n'),
      snapshot,
    };
  },

  /**
   * Evaluates knowledge coverage across all portfolio sections and custom FAQs so the admin
   * can spot empty or thin areas that lead to unanswered visitor questions.
   */
  async analyzeKnowledgeCoverage(): Promise<{
    overallScore: number;
    sections: Array<{
      section: string;
      label: string;
      recordCount: number;
      status: 'good' | 'thin' | 'empty';
      recommendation: string;
      adminHref: string;
    }>;
    generatedAt: string;
  }> {
    const snapshot = await this.getSnapshot();
    const specs: Array<{
      section: string;
      label: string;
      count: number;
      minGood: number;
      adminHref: string;
      emptyTip: string;
      thinTip: string;
    }> = [
      {
        section: 'profile',
        label: 'Profile & Hero',
        count: snapshot.profileSummary.trim().length > 20 ? 1 : 0,
        minGood: 1,
        adminHref: '/admin/profile',
        emptyTip: 'Add your headline, availability status, and public contact email.',
        thinTip: 'Verify headline, roles, and resume download link are complete.',
      },
      {
        section: 'experience',
        label: 'Work Experience',
        count: snapshot.experience.length,
        minGood: 2,
        adminHref: '/admin/experience',
        emptyTip: 'No published experience entries — recruiters ask about roles and companies first.',
        thinTip: 'Add impact metrics and technologies to each role for sharper answers.',
      },
      {
        section: 'projects',
        label: 'Projects & Case Studies',
        count: snapshot.projects.length,
        minGood: 3,
        adminHref: '/admin/projects',
        emptyTip: 'Publish at least 3 projects with architecture summaries and tech stacks.',
        thinTip: 'Add overview, architecture notes, and metrics to deepen project answers.',
      },
      {
        section: 'skills',
        label: 'Skills & Tech Stack',
        count: snapshot.skills.length,
        minGood: 3,
        adminHref: '/admin/skills',
        emptyTip: 'Add skill categories (Frontend, Backend, AI/LLM, Infra) so stack queries succeed.',
        thinTip: 'Group related tools across at least 3 categories for richer skill chips.',
      },
      {
        section: 'education',
        label: 'Education',
        count: snapshot.education.length,
        minGood: 1,
        adminHref: '/admin/education',
        emptyTip: 'Add degree and institution details so education questions are grounded.',
        thinTip: 'Include relevant coursework or honors if applicable.',
      },
      {
        section: 'certifications',
        label: 'Certifications',
        count: snapshot.certifications.length,
        minGood: 1,
        adminHref: '/admin/certifications',
        emptyTip: 'Optional: publish verified certifications to enrich credibility answers.',
        thinTip: 'Add skill tags to certifications.',
      },
      {
        section: 'articles',
        label: 'Technical Articles',
        count: snapshot.articles.length,
        minGood: 2,
        adminHref: '/admin/articles',
        emptyTip: 'Publish technical articles so the bot can share reading cards.',
        thinTip: 'Ensure excerpts and tags are populated on all published articles.',
      },
      {
        section: 'faq',
        label: 'Chatbot FAQs & Custom Knowledge',
        count: snapshot.faqs.length,
        minGood: 5,
        adminHref: '/admin/chats/knowledge',
        emptyTip: 'Add custom FAQs for hiring logistics, notice period, remote work, and consulting.',
        thinTip: 'Aim for 5+ FAQs covering common recruiter questions not listed on your resume.',
      },
    ];

    const sections = specs.map((spec) => {
      const status: 'good' | 'thin' | 'empty' =
        spec.count === 0 ? 'empty' : spec.count < spec.minGood ? 'thin' : 'good';
      return {
        section: spec.section,
        label: spec.label,
        recordCount: spec.count,
        status,
        recommendation:
          status === 'empty'
            ? spec.emptyTip
            : status === 'thin'
              ? spec.thinTip
              : 'Well covered for grounded chatbot answers.',
        adminHref: spec.adminHref,
      };
    });

    const weightedScore = sections.reduce((acc, s) => {
      if (s.status === 'good') return acc + 100;
      if (s.status === 'thin') return acc + 55;
      return acc;
    }, 0);

    return {
      overallScore: Math.round(weightedScore / sections.length),
      sections,
      generatedAt: new Date().toISOString(),
    };
  },

  invalidateCache: invalidateChatKnowledgeCache,
};
