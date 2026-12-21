import assert from 'node:assert/strict';
import test from 'node:test';
import { RESUME_DEFAULT_SECTION_ORDER } from '@/constants/resume';
import {
  buildResumeFilename,
  extractTextFromPdfBuffer,
  runAtsCheck,
} from '@/lib/resume/ats-checker';
import {
  COUNTRY_RESUME_RULES,
  formatResumeDate,
  getCountryRule,
  resolveRecommendedPageLimit,
} from '@/lib/resume/countryRules';
import {
  renderResumeDocxBuffer,
  renderResumePdfBuffer,
  renderResumePlainText,
} from '@/lib/resume/exporters';
import {
  assertSafeExternalUrl,
  isBlockedIpAddress,
  stripHtmlToJobText,
} from '@/lib/resume/jd-fetcher';
import { classifyJdKeywordsAgainstEvidence, resumeService } from '@/services/resume.service';
import type { ResumeSelectedContent, ResumeStyleConfig } from '@/types/resume';

const SAMPLE_CONTENT: ResumeSelectedContent = {
  header: {
    fullName: 'Abhishek Garg',
    headline: 'Senior AI & Full Stack Engineer',
    email: 'abhishek@example.com',
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedinUrl: 'https://linkedin.com/in/abhishekgarg',
    githubUrl: 'https://github.com/abhishekgarg',
    portfolioUrl: 'https://abhishekgarg.dev',
    nationality: 'Indian',
    visaStatus: 'Ready to Relocate',
    includeRefereesLine: true,
    includePhoto: false,
    photoUrl: '',
  },
  summary:
    'Senior AI & Full Stack Engineer with 4+ years building production Next.js, TypeScript, Node.js, and multi-provider LLM applications with measurable latency and cost improvements.',
  experiences: [
    {
      id: 'exp-1',
      company: 'Acme AI Labs',
      role: 'Senior Full Stack Engineer',
      location: 'Bengaluru, India',
      startDate: '2023-03',
      endDate: null,
      selected: true,
      relevanceScore: 95,
      bullets: [
        {
          id: 'b-1',
          text: 'Architected Next.js App Router and TypeScript RAG platform serving 25K monthly requests with 42% lower p95 latency.',
          originalText: '',
          selected: true,
          relevanceScore: 96,
        },
        {
          id: 'b-2',
          text: 'Engineered Redis caching and MongoDB compound indexes reducing API response times from 620ms to 140ms.',
          originalText: '',
          selected: true,
          relevanceScore: 90,
        },
      ],
    },
  ],
  projects: [
    {
      id: 'proj-1',
      title: 'Multi-Provider LLM Router',
      tagline: 'Resilient LLM orchestration with fallback and telemetry',
      url: 'https://github.com/abhishekgarg/llm-router',
      techStack: ['TypeScript', 'Next.js', 'Node.js', 'Upstash Redis'],
      bullets: [
        {
          id: 'pb-1',
          text: 'Built schema-validated multi-provider LLM fallback router supporting streaming and token cost tracking.',
          originalText: '',
          selected: true,
          relevanceScore: 92,
        },
      ],
      selected: true,
      relevanceScore: 94,
    },
  ],
  skills: [
    {
      id: 'sk-1',
      category: 'Languages & Frameworks',
      items: ['TypeScript', 'Next.js', 'React', 'Node.js'],
      selected: true,
      relevanceScore: 98,
    },
    {
      id: 'sk-2',
      category: 'AI & Data',
      items: ['LLM Integrations', 'RAG', 'MongoDB', 'Upstash Redis'],
      selected: true,
      relevanceScore: 95,
    },
  ],
  education: [
    {
      id: 'edu-1',
      institution: 'National Institute of Technology',
      degree: 'B.Tech',
      field: 'Computer Science',
      startDate: '2017-08',
      endDate: '2021-05',
      grade: '8.7 CGPA',
      honors: ['Ranked top 5% in Computer Science cohort'],
      selected: true,
    },
  ],
  certifications: [
    {
      id: 'cert-1',
      title: 'AWS Certified Developer – Associate',
      issuer: 'Amazon Web Services',
      issueDate: '2024-02',
      credentialUrl: 'https://aws.amazon.com/verification',
      selected: true,
      relevanceScore: 80,
    },
  ],
  achievements: [
    {
      id: 'ach-1',
      title: 'Outstanding Achiever Award',
      description: 'Recognized for shipping resilient production microservices.',
      metric: 'Q2 2024',
      date: '2024-06-30',
      selected: true,
      relevanceScore: 92,
    },
  ],
  matchedKeywords: ['TypeScript', 'Next.js', 'Node.js', 'RAG', 'MongoDB'],
};

