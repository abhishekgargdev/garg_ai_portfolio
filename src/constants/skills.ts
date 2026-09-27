export interface SkillIconOption {
  value: string;
  label: string;
  group: string;
}

export const SKILL_LEVEL_MIN = 1;
export const SKILL_LEVEL_MAX = 5;

export const SKILL_LEVEL_LABELS: Record<number, string> = {
  1: 'Foundational',
  2: 'Working',
  3: 'Proficient',
  4: 'Advanced',
  5: 'Expert',
};

export const SKILL_CATEGORY_ICON_OPTIONS: readonly { value: string; label: string }[] = [
  { value: 'code', label: 'Programming Languages (Code)' },
  { value: 'layout', label: 'Frontend (Layout)' },
  { value: 'server', label: 'Backend & APIs (Server)' },
  { value: 'database', label: 'Databases & ORM (Database)' },
  { value: 'cloud', label: 'Cloud, DevOps & Reliability (Cloud)' },
  { value: 'network', label: 'Architecture & Distributed Systems (Network)' },
  { value: 'brain', label: 'AI & LLM Engineering (Brain)' },
  { value: 'shield', label: 'Testing, Quality & Security (Shield)' },
  { value: 'credit-card', label: 'Payments & Integrations (Payments)' },
  { value: 'wrench', label: 'Process & Tooling (Tooling)' },
] as const;

export type SkillCategoryIconKey = (typeof SKILL_CATEGORY_ICON_OPTIONS)[number]['value'];

/**
 * Exhaustive catalog of supported skill `iconKey` values.
 * Consumed by both the public Toolkit icon resolver and the admin form dropdown.
 */
