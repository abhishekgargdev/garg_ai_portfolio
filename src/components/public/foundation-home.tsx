'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Database,
  Layers,
  Lock,
  Palette,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ADMIN_ROUTES } from '@/constants/routes';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CodeBlock,
  Drawer,
  Input,
  Modal,
  RichTextEditor,
  SectionHeader,
  Switch,
  Tabs,
  TagInput,
  useToast,
} from '@/components/ui';
import {
  CountUp,
  FadeIn,
  MagneticButton,
  Marquee,
  ScrollReveal,
  SlideUp,
  Stagger,
  StaggerItem,
  TextReveal,
  TiltCard,
  Typewriter,
} from '@/components/motion';

const STACK_ITEMS = [
  'Next.js App Router',
  'TypeScript Strict',
  'Tailwind CSS',
  'Framer Motion',
  'MongoDB & Mongoose',
  'Upstash Redis',
  'Multi-Provider AI Router',
  'Cloudinary Media',
  'Nodemailer + Bundled EJS',
  'Zod Validation',
];

const FOUNDATION_PILLARS = [
  {
    icon: Database,
    title: 'Layered Backend & Cache',
    meta: 'Mongoose · Upstash Redis · 60s TTL',
    description:
      'Serverless-cached MongoDB connections, repository-service separation, versioned document history (last 5 snapshots), and tag-based Redis cache invalidation.',
  },
  {
    icon: Lock,
    title: 'Hardened Single-Admin Auth',
    meta: 'JWT (jose) · bcrypt · TOTP 2FA · CSRF',
    description:
      'Edge middleware guarding /admin and /api/admin with sliding 7-day httpOnly cookies, Redis login lockout (5 attempts / 15 min), and AES-256-GCM token encryption.',
  },
  {
    icon: Bot,
    title: 'Multi-Provider AI Service Layer',
    meta: 'Gemini · Grok · NVIDIA · Zod Repair',
    description:
      'Round-robin key pools with Redis cooldowns on 429s, per-task provider fallback chains, strict Zod JSON validation with single-pass repair, and AiUsage logging.',
  },
  {
    icon: Layers,
    title: 'Config-Driven Section Engine',
    meta: 'Form · JSON · AI Suggest · Live Preview',
    description:
      'One reusable <SectionManager /> and generic REST endpoints powering drag-reorder, bulk publish/hide/delete, row-validated JSON import, and device-framed draft previews.',
  },
];

const SAMPLE_CONFIG_SNIPPET = `registerSection({
  key: 'projects',
  label: 'Projects',
  zodSchema: projectSchema,
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'summary', label: 'Summary', type: 'markdown', required: true },
    { name: 'tags', label: 'Stack', type: 'tags' },
  ],
});`;