const SAMPLE_STYLE: ResumeStyleConfig = {
  templateKey: 'classic',
  fontSize: 'md',
  margins: 'normal',
  sectionOrder: RESUME_DEFAULT_SECTION_ORDER,
  showKeywordsSection: true,
  euStyle: 'standard',
};

test('country rules enforce page sizes, spelling, photo norms, and US 1-page rule', () => {
  assert.equal(getCountryRule('us_ca').pageSize, 'LETTER');
  assert.equal(getCountryRule('us_ca').spelling, 'US');
  assert.equal(getCountryRule('us_ca').photoAllowed, false);
  assert.equal(resolveRecommendedPageLimit('us_ca', 6), 1);
  assert.equal(resolveRecommendedPageLimit('us_ca', 12), 1);

  assert.equal(getCountryRule('india').pageSize, 'A4');
  assert.equal(getCountryRule('uk_eu').documentTitle, 'CV');
  assert.equal(getCountryRule('uae_gulf').allowedPersonalFields.includes('visaStatus'), true);
  assert.equal(getCountryRule('au_nz').allowedPersonalFields.includes('referees'), true);
  assert.equal(Object.keys(COUNTRY_RESUME_RULES).length, 5);

  assert.equal(formatResumeDate('2023-03', 'MMM YYYY'), 'Mar 2023');
  assert.equal(formatResumeDate('2023-03', 'MM/YYYY'), '03/2023');
  assert.equal(formatResumeDate(null, 'MMM YYYY'), 'Present');
});

test('buildResumeFilename formats and sanitizes unsafe characters', () => {
  const fixedDate = new Date('2026-11-26T12:00:00Z');
  assert.equal(
    buildResumeFilename('Senior AI / Full Stack Engineer', 'OpenAI Inc.', 'pdf', fixedDate),
    'AbhishekGarg_Senior_AI_Full_Stack_Engineer_OpenAI_Inc_20261126.pdf',
  );
  assert.equal(
    buildResumeFilename('../../../etc/passwd', '', 'docx', fixedDate),
    'AbhishekGarg_etc_passwd_General_20261126.docx',
  );
});

