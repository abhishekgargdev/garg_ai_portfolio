import type { ComponentType } from 'react';
import {
  Activity,
  BookOpenCheck,
  Boxes,
  BrainCircuit,
  Cloud,
  Code2,
  Container,
  Cpu,
  CreditCard,
  Database,
  FileCode2,
  FlaskConical,
  GitBranch,
  Globe,
  HardDrive,
  Image,
  Kanban,
  KeyRound,
  Layers,
  Layout,
  Lock,
  MessageSquareCode,
  Network,
  Palette,
  Radio,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Webhook,
  Workflow,
  Wrench,
  Zap,
} from 'lucide-react';

export type SkillIconComponent = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

/**
 * Central icon registry mapping normalized `iconKey` strings to Lucide engineering icons.
 * Unknown keys fall back to `FALLBACK_SKILL_ICON` (generic chip icon).
 */
export const SKILL_ICON_MAP: Record<string, SkillIconComponent> = {
  // Programming Languages
  javascript: FileCode2,
  js: FileCode2,
  typescript: Code2,
  ts: Code2,
  python: Terminal,
  go: Terminal,
  golang: Terminal,
  sql: Database,
  cplusplus: Code2,
  'c++': Code2,
  c: Code2,

  // Frontend
  react: Layout,
  nextjs: Globe,
  'next.js': Globe,
  tailwindcss: Palette,
  tailwind: Palette,
  redux: Layers,
  framer: Sparkles,
  motion: Sparkles,
  html5: FileCode2,
  css: Palette,
  vite: Zap,

  // Backend & APIs
  nodejs: Server,
  node: Server,
  express: Server,
  nestjs: Boxes,
  fastapi: Zap,
  rest: Workflow,
  graphql: Network,
  websockets: Radio,
  socketio: Radio,
  swagger: BookOpenCheck,

  // Databases & ORM
  mongodb: Database,
  postgresql: Database,
  postgres: Database,
  redis: HardDrive,
  upstash: HardDrive,
  mongoose: Database,
  prisma: Database,

  // Cloud, DevOps & Reliability
  aws: Cloud,
  docker: Container,
  kubernetes: Boxes,
  cicd: Workflow,
  'ci-cd': Workflow,
  githubactions: Workflow,
  'azure-devops': Cloud,
  azuredevops: Cloud,
  vercel: Globe,
  nginx: Server,
  linux: Terminal,
  cloudflare: ShieldCheck,

  // Architecture & Distributed Systems
  'system-design': Network,
  microservices: Boxes,
  queues: Layers,
  kafka: Activity,
  rabbitmq: Layers,

  // AI & LLM Engineering
  openai: Sparkles,
  claude: BrainCircuit,
  anthropic: BrainCircuit,
  gemini: Sparkles,
  rag: BookOpenCheck,
  'prompt-engineering': MessageSquareCode,
  langchain: Workflow,

  // Testing, Quality & Security
  jest: FlaskConical,
  playwright: FlaskConical,
  vitest: FlaskConical,
  cypress: FlaskConical,
  owasp: ShieldCheck,
  jwt: KeyRound,
  security: Lock,

  // Payments & Integrations
  stripe: CreditCard,
  razorpay: CreditCard,
  webhooks: Webhook,
  cloudinary: Image,
  postman: Send,

  // Process & Tooling
  git: GitBranch,
  github: GitBranch,
  agile: Kanban,
  jira: Kanban,
  branch: GitBranch,
};

export const FALLBACK_SKILL_ICON: SkillIconComponent = Cpu;

export const SKILL_CATEGORY_ICON_MAP: Record<string, SkillIconComponent> = {
  code: Code2,
  layout: Layout,
  server: Server,
  database: Database,
  cloud: Cloud,
  network: Network,
  brain: BrainCircuit,
  shield: ShieldCheck,
  'credit-card': CreditCard,
  wrench: Wrench,
};

/**
 * Resolves a skill `iconKey` to its icon component, falling back to a generic chip icon (`Cpu`).
 */
export function resolveSkillIcon(iconKey?: string): SkillIconComponent {
  if (!iconKey) return FALLBACK_SKILL_ICON;
  const normalized = iconKey.trim().toLowerCase();
  return SKILL_ICON_MAP[normalized] ?? FALLBACK_SKILL_ICON;
}

/**
 * Resolves a category `icon` key to its Lucide icon component, falling back to `Cpu`.
 */
export function resolveSkillCategoryIcon(iconKey?: string): SkillIconComponent {
  if (!iconKey) return FALLBACK_SKILL_ICON;
  const normalized = iconKey.trim().toLowerCase();
  return SKILL_CATEGORY_ICON_MAP[normalized] ?? FALLBACK_SKILL_ICON;
}