export const SKILL_ICON_OPTIONS: readonly SkillIconOption[] = [
  // Programming Languages
  { value: 'javascript', label: 'JavaScript', group: 'Programming Languages' },
  { value: 'typescript', label: 'TypeScript', group: 'Programming Languages' },
  { value: 'python', label: 'Python', group: 'Programming Languages' },
  { value: 'go', label: 'Go', group: 'Programming Languages' },
  { value: 'sql', label: 'SQL', group: 'Programming Languages' },
  { value: 'cplusplus', label: 'C++', group: 'Programming Languages' },
  { value: 'c', label: 'C', group: 'Programming Languages' },

  // Frontend
  { value: 'react', label: 'React', group: 'Frontend' },
  { value: 'nextjs', label: 'Next.js', group: 'Frontend' },
  { value: 'tailwindcss', label: 'Tailwind CSS', group: 'Frontend' },
  { value: 'redux', label: 'Redux', group: 'Frontend' },
  { value: 'framer', label: 'Framer Motion', group: 'Frontend' },
  { value: 'html5', label: 'HTML5', group: 'Frontend' },
  { value: 'css', label: 'CSS3', group: 'Frontend' },
  { value: 'vite', label: 'Vite', group: 'Frontend' },

  // Backend & APIs
  { value: 'nodejs', label: 'Node.js', group: 'Backend & APIs' },
  { value: 'express', label: 'Express', group: 'Backend & APIs' },
  { value: 'nestjs', label: 'NestJS', group: 'Backend & APIs' },
  { value: 'fastapi', label: 'FastAPI', group: 'Backend & APIs' },
  { value: 'rest', label: 'REST APIs', group: 'Backend & APIs' },
  { value: 'graphql', label: 'GraphQL', group: 'Backend & APIs' },
  { value: 'websockets', label: 'WebSockets / Socket.IO', group: 'Backend & APIs' },
  { value: 'swagger', label: 'OpenAPI / Swagger', group: 'Backend & APIs' },

  // Databases & ORM
  { value: 'mongodb', label: 'MongoDB', group: 'Databases & ORM' },
  { value: 'postgresql', label: 'PostgreSQL', group: 'Databases & ORM' },
  { value: 'redis', label: 'Redis', group: 'Databases & ORM' },
  { value: 'upstash', label: 'Upstash Redis', group: 'Databases & ORM' },
  { value: 'mongoose', label: 'Mongoose', group: 'Databases & ORM' },
  { value: 'prisma', label: 'Prisma', group: 'Databases & ORM' },

  // Cloud, DevOps & Reliability
  { value: 'aws', label: 'AWS', group: 'Cloud, DevOps & Reliability' },
  { value: 'docker', label: 'Docker', group: 'Cloud, DevOps & Reliability' },
  { value: 'kubernetes', label: 'Kubernetes', group: 'Cloud, DevOps & Reliability' },
  { value: 'cicd', label: 'CI/CD / GitHub Actions', group: 'Cloud, DevOps & Reliability' },
  { value: 'azure-devops', label: 'Azure DevOps', group: 'Cloud, DevOps & Reliability' },
  { value: 'vercel', label: 'Vercel', group: 'Cloud, DevOps & Reliability' },
  { value: 'nginx', label: 'Nginx', group: 'Cloud, DevOps & Reliability' },
  { value: 'linux', label: 'Linux', group: 'Cloud, DevOps & Reliability' },
  { value: 'cloudflare', label: 'Cloudflare', group: 'Cloud, DevOps & Reliability' },

  // Architecture & Distributed Systems
  { value: 'system-design', label: 'System Design', group: 'Architecture & Distributed Systems' },
  { value: 'microservices', label: 'Microservices', group: 'Architecture & Distributed Systems' },
  { value: 'queues', label: 'Message Queues', group: 'Architecture & Distributed Systems' },
  { value: 'kafka', label: 'Apache Kafka', group: 'Architecture & Distributed Systems' },
  { value: 'rabbitmq', label: 'RabbitMQ', group: 'Architecture & Distributed Systems' },

  // AI & LLM Engineering
  { value: 'openai', label: 'OpenAI API', group: 'AI & LLM Engineering' },
  { value: 'claude', label: 'Anthropic Claude', group: 'AI & LLM Engineering' },
  { value: 'anthropic', label: 'Anthropic', group: 'AI & LLM Engineering' },
  { value: 'gemini', label: 'Google Gemini', group: 'AI & LLM Engineering' },
  { value: 'rag', label: 'RAG Pipelines', group: 'AI & LLM Engineering' },
  { value: 'prompt-engineering', label: 'Prompt Engineering', group: 'AI & LLM Engineering' },
  { value: 'langchain', label: 'LangChain', group: 'AI & LLM Engineering' },

  // Testing, Quality & Security
  { value: 'jest', label: 'Jest', group: 'Testing, Quality & Security' },
  { value: 'playwright', label: 'Playwright', group: 'Testing, Quality & Security' },
  { value: 'vitest', label: 'Vitest', group: 'Testing, Quality & Security' },
  { value: 'cypress', label: 'Cypress', group: 'Testing, Quality & Security' },
  { value: 'owasp', label: 'OWASP Security', group: 'Testing, Quality & Security' },
  { value: 'jwt', label: 'JWT & Authentication', group: 'Testing, Quality & Security' },

  // Payments & Integrations
  { value: 'stripe', label: 'Stripe', group: 'Payments & Integrations' },
  { value: 'razorpay', label: 'Razorpay', group: 'Payments & Integrations' },
  { value: 'webhooks', label: 'Webhooks', group: 'Payments & Integrations' },
  { value: 'cloudinary', label: 'Cloudinary', group: 'Payments & Integrations' },
  { value: 'postman', label: 'Postman', group: 'Payments & Integrations' },

  // Process & Tooling
  { value: 'git', label: 'Git', group: 'Process & Tooling' },
  { value: 'github', label: 'GitHub', group: 'Process & Tooling' },
  { value: 'agile', label: 'Agile / Scrum', group: 'Process & Tooling' },
  { value: 'jira', label: 'Jira', group: 'Process & Tooling' },
] as const;

export const SUPPORTED_SKILL_ICON_KEYS: readonly string[] = SKILL_ICON_OPTIONS.map(
  (option) => option.value,
);

export const SKILL_ICON_DROPDOWN_OPTIONS = SKILL_ICON_OPTIONS.map((option) => ({
  value: option.value,
  label: `${option.label} (${option.group})`,
}));
