'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Select,
  Switch,
} from '@/components/ui';
import {
  DEFAULT_NAVIGATION_CONFIG,
  MAX_DOCK_ITEMS,
  NAV_GROUP_META,
  NAV_GROUPS,
  NAV_ICON_KEYS,
  type NavGroup,
  type NavIconKey,
  type NavStyle,
} from '@/constants/navigation';
import { resolveNavIcon } from '@/components/public/nav/nav-icons';
import { normalizeNavigationConfig } from '@/lib/navigation/filter';
import type { NavigationConfig, NavItemConfig } from '@/types/navigation';
import { SettingsNavigationPreview } from './settings-navigation-preview';

interface SettingsNavigationPanelProps {
  siteName: string;
  initialConfig: NavigationConfig;
  saving: boolean;
  onSave: (config: NavigationConfig) => Promise<void>;
}

const GROUP_OPTIONS = NAV_GROUPS.map((group) => ({
  value: group,
  label: NAV_GROUP_META[group].label,
}));

const ICON_OPTIONS = NAV_ICON_KEYS.map((key) => ({
  value: key,
  label: key,
}));

function reindexPriorities(items: NavItemConfig[]): NavItemConfig[] {
  return items.map((item, idx) => ({ ...item, priority: idx + 1 }));
}

/**
 * Admin Settings Navigation tab:
 * Configure Smart Island vs Classic fallback, drag-and-drop item priority ordering,
 * grouping, icon selection, visibility & mobile dock pinning, live preview, and reset to defaults.
 */
