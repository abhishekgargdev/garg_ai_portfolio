import {
  Atom,
  Bot,
  Box,
  Cloud,
  Code2,
  Cpu,
  Database,
  Flame,
  GitBranch,
  Globe,
  Layers,
  Server,
  Sparkles,
  Terminal,
  Wind,
} from 'lucide-react';

const ICON_MAP: Record<string, typeof Code2> = {
  react: Atom,
  nextjs: Globe,
  nodejs: Server,
  typescript: Code2,
  mongodb: Database,
  postgresql: Database,
  docker: Box,
  aws: Cloud,
  cloud: Cloud,
  tailwind: Wind,
  ai: Bot,
  sparkles: Sparkles,
  redis: Flame,
  git: GitBranch,
  terminal: Terminal,
  server: Server,
  cpu: Cpu,
  layers: Layers,
};

interface TechIconProps {
  iconKey: string;
  className?: string;
}

/**
 * Resolves a technology `iconKey` to a crisp `lucide-react` icon with a safe fallback.
 */
export function TechIcon({ iconKey, className = 'h-3.5 w-3.5' }: TechIconProps) {
  const Icon = ICON_MAP[iconKey.toLowerCase()] ?? Code2;
  return <Icon className={className} aria-hidden="true" />;
}