test('assertSafeExternalUrl blocks local, private, metadata, and non-http URLs', async () => {
  const blockedUrls = [
    'http://localhost:3000/secret',
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/internal',
    'http://192.168.1.5/router',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'https://user:pass@example.com/job',
  ];

  for (const url of blockedUrls) {
    await assert.rejects(() => assertSafeExternalUrl(url), /not allowed|http:\/\/ or https:\/\/|credentials/i);
  }

  assert.equal(isBlockedIpAddress('127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('169.254.169.254'), true);
  assert.equal(isBlockedIpAddress('::1'), true);
  assert.equal(isBlockedIpAddress('8.8.8.8'), false);

  const cleaned = stripHtmlToJobText(
    '<html><head><script>evil()</script><style>body{}</style></head><body><nav>Nav</nav><main><h1>Senior AI Engineer</h1><ul><li>Build Next.js &amp; LLM systems</li></ul></main><footer>Footer</footer></body></html>',
  );
  assert.match(cleaned, /Senior AI Engineer/);
  assert.match(cleaned, /Build Next\.js & LLM systems/);
  assert.doesNotMatch(cleaned, /evil\(\)/);
  assert.doesNotMatch(cleaned, /Footer/);
});

test('classifyJdKeywordsAgainstEvidence strictly isolates unverified skills as gaps', () => {
  const result = classifyJdKeywordsAgainstEvidence(
    {
      requiredSkills: ['TypeScript', 'Next.js', 'Rust', 'Kubernetes'],
      keywords: ['RAG', 'Upstash Redis'],
      niceToHaves: ['GraphQL'],
    },
    {
      profile: {
        headline: 'Senior AI & Full Stack Engineer',
        roles: ['Full Stack Engineer'],
      },
      about: {
        summary: 'Built production RAG pipelines and TypeScript services.',
      },
      experiences: [
        {
          company: 'Acme AI',
          role: 'Senior Engineer',
          summary: 'Shipped Upstash Redis caching and Next.js SSR.',
          achievements: ['Reduced latency by 40%'],
          technologies: [{ name: 'Next.js' }],
        },
      ],
      projects: [],
      skills: [
        {
          skills: [{ name: 'TypeScript' }, { name: 'Next.js' }],
        },
      ],
      certifications: [],
      achievements: [],
    },
  );

  assert.deepEqual(result.matchedKeywords, ['TypeScript', 'Next.js']);
  assert.equal(
    result.missingWithEvidence.some((m) => m.keyword === 'RAG'),
    true,
  );
  assert.equal(
    result.missingWithEvidence.some((m) => m.keyword === 'Upstash Redis'),
    true,
  );
  assert.equal(result.missingSkills.includes('Rust'), true);
  assert.equal(result.missingSkills.includes('Kubernetes'), true);
  assert.equal(result.missingSkills.includes('GraphQL'), true);
  assert.equal(result.matchedKeywords.includes('Rust'), false);
});

test('real @react-pdf/renderer PDF, DOCX, and TXT exporters produce ATS-verified outputs', async () => {
  const pdfBuffer = await renderResumePdfBuffer(SAMPLE_CONTENT, SAMPLE_STYLE, 'india');
  assert.equal(pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-');

  const extracted = extractTextFromPdfBuffer(pdfBuffer);
  assert.ok(extracted.text.length > 200, 'Expected substantial extracted text from real PDF');
  assert.match(extracted.text, /Abhishek Garg/i);
  assert.match(extracted.text, /Acme AI Labs/);
  assert.match(extracted.text, /KEY PROJECTS/i);
  assert.match(extracted.text, /ACHIEVEMENTS & AWARDS/i);
  assert.doesNotMatch(extracted.text, /INDEPENDENT PROJECTS/i);

  const report = runAtsCheck({
    pdfBuffer,
    content: SAMPLE_CONTENT,
    style: SAMPLE_STYLE,
    country: 'india',
    jdKeywords: ['TypeScript', 'Next.js', 'Node.js', 'RAG', 'MongoDB'],
    pageLimit: 1,
  });

  assert.equal(report.textSelectable, true);
  assert.ok(report.score >= 85, `Expected ATS score >= 85, got ${report.score}`);
  assert.equal(report.missingExpectedHeadings.length, 0);
  assert.equal(report.keywordCoveragePct, 100);
  assert.equal(report.dateFormatConsistent, true);

  const docxBuffer = await renderResumeDocxBuffer(SAMPLE_CONTENT, SAMPLE_STYLE, 'us_ca');
  assert.equal(docxBuffer.subarray(0, 2).toString('ascii'), 'PK');
  assert.ok(docxBuffer.length > 2000);

  const txt = renderResumePlainText(SAMPLE_CONTENT, SAMPLE_STYLE, 'au_nz');
  assert.match(txt, /ABHISHEK GARG/);
  assert.match(txt, /Referees available upon request\./);
  assert.match(txt, /Acme AI Labs/);
});

test('generatePublicResumeDownload generates live PDF, DOCX, and TXT resumes via server exporters', async () => {
  const prevUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  try {
    const pdfRes = await resumeService.generatePublicResumeDownload({
      format: 'pdf',
      userAgent: 'Mozilla/5.0 Chrome/130.0',
      referrer: null,
      source: 'hero',
    });
    assert.equal(pdfRes.mimeType, 'application/pdf');
    assert.match(pdfRes.filename, /\.pdf$/i);
    assert.equal(pdfRes.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

    const docxRes = await resumeService.generatePublicResumeDownload({
      format: 'docx',
      userAgent: 'Mozilla/5.0 Chrome/130.0',
      referrer: null,
      source: 'resume-page',
    });
    assert.equal(
      docxRes.mimeType,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    );
    assert.match(docxRes.filename, /\.docx$/i);
    assert.equal(docxRes.buffer.subarray(0, 2).toString('ascii'), 'PK');

    const txtRes = await resumeService.generatePublicResumeDownload({
      format: 'txt',
      userAgent: 'Mozilla/5.0 Chrome/130.0',
      referrer: null,
      source: 'resume-page',
    });
    assert.equal(txtRes.mimeType, 'text/plain; charset=utf-8');
    assert.match(txtRes.filename, /\.txt$/i);
    assert.match(txtRes.buffer.toString('utf-8'), /ABHISHEK GARG/i);
  } finally {
    if (prevUri !== undefined) process.env.MONGODB_URI = prevUri;
  }
});

test('getPublicResumeDocumentData returns clean client-renderable payload without server PDFKit', async () => {
  const prevUri = process.env.MONGODB_URI;
  delete process.env.MONGODB_URI;
  try {
    const payload = await resumeService.getPublicResumeDocumentData();
    assert.ok(payload.content.header.fullName.length > 0);
    assert.ok(payload.style.sectionOrder.length > 0);
    assert.equal(payload.country, 'india');
    assert.equal(payload.style.sectionOrder.includes('achievements'), true);
    assert.equal(getCountryRule(payload.country).sectionHeadings.projects, 'Key Projects');
    assert.match(payload.filename, /\.pdf$/i);
  } finally {
    if (prevUri !== undefined) process.env.MONGODB_URI = prevUri;
  }
});
