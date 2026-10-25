'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Link2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  SectionHeader,
  Select,
} from '@/components/ui';
import { useToast } from '@/components/ui/toast';
import { API_ROUTES } from '@/constants/routes';
import { MEDIA_FOLDERS } from '@/constants/system';
import { useApi } from '@/hooks/use-api';
import { http } from '@/lib/http';
import { buildOptimizedCloudinaryUrl } from '@/lib/system/helpers';
import type { MediaAssetDto } from '@/types/system';
import { MediaLibrarySkeleton } from './system-skeletons';

interface MediaListResponse {
  assets: MediaAssetDto[];
  folders: string[];
  tags: string[];
  cloudinaryConfigured: boolean;
}

interface UploadProgressItem {
  id: string;
  name: string;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaLibraryWorkspace() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [folderFilter, setFolderFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [uploadFolder, setUploadFolder] = useState<string>('general');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadAlt, setUploadAlt] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadProgressItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingAsset, setEditingAsset] = useState<MediaAssetDto | null>(null);
  const [editName, setEditName] = useState('');
  const [editFolder, setEditFolder] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editAlt, setEditAlt] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [previewAsset, setPreviewAsset] = useState<MediaAssetDto | null>(null);
  const [optWidth, setOptWidth] = useState(800);
  const [optQuality, setOptQuality] = useState('auto');
  const [optFormat, setOptFormat] = useState('auto');

  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const params = new URLSearchParams();
  if (folderFilter) params.set('folder', folderFilter);
  if (tagFilter) params.set('tag', tagFilter);
  if (typeFilter) params.set('resourceType', typeFilter);
  if (search.trim()) params.set('q', search.trim());
  const url = `${API_ROUTES.ADMIN_MEDIA}${params.toString() ? `?${params.toString()}` : ''}`;

  const { data, error, isLoading, mutate } = useApi<MediaListResponse>(url);

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;

    const batch: UploadProgressItem[] = list.map((f, idx) => ({
      id: `${Date.now()}-${idx}-${f.name}`,
      name: f.name,
      progress: 15,
      status: 'uploading',
    }));
    setUploads((prev) => [...batch, ...prev].slice(0, 8));

    for (let i = 0; i < list.length; i += 1) {
      const file = list[i];
      const itemId = batch[i].id;
      const derivedAlt =
        uploadAlt.trim() ||
        file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .trim();
      if (file.type.startsWith('image/') && derivedAlt.length < 2) {
        setUploads((prev) =>
          prev.map((u) =>
            u.id === itemId
              ? { ...u, progress: 100, status: 'error', error: 'Alt text is required for images' }
              : u,
          ),
        );
        continue;
      }

      const form = new FormData();
      form.append('file', file);
      form.append('folder', uploadFolder);
      if (uploadTags.trim()) form.append('tags', uploadTags.trim());
      if (derivedAlt) form.append('alt', derivedAlt);

      try {
        setUploads((prev) =>
          prev.map((u) => (u.id === itemId ? { ...u, progress: 55 } : u)),
        );
        await http.post<MediaAssetDto>(API_ROUTES.ADMIN_MEDIA, form);
        setUploads((prev) =>
          prev.map((u) => (u.id === itemId ? { ...u, progress: 100, status: 'done' } : u)),
        );
      } catch (err) {
        setUploads((prev) =>
          prev.map((u) =>
            u.id === itemId
              ? {
                  ...u,
                  progress: 100,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Upload failed',
                }
              : u,
          ),
        );
      }
    }

    toast({
      variant: 'success',
      title: `Processed ${list.length} upload(s)`,
      description: `Uploaded to folder "${uploadFolder}".`,
    });
    await mutate();
  }

  function openEditModal(asset: MediaAssetDto) {
    setEditingAsset(asset);
    setEditName(asset.displayName);
    setEditFolder(asset.folder);
    setEditTags(asset.tags.join(', '));
    setEditAlt(asset.alt);
  }

  async function handleSaveEdit() {
    if (!editingAsset) return;
    setSavingEdit(true);
    try {
      await http.patch(API_ROUTES.ADMIN_MEDIA_ITEM(editingAsset.id), {
        displayName: editName.trim(),
        folder: editFolder.trim() || 'general',
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        alt: editAlt.trim(),
      });
      toast({ variant: 'success', title: 'Asset updated', description: `Saved "${editName}".` });
      setEditingAsset(null);
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Could not update asset.',
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleReplaceFile(file: File | undefined) {
    if (!file || !replacingId) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await http.post(API_ROUTES.ADMIN_MEDIA_REPLACE(replacingId), form);
      toast({ variant: 'success', title: 'Asset file replaced', description: 'URL references preserved.' });
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Replace failed',
        description: err instanceof Error ? err.message : 'Could not replace asset file.',
      });
    } finally {
      setReplacingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await http.delete(API_ROUTES.ADMIN_MEDIA_ITEM(deleteTarget.id));
      toast({
        variant: 'success',
        title: 'Asset deleted',
        description: `Removed "${deleteTarget.displayName}".`,
      });
      setDeleteTarget(null);
      await mutate();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Deletion blocked',
        description: err instanceof Error ? err.message : 'Asset is still referenced.',
      });
    } finally {
      setDeleting(false);
    }
  }

  async function copyUrl(asset: MediaAssetDto, customUrl?: string) {
    try {
      await navigator.clipboard.writeText(customUrl ?? asset.url);
      setCopiedId(asset.id);
      toast({ variant: 'success', title: 'URL copied to clipboard' });
      window.setTimeout(() => setCopiedId((curr) => (curr === asset.id ? null : curr)), 1800);
    } catch {
      toast({ variant: 'error', title: 'Clipboard unavailable' });
    }
  }

  if (isLoading && !data) return <MediaLibrarySkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to load Media Library"
        description={error?.message ?? 'Check connection and retry.'}
        onRetry={() => void mutate()}
      />
    );
  }

  const allFolders = Array.from(new Set([...MEDIA_FOLDERS, ...data.folders])).sort();
  const optimizedPreviewUrl = previewAsset
    ? buildOptimizedCloudinaryUrl(previewAsset.url, {
        width: optWidth,
        quality: optQuality,
        format: optFormat,
      })
    : '';

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Asset Storage"
        title="Media Library"
        subtitle="Manage Cloudinary images and videos with drag-and-drop multi-upload, in-place replacement, optimizer previews, and reference-checked safe deletion."
      />

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void uploadFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          void handleReplaceFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <Card
        className={`border-dashed transition-colors ${
          dragging ? 'border-[var(--accent-solid)] bg-[var(--accent-soft)]/30' : ''
        }`}
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length > 0) {
              void uploadFiles(e.dataTransfer.files);
            }
          }}
          className="flex flex-col items-center justify-between gap-4 sm:flex-row"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-soft)] text-[var(--accent-solid)]">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Drag &amp; drop images or videos to upload
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Supports multi-file upload (PNG, JPG, WebP, AVIF, MP4, WebM).{' '}
                {data.cloudinaryConfigured
                  ? 'Cloudinary live storage connected.'
                  : 'Preview mode active (configure CLOUDINARY_* env vars for live CDN).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="w-36">
              <Select
                aria-label="Target upload folder"
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                options={allFolders.map((f) => ({ label: f, value: f }))}
              />
            </div>
            <Input
              aria-label="Image alt text (required for images)"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="Alt text (required for images)"
              className="w-52"
            />
            <Input
              aria-label="Upload tags"
              value={uploadTags}
              onChange={(e) => setUploadTags(e.target.value)}
              placeholder="Tags (comma-separated)"
              className="w-40"
            />
            <Button onClick={() => fileInputRef.current?.click()}>
              <UploadCloud className="h-4 w-4" /> Choose Files
            </Button>
          </div>
        </div>

        {uploads.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
            {uploads.map((u) => (
              <div key={u.id} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[var(--text-primary)]">{u.name}</span>
                  <span
                    className={
                      u.status === 'error'
                        ? 'text-[var(--status-danger)]'
                        : u.status === 'done'
                          ? 'text-[var(--status-success)]'
                          : 'text-[var(--accent-solid)]'
                    }
                  >
                    {u.status === 'error' ? u.error : u.status === 'done' ? 'Uploaded' : `${u.progress}%`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className={`h-full transition-all duration-300 ${
                      u.status === 'error' ? 'bg-[var(--status-danger)]' : 'bg-accent-gradient'
                    }`}
                    style={{ width: `${u.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, alt, tag..."
              className="pl-9"
            />
          </div>
          <div className="w-36">
            <Select
              aria-label="Filter by folder"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              options={[
                { label: 'All folders', value: '' },
                ...allFolders.map((f) => ({ label: f, value: f })),
              ]}
            />
          </div>
          <div className="w-36">
            <Select
              aria-label="Filter by tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              options={[
                { label: 'All tags', value: '' },
                ...data.tags.map((t) => ({ label: `#${t}`, value: t })),
              ]}
            />
          </div>
          <div className="w-36">
            <Select
              aria-label="Filter by media type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              options={[
                { label: 'All media', value: '' },
                { label: 'Images', value: 'image' },
                { label: 'Videos', value: 'video' },
              ]}
            />
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
          <Button
            size="xs"
            variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="xs"
            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
            onClick={() => setViewMode('list')}
            aria-label="List view"
          >
            <List className="h-3.5 w-3.5" />
          </Button>
        </div>
      </Card>

      {data.assets.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="h-5 w-5" />}
          title="No media assets found"
          description="Upload images or videos above, or clear active folder/tag filters."
          action={
            <Button onClick={() => fileInputRef.current?.click()}>
              <UploadCloud className="h-4 w-4" /> Upload First Asset
            </Button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.assets.map((asset) => (
            <Card key={asset.id} padding="none" className="overflow-hidden flex flex-col justify-between">
              <div>
                <div className="relative h-44 w-full bg-[var(--bg-elevated)] flex items-center justify-center overflow-hidden">
                  {asset.resourceType === 'video' ? (
                    <video
                      src={asset.url}
                      controls
                      preload="metadata"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Image
                      src={asset.url}
                      alt={asset.alt || asset.displayName}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      referrerPolicy="no-referrer"
                      className="object-cover"
                    />
                  )}
                  <div className="absolute left-2 top-2 flex gap-1.5">
                    <Badge variant="neutral">{asset.folder}</Badge>
                    {asset.resourceType === 'video' && (
                      <Badge variant="accent">
                        <Film className="h-3 w-3" /> Video
                      </Badge>
                    )}
                  </div>
                  {asset.inUseCount > 0 && (
                    <div className="absolute right-2 top-2">
                      <Badge variant="warning">
                        <Link2 className="h-3 w-3" /> In use ({asset.inUseCount})
                      </Badge>
                    </div>
                  )}
                </div>

                <div className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {asset.displayName}
                    </p>
                    <span className="shrink-0 font-mono text-[11px] uppercase text-[var(--text-muted)]">
                      {asset.format}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] tabular-numerals">
                    {formatBytes(asset.bytes)}
                    {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ''}
                  </p>
                  {asset.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {asset.tags.slice(0, 4).map((t) => (
                        <Badge key={t} variant="neutral">
                          #{t}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[var(--border-subtle)] px-3 py-2">
                <div className="flex items-center gap-1">
                  <Button size="xs" variant="ghost" onClick={() => void copyUrl(asset)} aria-label="Copy URL">
                    {copiedId === asset.id ? <Check className="h-3.5 w-3.5 text-[var(--status-success)]" /> : <Copy className="h-3.5 w-3.5" />}
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => openEditModal(asset)} aria-label="Edit metadata">
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => {
                      setReplacingId(asset.id);
                      replaceInputRef.current?.click();
                    }}
                    aria-label="Replace asset file"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setPreviewAsset(asset)} aria-label="Optimizer preview">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setDeleteTarget(asset)}
                  aria-label="Delete asset"
                  className="text-[var(--status-danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card padding="none" className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="px-4 py-3 font-medium">Asset</th>
                <th className="px-3 py-3 font-medium">Folder</th>
                <th className="px-3 py-3 font-medium">Dimensions / Size</th>
                <th className="px-3 py-3 font-medium">References</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.assets.map((asset) => (
                <tr key={asset.id}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {asset.resourceType === 'video' ? (
                        <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded bg-[var(--bg-elevated)] text-[var(--accent-solid)]">
                          <Film className="h-5 w-5" />
                        </div>
                      ) : (
                        <div className="relative h-10 w-14 shrink-0 overflow-hidden rounded bg-[var(--bg-elevated)]">
                          <Image
                            src={asset.url}
                            alt={asset.alt || asset.displayName}
                            fill
                            sizes="56px"
                            referrerPolicy="no-referrer"
                            className="object-cover"
                          />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">{asset.displayName}</p>
                        <p className="font-mono text-[11px] text-[var(--text-muted)] truncate">{asset.publicId}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge variant="neutral">
                      <FolderOpen className="h-3 w-3" /> {asset.folder}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 tabular-numerals text-[var(--text-secondary)]">
                    {formatBytes(asset.bytes)} · {asset.format.toUpperCase()}
                    {asset.width && asset.height ? ` (${asset.width}×${asset.height})` : ''}
                  </td>
                  <td className="px-3 py-3">
                    {asset.inUseCount > 0 ? (
                      <Badge variant="warning">In use ({asset.inUseCount})</Badge>
                    ) : (
                      <Badge variant="success">Unused</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button size="xs" variant="ghost" onClick={() => void copyUrl(asset)}>
                        Copy URL
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => openEditModal(asset)}>
                        Edit
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setPreviewAsset(asset)}>
                        Optimize
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        className="text-[var(--status-danger)]"
                        onClick={() => setDeleteTarget(asset)}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={Boolean(editingAsset)}
        onClose={() => setEditingAsset(null)}
        title="Rename &amp; Edit Media Metadata"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setEditingAsset(null)}>
              Cancel
            </Button>
            <Button size="sm" isLoading={savingEdit} onClick={handleSaveEdit}>
              Save Changes
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Display Name</label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Folder</label>
            <Select
              value={editFolder}
              onChange={(e) => setEditFolder(e.target.value)}
              options={allFolders.map((f) => ({ label: f, value: f }))}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Tags (comma-separated)</label>
            <Input value={editTags} onChange={(e) => setEditTags(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Alt Text</label>
            <Input value={editAlt} onChange={(e) => setEditAlt(e.target.value)} />
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(previewAsset)}
        onClose={() => setPreviewAsset(null)}
        size="lg"
        title="Media Preview &amp; Cloudinary Optimizer"
        description={previewAsset?.publicId}
      >
        {previewAsset && (
          <div className="space-y-4">
            {previewAsset.resourceType === 'video' ? (
              <video
                src={previewAsset.url}
                controls
                className="max-h-80 w-full rounded-[var(--radius-md)] bg-black"
              />
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">Max Width (px)</label>
                    <Input
                      type="number"
                      min={160}
                      max={2400}
                      step={80}
                      value={optWidth}
                      onChange={(e) => setOptWidth(Number(e.target.value) || 800)}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">Quality</label>
                    <Select
                      value={optQuality}
                      onChange={(e) => setOptQuality(e.target.value)}
                      options={[
                        { label: 'Auto (Recommended)', value: 'auto' },
                        { label: 'Auto Eco', value: 'auto:eco' },
                        { label: 'Auto Best', value: 'auto:best' },
                        { label: 'Original', value: 'original' },
                      ]}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">Format</label>
                    <Select
                      value={optFormat}
                      onChange={(e) => setOptFormat(e.target.value)}
                      options={[
                        { label: 'Auto (AVIF/WebP)', value: 'auto' },
                        { label: 'WebP', value: 'webp' },
                        { label: 'AVIF', value: 'avif' },
                        { label: 'Original', value: 'original' },
                      ]}
                    />
                  </div>
                </div>
                <div className="relative h-72 w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2">
                  <Image
                    src={optimizedPreviewUrl}
                    alt={previewAsset.alt || previewAsset.displayName}
                    fill
                    sizes="(max-width: 768px) 100vw, 640px"
                    referrerPolicy="no-referrer"
                    className="object-contain p-2"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Input readOnly value={optimizedPreviewUrl} className="font-mono text-xs" />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void copyUrl(previewAsset, optimizedPreviewUrl)}
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Optimized
                  </Button>
                </div>
              </>
            )}

            {previewAsset.references.length > 0 && (
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Active References ({previewAsset.references.length})
                </p>
                {previewAsset.references.map((ref, idx) => (
                  <p key={`${ref.collection}-${ref.recordId}-${idx}`} className="text-xs text-[var(--text-secondary)]">
                    • <span className="font-medium capitalize">{ref.collection}</span> — {ref.label} ({ref.field})
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget && deleteTarget.inUseCount > 0)}
        onClose={() => setDeleteTarget(null)}
        title="Safe Delete Blocked — Asset In Use"
        footer={
          <Button size="sm" onClick={() => setDeleteTarget(null)}>
            Understood
          </Button>
        }
      >
        {deleteTarget && (
          <div className="space-y-3 text-sm text-[var(--text-secondary)]">
            <p>
              <strong className="text-[var(--text-primary)]">{deleteTarget.displayName}</strong> cannot be deleted because it is currently referenced in {deleteTarget.inUseCount} place(s):
            </p>
            <ul className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
              {deleteTarget.references.map((ref, idx) => (
                <li key={`${ref.collection}-${ref.recordId}-${idx}`}>
                  <span className="font-semibold capitalize text-[var(--text-primary)]">{ref.collection}</span>: {ref.label} <span className="text-[var(--text-muted)]">({ref.field})</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-[var(--text-muted)]">
              Use &ldquo;Replace file&rdquo; to swap the image safely without breaking links, or remove the references first.
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget && deleteTarget.inUseCount === 0)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete unused media asset?"
        description={`This permanently removes "${deleteTarget?.displayName ?? ''}" from the library and Cloudinary storage.`}
        confirmLabel="Delete Asset"
        isDanger
        isLoading={deleting}
      />
    </div>
  );
}
