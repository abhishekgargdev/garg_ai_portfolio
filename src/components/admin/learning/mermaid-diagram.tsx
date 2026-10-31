'use client';

import { useMemo, useState } from 'react';
import { Code2, Eye, GitBranch } from 'lucide-react';
import { Button } from '@/components/ui';

export interface MermaidDiagramProps {
  chart: string;
}

interface FlowNode {
  id: string;
  label: string;
  shape: 'rect' | 'round' | 'diamond';
}

interface FlowEdge {
  from: string;
  to: string;
  label?: string;
}

interface ParsedFlowchart {
  kind: 'flowchart';
  direction: 'LR' | 'TD';
  nodes: FlowNode[];
  edges: FlowEdge[];
}

interface SequenceMessage {
  from: string;
  to: string;
  label: string;
  dashed: boolean;
}

interface ParsedSequence {
  kind: 'sequence';
  participants: string[];
  messages: SequenceMessage[];
}

type ParsedDiagram = ParsedFlowchart | ParsedSequence | null;

function parseNodeToken(raw: string): FlowNode {
  const trimmed = raw.trim();
  const diamondMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s*\{(.+)\}$/);
  if (diamondMatch) {
    return {
      id: diamondMatch[1],
      label: diamondMatch[2].replace(/^["']|["']$/g, '').trim(),
      shape: 'diamond',
    };
  }
  const roundMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s*\(\[?(.+?)\]?\)$/);
  if (roundMatch) {
    return {
      id: roundMatch[1],
      label: roundMatch[2].replace(/^["']|["']$/g, '').trim(),
      shape: 'round',
    };
  }
  const rectMatch = trimmed.match(/^([A-Za-z0-9_-]+)\s*\[(.+)\]$/);
  if (rectMatch) {
    return {
      id: rectMatch[1],
      label: rectMatch[2].replace(/^["']|["']$/g, '').trim(),
      shape: 'rect',
    };
  }
  const idOnly = trimmed.replace(/[^A-Za-z0-9_-]/g, '') || trimmed;
  return { id: idOnly, label: trimmed, shape: 'rect' };
}

function parseMermaidChart(chart: string): ParsedDiagram {
  const lines = chart
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('%%'));

  if (lines.length === 0) return null;

  const header = lines[0];

  if (/^sequenceDiagram\b/i.test(header)) {
    const participants: string[] = [];
    const ensureParticipant = (name: string) => {
      const clean = name.trim();
      if (clean && !participants.includes(clean)) {
        participants.push(clean);
      }
    };
    const messages: SequenceMessage[] = [];

    for (const line of lines.slice(1)) {
      const participantMatch = line.match(/^(?:participant|actor)\s+([A-Za-z0-9_-]+)(?:\s+as\s+(.+))?$/i);
      if (participantMatch) {
        ensureParticipant(participantMatch[2] || participantMatch[1]);
        continue;
      }
      const msgMatch = line.match(/^([^-:]+?)\s*(--?>>?|--?>)\s*([^:]+?)\s*:\s*(.+)$/);
      if (msgMatch) {
        const from = msgMatch[1].trim();
        const arrow = msgMatch[2];
        const to = msgMatch[3].trim();
        const label = msgMatch[4].trim();
        ensureParticipant(from);
        ensureParticipant(to);
        messages.push({ from, to, label, dashed: arrow.startsWith('--') });
      }
    }

    if (participants.length === 0 || messages.length === 0) return null;
    return { kind: 'sequence', participants, messages };
  }

  const flowHeader = header.match(/^(?:flowchart|graph)\s+(LR|RL|TD|TB)\b/i);
  const direction: 'LR' | 'TD' =
    flowHeader && flowHeader[1].toUpperCase() === 'LR' ? 'LR' : 'TD';
  const bodyLines = flowHeader ? lines.slice(1) : lines;

  const nodeMap = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];

  const upsertNode = (token: string): FlowNode => {
    const parsed = parseNodeToken(token);
    const existing = nodeMap.get(parsed.id);
    if (!existing || (existing.label === existing.id && parsed.label !== parsed.id)) {
      nodeMap.set(parsed.id, parsed);
    }
    return nodeMap.get(parsed.id) ?? parsed;
  };

  for (const rawLine of bodyLines) {
    if (/^(?:subgraph|end|style|classDef|class|linkStyle)\b/i.test(rawLine)) continue;
    const cleanLine = rawLine.replace(/;$/, '').trim();
    const edgeMatch = cleanLine.match(
      /^(.+?)\s*(?:-->|==>|-.->|---)\s*(?:\|([^|]+)\|\s*)?(.+)$/,
    );
    if (edgeMatch) {
      const left = upsertNode(edgeMatch[1]);
      const right = upsertNode(edgeMatch[3]);
      edges.push({
        from: left.id,
        to: right.id,
        label: edgeMatch[2]?.trim(),
      });
    }
  }

  const nodes = Array.from(nodeMap.values());
  if (nodes.length === 0) return null;
  return { kind: 'flowchart', direction, nodes, edges };
}

function FlowchartSvg({ diagram }: { diagram: ParsedFlowchart }) {
  const isHorizontal = diagram.direction === 'LR';
  const nodeW = 168;
  const nodeH = 48;
  const gapX = 64;
  const gapY = 44;
  const pad = 28;

  const positions = new Map<string, { x: number; y: number }>();
  const cols = isHorizontal ? Math.min(diagram.nodes.length, 4) : 1;

  diagram.nodes.forEach((node, idx) => {
    if (isHorizontal) {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      positions.set(node.id, {
        x: pad + col * (nodeW + gapX),
        y: pad + row * (nodeH + gapY + 24),
      });
    } else {
      positions.set(node.id, {
        x: pad + 110,
        y: pad + idx * (nodeH + gapY),
      });
    }
  });

  const rows = isHorizontal ? Math.ceil(diagram.nodes.length / cols) : diagram.nodes.length;
  const width = isHorizontal
    ? pad * 2 + cols * nodeW + Math.max(0, cols - 1) * gapX
    : pad * 2 + nodeW + 220;
  const height = isHorizontal
    ? pad * 2 + rows * nodeH + Math.max(0, rows - 1) * (gapY + 24)
    : pad * 2 + rows * nodeH + Math.max(0, rows - 1) * gapY;

  return (
    <svg
      role="img"
      aria-label="Architecture flowchart diagram"
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto max-w-full"
      style={{ minWidth: Math.min(width, 320) }}
    >
      <defs>
        <marker
          id="mmd-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-solid, #14B8A6)" />
        </marker>
      </defs>

      {diagram.edges.map((edge, idx) => {
        const fromPos = positions.get(edge.from);
        const toPos = positions.get(edge.to);
        if (!fromPos || !toPos) return null;

        const sameRow = Math.abs(fromPos.y - toPos.y) < 4;
        const x1 = isHorizontal && sameRow ? fromPos.x + nodeW : fromPos.x + nodeW / 2;
        const y1 = isHorizontal && sameRow ? fromPos.y + nodeH / 2 : fromPos.y + nodeH;
        const x2 = isHorizontal && sameRow ? toPos.x : toPos.x + nodeW / 2;
        const y2 = isHorizontal && sameRow ? toPos.y + nodeH / 2 : toPos.y;
        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;

        return (
          <g key={`${edge.from}-${edge.to}-${idx}`}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="var(--accent-solid, #14B8A6)"
              strokeWidth="1.75"
              strokeOpacity="0.85"
              markerEnd="url(#mmd-arrow)"
            />
            {edge.label && (
              <text
                x={midX}
                y={midY - 6}
                textAnchor="middle"
                fontSize="11"
                fill="var(--text-muted, #94A3B8)"
                fontFamily="Rubik, sans-serif"
              >
                {edge.label.slice(0, 26)}
              </text>
            )}
          </g>
        );
      })}

      {diagram.nodes.map((node) => {
        const pos = positions.get(node.id);
        if (!pos) return null;
        const rx = node.shape === 'round' ? 22 : node.shape === 'diamond' ? 4 : 10;
        const label = node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label;

        return (
          <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`}>
            <rect
              width={nodeW}
              height={nodeH}
              rx={rx}
              fill="var(--bg-elevated, #0F172A)"
              stroke="var(--border-strong, #334155)"
              strokeWidth="1.5"
            />
            <text
              x={nodeW / 2}
              y={nodeH / 2 + 4}
              textAnchor="middle"
              fontSize="12"
              fontWeight="500"
              fill="var(--text-primary, #F8FAFC)"
              fontFamily="Rubik, sans-serif"
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SequenceSvg({ diagram }: { diagram: ParsedSequence }) {
  const colW = 156;
  const pad = 28;
  const headerH = 38;
  const rowH = 44;
  const width = pad * 2 + diagram.participants.length * colW;
  const height = pad * 2 + headerH + diagram.messages.length * rowH + 24;

  const xFor = (name: string) => {
    const idx = Math.max(0, diagram.participants.indexOf(name));
    return pad + idx * colW + colW / 2;
  };

  return (
    <svg
      role="img"
      aria-label="Architecture sequence diagram"
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto max-w-full"
      style={{ minWidth: Math.min(width, 320) }}
    >
      <defs>
        <marker
          id="mmd-seq-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-solid, #14B8A6)" />
        </marker>
      </defs>

      {diagram.participants.map((name) => {
        const cx = xFor(name);
        return (
          <g key={name}>
            <line
              x1={cx}
              y1={pad + headerH}
              x2={cx}
              y2={height - pad}
              stroke="var(--border-subtle, #334155)"
              strokeDasharray="4 4"
              strokeWidth="1.25"
            />
            <rect
              x={cx - 64}
              y={pad}
              width={128}
              height={headerH}
              rx={8}
              fill="var(--bg-elevated, #0F172A)"
              stroke="var(--border-strong, #334155)"
              strokeWidth="1.5"
            />
            <text
              x={cx}
              y={pad + headerH / 2 + 4}
              textAnchor="middle"
              fontSize="12"
              fontWeight="600"
              fill="var(--text-primary, #F8FAFC)"
              fontFamily="Rubik, sans-serif"
            >
              {name.length > 16 ? `${name.slice(0, 15)}…` : name}
            </text>
          </g>
        );
      })}

      {diagram.messages.map((msg, idx) => {
        const x1 = xFor(msg.from);
        const x2 = xFor(msg.to);
        const y = pad + headerH + 28 + idx * rowH;
        const midX = (x1 + x2) / 2;
        return (
          <g key={`${msg.from}-${msg.to}-${idx}`}>
            <line
              x1={x1}
              y1={y}
              x2={x2}
              y2={y}
              stroke="var(--accent-solid, #14B8A6)"
              strokeWidth="1.75"
              strokeDasharray={msg.dashed ? '5 4' : undefined}
              markerEnd="url(#mmd-seq-arrow)"
            />
            <text
              x={midX}
              y={y - 7}
              textAnchor="middle"
              fontSize="11"
              fill="var(--text-secondary, #CBD5E1)"
              fontFamily="Rubik, sans-serif"
            >
              {msg.label.length > 32 ? `${msg.label.slice(0, 31)}…` : msg.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Lightweight, zero-dependency Mermaid architecture diagram renderer supporting flowcharts
 * and sequence diagrams with a syntax toggle fallback.
 */
export function MermaidDiagram({ chart }: MermaidDiagramProps) {
  const [showSource, setShowSource] = useState(false);
  const parsed = useMemo(() => parseMermaidChart(chart), [chart]);

  if (!chart.trim()) return null;

  return (
    <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <GitBranch className="h-3.5 w-3.5 text-[var(--accent-solid)]" />
          <span>Architecture Diagram (Mermaid)</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          leftIcon={showSource ? <Eye className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
          onClick={() => setShowSource((v) => !v)}
        >
          {showSource ? 'View Diagram' : 'View Syntax'}
        </Button>
      </div>

      {showSource || !parsed ? (
        <pre className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <code>{chart}</code>
        </pre>
      ) : (
        <div
          aria-label="Mermaid architecture diagram"
          className="flex min-h-36 w-full items-center justify-center overflow-x-auto rounded-[var(--radius-sm)] bg-[var(--bg-surface)] p-4"
        >
          {parsed.kind === 'flowchart' ? (
            <FlowchartSvg diagram={parsed} />
          ) : (
            <SequenceSvg diagram={parsed} />
          )}
        </div>
      )}
    </div>
  );
}
