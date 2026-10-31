export const LEARNING_DOMAINS = [
  'Frontend',
  'Backend',
  'Databases',
  'Cloud/DevOps',
  'System Design',
  'AI/LLM',
  'Security',
  'Testing',
  'Soft Skills',
] as const;
export type LearningDomain = (typeof LEARNING_DOMAINS)[number];

export const LEARNING_TOPIC_CATEGORIES = [
  'current_stack',
  'system_design',
  'emerging_tech',
  'target_company',
  'weak_area',
] as const;
export type LearningTopicCategory = (typeof LEARNING_TOPIC_CATEGORIES)[number];

export const LEARNING_TOPIC_CATEGORY_LABELS: Record<LearningTopicCategory, string> = {
  current_stack: 'Current Stack (Deepening)',
  system_design: 'System Design',
  emerging_tech: 'Emerging Tech',
  target_company: 'Target Company Stack',
  weak_area: 'Weak Area Focus',
};

export const LEARNING_DIFFICULTIES = ['intermediate', 'advanced', 'staff'] as const;
export type LearningDifficulty = (typeof LEARNING_DIFFICULTIES)[number];

export const LEARNING_COACH_STATUSES = ['new', 'learning', 'done', 'revisit'] as const;
export type LearningCoachStatus = (typeof LEARNING_COACH_STATUSES)[number];

export const EXPLAIN_STYLES = ['simpler', 'deeper', 'analogy', 'hinglish'] as const;
export type ExplainStyle = (typeof EXPLAIN_STYLES)[number];

export const EXPLAIN_STYLE_META: Record<
  ExplainStyle,
  { label: string; description: string }
> = {
  simpler: {
    label: 'Simpler',
    description: 'Strip jargon and explain from first principles',
  },
  deeper: {
    label: 'Deeper',
    description: 'Internal mechanics, memory/network trade-offs & edge cases',
  },
  analogy: {
    label: 'With Analogy',
    description: 'Memorable real-world mental model mapped to engineering',
  },
  hinglish: {
    label: 'In Hinglish',
    description: 'Conversational Hindi + English explanation for rapid intuition',
  },
};

export const LEARNING_QUESTION_TYPES = ['mcq', 'short_answer', 'scenario'] as const;
export type LearningQuestionType = (typeof LEARNING_QUESTION_TYPES)[number];

/**
 * Spaced repetition intervals in days after each completion (stage 1 -> 3d, stage 2 -> 7d, stage 3 -> 21d).
 */
export const SPACED_REPETITION_INTERVAL_DAYS = [3, 7, 21] as const;

export const DEFAULT_DAILY_TOPIC_MIX = {
  currentStack: 2,
  systemDesign: 1,
  emergingTech: 1,
  targetCompany: 1,
} as const;

export const SYSTEM_DESIGN_STEPS = [
  {
    key: 'requirements',
    label: '1. Requirements & Scope',
    placeholder:
      'Functional requirements (core user flows), non-functional requirements (latency SLO, availability, consistency vs AP, scale targets)...',
  },
  {
    key: 'estimates',
    label: '2. Back-of-the-Envelope Estimates',
    placeholder:
      'DAU/MAU, read/write QPS (avg & peak), storage per day/5-year, bandwidth, cache memory footprint...',
  },
  {
    key: 'api',
    label: '3. API & Contract Design',
    placeholder:
      'REST/gRPC/WebSocket endpoints, payloads, idempotency keys, pagination, rate limits, auth headers...',
  },
  {
    key: 'dataModel',
    label: '4. Data Model & Storage',
    placeholder:
      'SQL vs NoSQL choice, tables/collections, primary/shard keys, indexes, TTLs, partitioning strategy...',
  },
  {
    key: 'architecture',
    label: '5. High-Level Architecture',
    placeholder:
      'Services, load balancers, caches, queues, workers, CDN, read/write path flow, Mermaid or component breakdown...',
  },
  {
    key: 'tradeoffs',
    label: '6. Bottlenecks, Failures & Trade-offs',
    placeholder:
      'Hot partitions, thundering herd, backpressure, circuit breakers, multi-region failover, CAP trade-offs, observability...',
  },
] as const;

export type SystemDesignStepKey = (typeof SYSTEM_DESIGN_STEPS)[number]['key'];

export interface SystemDesignProblemSpec {
  slug: string;
  title: string;
  category: string;
  difficulty: LearningDifficulty;
  estimatedMinutes: number;
  summary: string;
  focusAreas: string[];
}