export function SettingsNavigationPanel({
  siteName,
  initialConfig,
  saving,
  onSave,
}: SettingsNavigationPanelProps) {
  const [config, setConfig] = useState<NavigationConfig>(() =>
    normalizeNavigationConfig(initialConfig),
  );
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const dockCount = config.navItems.filter((item) => item.visible && item.showInDock).length;

  const updateField = <K extends keyof NavigationConfig>(key: K, value: NavigationConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateItem = <K extends keyof NavItemConfig>(
    index: number,
    field: K,
    value: NavItemConfig[K],
  ) => {
    setConfig((prev) => ({
      ...prev,
      navItems: prev.navItems.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item,
      ),
    }));
  };

  const reorderItems = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= config.navItems.length) return;
    setConfig((prev) => {
      const next = [...prev.navItems];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...prev, navItems: reindexPriorities(next) };
    });
  };

  const handleResetDefaults = () => {
    setConfig(normalizeNavigationConfig(DEFAULT_NAVIGATION_CONFIG));
    setResetOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Live Preview */}
      <SettingsNavigationPreview siteName={siteName} config={config} />

      {/* Global Navigation Controls */}
      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Smart Island &amp; Layout Preferences
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Switch between floating Smart Island and Classic sticky bar, tune Priority+ link count, and toggle navigation helpers.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setResetOpen(true)}
              disabled={saving}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
            </Button>
            <Button
              size="sm"
              isLoading={saving}
              onClick={() => void onSave(config)}
            >
              <Save className="h-3.5 w-3.5" /> Save Navigation
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Navigation Style
            </label>
            <Select
              value={config.navStyle}
              onChange={(e) => updateField('navStyle', e.target.value as NavStyle)}
              options={[
                { value: 'island', label: 'Smart Floating Island' },
                { value: 'classic', label: 'Classic Sticky Navbar' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Max Primary Inline Links (2–8)
            </label>
            <Input
              type="number"
              min={2}
              max={8}
              value={config.maxPrimaryItems}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (!Number.isNaN(parsed)) {
                  updateField('maxPrimaryItems', Math.min(8, Math.max(2, parsed)));
                }
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">CTA Label</label>
            <Input
              value={config.ctaLabel}
              onChange={(e) => updateField('ctaLabel', e.target.value)}
              placeholder="Contact"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">CTA Target</label>
            <Input
              value={config.ctaTarget}
              onChange={(e) => updateField('ctaTarget', e.target.value)}
              placeholder="#contact"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 md:grid-cols-3">
          <Switch
            checked={config.showDotRail}
            onChange={(checked) => updateField('showDotRail', checked)}
            label="Right-edge Dot Rail"
            description="Shown on wide screens (>= 1280px) when MegaMenu is closed."
          />
          <Switch
            checked={config.showCommandPalette}
            onChange={(checked) => updateField('showCommandPalette', checked)}
            label="Command Palette (Ctrl+K)"
            description="Enable instant fuzzy search across sections, projects, and articles."
          />
          <Switch
            checked={config.showProgressRing}
            onChange={(checked) => updateField('showProgressRing', checked)}
            label="Scroll Progress Ring"
            description="Show circular document progress ring next to current section."
          />
        </div>
      </Card>

      {/* Drag-and-Drop Navigation Items Editor */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Navigation Items &amp; Priority Order
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Drag rows or use arrows to set Priority+ order (1 = highest). Pin up to {MAX_DOCK_ITEMS} items to the mobile bottom dock.
            </p>
          </div>
          <Badge variant={dockCount > MAX_DOCK_ITEMS ? 'warning' : 'success'}>
            Mobile Dock Pinned: {dockCount}/{MAX_DOCK_ITEMS}
          </Badge>
        </div>

        <div className="space-y-2.5">
          {config.navItems.map((item, idx) => {
            const Icon = resolveNavIcon(item.icon);
            return (
              <div
                key={item.key}
                draggable
                onDragStart={() => setDraggedIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedIndex !== null) {
                    reorderItems(draggedIndex, idx);
                    setDraggedIndex(null);
                  }
                }}
                onDragEnd={() => setDraggedIndex(null)}
                className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3 transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
                  {/* Drag Handle + Priority + Icon + Label */}
                  <div className="flex items-center gap-2 lg:col-span-3">
                    <span
                      className="cursor-grab text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="Drag to reorder priority"
                    >
                      <GripVertical className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="w-6 font-mono text-xs text-[var(--text-muted)]">
                      #{idx + 1}
                    </span>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent-teal)]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <Input
                      aria-label={`Label for ${item.key}`}
                      value={item.label}
                      onChange={(e) => updateItem(idx, 'label', e.target.value)}
                      className="min-h-9 text-xs"
                    />
                  </div>

                  {/* Group + Icon Picker */}
                  <div className="grid grid-cols-2 gap-2 lg:col-span-3">
                    <Select
                      aria-label={`Group for ${item.label}`}
                      value={item.group}
                      onChange={(e) => updateItem(idx, 'group', e.target.value as NavGroup)}
                      options={GROUP_OPTIONS}
                      className="min-h-9 text-xs"
                    />
                    <Select
                      aria-label={`Icon for ${item.label}`}
                      value={item.icon}
                      onChange={(e) => updateItem(idx, 'icon', e.target.value as NavIconKey)}
                      options={ICON_OPTIONS}
                      className="min-h-9 text-xs"
                    />
                  </div>

                  {/* Description */}
                  <div className="lg:col-span-3">
                    <Input
                      aria-label={`Description for ${item.label}`}
                      value={item.description}
                      onChange={(e) => updateItem(idx, 'description', e.target.value)}
                      placeholder="Short MegaMenu description"
                      className="min-h-9 text-xs"
                    />
                  </div>

                  {/* Visible / Dock / Move Controls */}
                  <div className="flex flex-wrap items-center justify-end gap-2.5 lg:col-span-3">
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span>Visible</span>
                      <Switch
                        checked={item.visible}
                        onChange={(checked) => updateItem(idx, 'visible', checked)}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span>Dock</span>
                      <Switch
                        checked={item.showInDock}
                        onChange={(checked) => updateItem(idx, 'showInDock', checked)}
                      />
                    </div>
                    <div className="flex items-center gap-0.5">
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={idx === 0}
                        onClick={() => reorderItems(idx, idx - 1)}
                        aria-label={`Move ${item.label} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={idx === config.navItems.length - 1}
                        onClick={() => reorderItems(idx, idx + 1)}
                        aria-label={`Move ${item.label} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetDefaults}
        title="Reset navigation to default?"
        description="This restores the default Smart Island layout, 5 groups, priority order, and 4 mobile dock pins. Click Save Navigation afterward to publish."
        confirmLabel="Reset Layout"
        variant="primary"
      />
    </div>
  );
}