export function FoundationHome() {
  const { toast } = useToast();
  const [demoTab, setDemoTab] = useState('controls');
  const [demoTags, setDemoTags] = useState<string[]>(['Next.js', 'TypeScript', 'Node.js', 'LLMs']);
  const [demoSwitch, setDemoSwitch] = useState(true);
  const [demoMarkdown, setDemoMarkdown] = useState(
    '### Reusable Markdown Editor\nSupports **bold**, *italic*, lists, and safe `react-markdown` rendering.',
  );
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoDrawerOpen, setDemoDrawerOpen] = useState(false);
  const [simulatingLoad, setSimulatingLoad] = useState(false);

  const handleSimulatedAsync = () => {
    setSimulatingLoad(true);
    window.setTimeout(() => {
      setSimulatingLoad(false);
      toast({
        variant: 'success',
        title: 'Async action completed',
        description: 'Buttons lock automatically with an inline spinner during work.',
      });
    }, 850);
  };

  return (
    <main className="relative">
      {/* Hero Section */}
      <section className="container-page py-16 md:py-24 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-center space-y-6 lg:col-span-7">
            <FadeIn>
              <p className="text-sm font-medium text-[var(--accent-solid)]">
                Abhishek Garg · Senior AI &amp; Full Stack Engineer
              </p>
            </FadeIn>

            <h1
              className="font-bold tracking-tight text-[var(--text-primary)]"
              style={{ fontSize: 'var(--text-hero)', lineHeight: 1.08 }}
            >
              <TextReveal text="Engineering resilient full-stack systems and production AI." />
            </h1>

            <SlideUp delay={0.12}>
              <p className="max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                Focused on{' '}
                <Typewriter
                  phrases={[
                    'Next.js App Router & TypeScript.',
                    'MERN & distributed Node.js APIs.',
                    'Production LLM integrations & routing.',
                    'Accessible, high-craft web interfaces.',
                  ]}
                  className="font-semibold text-[var(--text-primary)]"
                />
              </p>
            </SlideUp>

            <SlideUp delay={0.18}>
              <p className="max-w-xl text-sm leading-relaxed text-[var(--text-muted)]">
                This platform foundation provides the design system, animated canvas backdrop,
                hardened single-admin authentication, Redis caching, multi-provider AI router, and
                config-driven CMS engine ready for every portfolio section.
              </p>
            </SlideUp>

            <SlideUp delay={0.24}>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <MagneticButton>
                  <Link href={ADMIN_ROUTES.DASHBOARD}>
                    <Button size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
                      Launch Admin Console
                    </Button>
                  </Link>
                </MagneticButton>
                <a href="#design-system">
                  <Button variant="outline" size="lg" leftIcon={<Palette className="h-4 w-4" />}>
                    Explore UI Primitives
                  </Button>
                </a>
              </div>
            </SlideUp>
          </div>

          {/* Right Column Focal Visual */}
          <div className="lg:col-span-5">
            <SlideUp delay={0.15} className="h-full">
              <TiltCard maxTilt={4} className="h-full">
                <Card
                  variant="gradientBorder"
                  padding="lg"
                  className="flex h-full flex-col justify-between gap-6"
                >
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[var(--accent-solid)]">
                      Platform Foundation Readiness
                    </p>
                    <h2 className="text-xl font-bold text-[var(--text-primary)]">
                      Modular Portfolio Architecture
                    </h2>
                    <p className="text-sm text-[var(--text-muted)]">
                      Every upcoming section—Projects, Experience, Articles, Resume, and Inbox—plugs
                      into this shared engine with zero duplicated boilerplate.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 border-y border-[var(--border-subtle)] py-5">
                    <div>
                      <p className="text-2xl font-bold text-[var(--text-primary)]">
                        <CountUp to={28} suffix="+" />
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">UI &amp; Motion Primitives</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-[var(--text-primary)]">
                        <CountUp to={3} />
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">AI Providers w/ Fallback</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-[var(--text-primary)]">
                        <CountUp to={60} suffix="s" />
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">Public Redis Cache TTL</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-[var(--text-primary)]">
                        <CountUp to={5} />
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">Document Version Snapshots</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
                    <span>Rubik Typography · Dark &amp; Light Tokens</span>
                    <Link
                      href={ADMIN_ROUTES.SECTION('blueprints')}
                      className="font-medium text-[var(--accent-solid)] hover:underline whitespace-nowrap"
                    >
                      Open Section Engine
                    </Link>
                  </div>
                </Card>
              </TiltCard>
            </SlideUp>
          </div>
        </div>
      </section>

      {/* Marquee Divider */}
      <Marquee items={STACK_ITEMS} />

      {/* Architecture Section */}
      <section id="architecture" className="container-page py-[var(--space-section)]">
        <ScrollReveal>
          <SectionHeader
            eyebrow="Core Infrastructure"
            title="Built for maintainability from day one"
            subtitle="Strict separation across route handlers, services, repositories, Zod schemas, and environment configuration."
          />
        </ScrollReveal>

        <Stagger className="mt-10 grid gap-6 md:grid-cols-2">
          {FOUNDATION_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <StaggerItem key={pillar.title}>
                <Card variant="glass" interactive className="h-full">
                  <CardHeader>
                    <div className="space-y-1.5">
                      <p className="text-xs text-[var(--text-muted)]">{pillar.meta}</p>
                      <CardTitle>{pillar.title}</CardTitle>
                    </div>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
                      <Icon className="h-5 w-5" />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                      {pillar.description}
                    </p>
                  </CardContent>
                </Card>
              </StaggerItem>
            );
          })}
        </Stagger>
      </section>

      {/* Interactive Design System Verification */}
      <section
        id="design-system"
        className="container-page border-t border-[var(--border-subtle)] py-[var(--space-section)]"
      >
        <ScrollReveal>
          <SectionHeader
            eyebrow="Design System"
            title="Interactive UI & Feedback Primitives"
            subtitle="Every primitive respects dark/light CSS tokens, keyboard focus rings, reduced motion, and 44px touch targets."
          />
        </ScrollReveal>

        <div className="mt-8 space-y-6">
          <Tabs
            layoutGroupId="foundation-demo-tabs"
            activeTab={demoTab}
            onChange={setDemoTab}
            tabs={[
              { id: 'controls', label: 'Controls & Feedback' },
              { id: 'editor', label: 'Markdown & Tags' },
              { id: 'engine', label: 'Section Config' },
            ]}
          />

          {demoTab === 'controls' && (
            <Card variant="glass" padding="lg">
              <div className="grid gap-8 lg:grid-cols-2">
                <div className="space-y-5">
                  <div>
                    <CardTitle>Action Variants &amp; Async Lock</CardTitle>
                    <CardDescription className="mt-1">
                      Buttons automatically display an inline spinner and disable during work.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      isLoading={simulatingLoad}
                      onClick={handleSimulatedAsync}
                      leftIcon={<Zap className="h-4 w-4" />}
                    >
                      Trigger Async Action
                    </Button>
                    <Button variant="secondary" onClick={() => setDemoModalOpen(true)}>
                      Open Modal
                    </Button>
                    <Button variant="outline" onClick={() => setDemoDrawerOpen(true)}>
                      Open Drawer
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        toast({
                          variant: 'info',
                          title: 'Toast Notification',
                          description: 'Consistent feedback for create, update, copy, and error events.',
                        })
                      }
                    >
                      Show Toast
                    </Button>
                  </div>
                </div>

                <div className="space-y-4">
                  <Input placeholder="Try typing in this token-styled input..." />
                  <Switch
                    checked={demoSwitch}
                    onChange={setDemoSwitch}
                    label="Publish item immediately"
                    description="Toggles public visibility and invalidates the 60s Redis cache."
                  />
                </div>
              </div>
            </Card>
          )}

          {demoTab === 'editor' && (
            <Card variant="glass" padding="lg">
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-3">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    MultiSelect / Tag Input
                  </p>
                  <TagInput
                    value={demoTags}
                    onChange={setDemoTags}
                    suggestions={['MongoDB', 'Upstash Redis', 'Docker', 'AWS', 'GraphQL']}
                  />
                </div>
                <div className="space-y-3">
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Markdown Editor with Live Preview
                  </p>
                  <RichTextEditor value={demoMarkdown} onChange={setDemoMarkdown} rows={5} />
                </div>
              </div>
            </Card>
          )}

          {demoTab === 'engine' && (
            <div id="section-engine" className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <CodeBlock
                  filename="src/sections/registry.ts"
                  language="typescript"
                  code={SAMPLE_CONFIG_SNIPPET}
                />
              </div>
              <Card variant="glass" padding="lg" className="lg:col-span-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <CardTitle>Zero-Boilerplate CMS Expansion</CardTitle>
                  <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                    Registering a section config automatically enables paginated admin CRUD,
                    drag-to-reorder, bulk publish/hide/delete, row-validated JSON import/export,
                    AI Suggest field diffs, and a cached public endpoint.
                  </p>
                </div>
                <Link href={ADMIN_ROUTES.SECTION('blueprints')}>
                  <Button leftIcon={<Sparkles className="h-4 w-4" />}>
                    Test SectionManager in Admin
                  </Button>
                </Link>
              </Card>
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border-subtle)] py-10">
        <div className="container-page flex flex-col items-center justify-between gap-4 text-xs text-[var(--text-muted)] sm:flex-row">
          <p>© {new Date().getFullYear()} Abhishek Garg. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <a href="#architecture" className="hover:text-[var(--text-primary)] transition-colors">
              Architecture
            </a>
            <a href="#design-system" className="hover:text-[var(--text-primary)] transition-colors">
              Design System
            </a>
            <Link
              href={ADMIN_ROUTES.DASHBOARD}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Admin
            </Link>
          </div>
        </div>
      </footer>

      <Modal
        open={demoModalOpen}
        onClose={() => setDemoModalOpen(false)}
        title="Accessible Modal Primitive"
        description="Closes via Escape key, backdrop click, or action buttons."
        footer={
          <Button size="sm" onClick={() => setDemoModalOpen(false)}>
            Got it
          </Button>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Shared across ConfirmDialog, CommandPalette (Ctrl+K), and JSON Import validation previews.
        </p>
      </Modal>

      <Drawer
        open={demoDrawerOpen}
        onClose={() => setDemoDrawerOpen(false)}
        title="Slide-Over Drawer Primitive"
        description="Powers the SectionManager Create/Edit drawer and mobile bottom-sheet nav."
        footer={
          <Button size="sm" onClick={() => setDemoDrawerOpen(false)}>
            Close Drawer
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          Drawers support right, left, and bottom-sheet presentations with locked body scroll and
          keyboard dismissal.
        </p>
      </Drawer>
    </main>
  );
}