export const SYSTEM_DESIGN_TRACK: SystemDesignProblemSpec[] = [
  {
    slug: 'url-shortener',
    title: 'URL Shortener',
    category: 'Core Web Scale',
    difficulty: 'intermediate',
    estimatedMinutes: 35,
    summary:
      'Design a globally distributed URL shortener handling 100M+ daily redirects with sub-20ms p99 latency and analytics.',
    focusAreas: ['Base62 / Snowflake IDs', 'Read-heavy Redis caching', '301 vs 302', 'Click analytics pipeline'],
  },
  {
    slug: 'rate-limiter',
    title: 'Distributed Rate Limiter',
    category: 'API Infrastructure',
    difficulty: 'intermediate',
    estimatedMinutes: 40,
    summary:
      'Design a low-latency distributed API rate limiter supporting token bucket & sliding window across multi-region gateways.',
    focusAreas: ['Redis Lua atomicity', 'Sliding window log/counter', 'Race conditions', 'Fail-open vs fail-closed'],
  },
  {
    slug: 'chat-system',
    title: 'Real-Time Chat System',
    category: 'Real-Time & Messaging',
    difficulty: 'advanced',
    estimatedMinutes: 45,
    summary:
      'Design a 1:1 and group messaging platform with presence, delivery receipts, offline sync, and message ordering.',
    focusAreas: ['WebSocket gateways', 'Message sequencing', 'Fan-out & media storage', 'Presence heartbeats'],
  },
  {
    slug: 'notification-service',
    title: 'Multi-Channel Notification Service',
    category: 'Event-Driven Systems',
    difficulty: 'intermediate',
    estimatedMinutes: 40,
    summary:
      'Design a reliable push/email/SMS notification platform with user preferences, deduplication, retries, and priority queues.',
    focusAreas: ['Priority queues & DLQ', 'Idempotency & rate control', 'Provider failover', 'Template rendering'],
  },
  {
    slug: 'payment-system',
    title: 'Payment Processing & Ledger',
    category: 'FinTech & Consistency',
    difficulty: 'staff',
    estimatedMinutes: 50,
    summary:
      'Design an exactly-once payment checkout and double-entry ledger system with reconciliation and PSP webhooks.',
    focusAreas: ['Idempotency keys', 'Double-entry ledger', 'Saga / Outbox pattern', 'Reconciliation & audit'],
  },
  {
    slug: 'news-feed',
    title: 'Social News Feed',
    category: 'Feeds & Ranking',
    difficulty: 'advanced',
    estimatedMinutes: 45,
    summary:
      'Design a personalized social feed supporting millions of users, celebrity accounts, and ML/LLM ranking signals.',
    focusAreas: ['Fan-out on write vs read', 'Hybrid celebrity handling', 'Cursor pagination', 'Feed cache invalidation'],
  },
  {
    slug: 'search-engine',
    title: 'Distributed Search & Typeahead',
    category: 'Search & Retrieval',
    difficulty: 'advanced',
    estimatedMinutes: 45,
    summary:
      'Design a full-text + semantic vector search system with real-time indexing, typo tolerance, and sub-50ms autocomplete.',
    focusAreas: ['Inverted index + HNSW hybrid', 'Trie / prefix caching', 'Sharding & ranking', 'Freshness pipelines'],
  },
  {
    slug: 'distributed-cache',
    title: 'Distributed Cache',
    category: 'Storage & Caching',
    difficulty: 'advanced',
    estimatedMinutes: 45,
    summary:
      'Design a horizontally scalable in-memory cache cluster with consistent hashing, eviction, and hot-key protection.',
    focusAreas: ['Consistent hashing & vnodes', 'LRU/LFU eviction', 'Cache stampede mitigation', 'Replication & gossip'],
  },
  {
    slug: 'distributed-queue',
    title: 'Distributed Message Queue',
    category: 'Streaming & Queues',
    difficulty: 'staff',
    estimatedMinutes: 50,
    summary:
      'Design a high-throughput partitioned log/queue (Kafka/SQS style) with consumer groups, ordering, and replay.',
    focusAreas: ['Append-only segmented log', 'Partition leadership & ISR', 'At-least-once vs exactly-once', 'Backpressure'],
  },
  {
    slug: 'observability-platform',
    title: 'Observability Platform (Metrics, Logs, Traces)',
    category: 'Reliability & Telemetry',
    difficulty: 'staff',
    estimatedMinutes: 50,
    summary:
      'Design a high-ingestion telemetry platform handling metrics, structured logs, distributed traces, and alerting.',
    focusAreas: ['Time-series & columnar storage', 'Tail-based trace sampling', 'High-cardinality indexing', 'Alerting engine'],
  },
];
