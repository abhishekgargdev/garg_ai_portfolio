import crypto from 'node:crypto';
import { ERROR_CODES } from '@/constants/errors';
import {
  deleteAsset,
  isCloudinaryConfigured,
  replaceAsset,
  updateCloudinaryTags,
  uploadAsset,
} from '@/lib/cloudinary';
import { AppError } from '@/lib/errors';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { systemRepository } from '@/repositories/system.repository';
import type { MediaAssetDto, MediaUpdateInput } from '@/types/system';

interface AuditActor {
  email: string;
  ipHash: string;
  userAgent: string;
}

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

/**
 * Enforces strict MIME allowlist and file size caps before buffering or uploading media.
 */
export function validateUploadedMediaFile(file: File): { resourceType: 'image' | 'video' } {
  const mime = (file.type || '').toLowerCase();
  const isImage = ALLOWED_IMAGE_MIMES.has(mime);
  const isVideo = ALLOWED_VIDEO_MIMES.has(mime);

  if (!isImage && !isVideo) {
    throw AppError.validation(
      `Unsupported file type "${file.type || 'unknown'}". Allowed formats: JPG, PNG, WebP, AVIF, GIF, MP4, WebM.`,
    );
  }

  if (file.size <= 0) {
    throw AppError.validation('Uploaded file is empty.');
  }

  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw AppError.validation(
      `File "${file.name}" exceeds the ${maxMb} MB maximum allowed size for ${isVideo ? 'videos' : 'images'}.`,
    );
  }

  return { resourceType: isVideo ? 'video' : 'image' };
}

export const mediaService = {
  async listAssets(filters: {
    folder?: string;
    tag?: string;
    resourceType?: string;
    q?: string;
  }): Promise<{
    assets: MediaAssetDto[];
    folders: string[];
    tags: string[];
    cloudinaryConfigured: boolean;
  }> {
    const rawAssets = await systemRepository.listMediaAssets(filters);
    const enriched: MediaAssetDto[] = await Promise.all(
      rawAssets.map(async (item) => {
        const references = await systemRepository.findMediaReferences(item.url, item.publicId);
        return {
          id: item.id,
          publicId: item.publicId,
          url: item.url,
          displayName: item.displayName,
          folder: item.folder,
          resourceType: item.resourceType,
          format: item.format,
          bytes: item.bytes,
          width: item.width ?? null,
          height: item.height ?? null,
          tags: item.tags,
          alt: item.alt,
          inUseCount: references.length,
          references,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        };
      }),
    );

    const allAssets =
      filters.folder || filters.tag || filters.resourceType || filters.q
        ? await systemRepository.listMediaAssets({})
        : rawAssets;

    const folders = Array.from(new Set(allAssets.map((a) => a.folder).filter(Boolean))).sort();
    const tags = Array.from(new Set(allAssets.flatMap((a) => a.tags).filter(Boolean))).sort();

    return {
      assets: enriched,
      folders,
      tags,
      cloudinaryConfigured: isCloudinaryConfigured(),
    };
  },

  async uploadFile(
    file: File,
    options: { folder?: string; tags?: string[]; alt?: string },
    actor: AuditActor,
  ): Promise<MediaAssetDto> {
    const { resourceType: validatedType } = validateUploadedMediaFile(file);
    const trimmedAlt = (options.alt ?? '').trim();
    if (validatedType === 'image' && trimmedAlt.length < 2) {
      throw AppError.validation(
        'Descriptive alt text (at least 2 characters) is required for uploaded images to meet accessibility standards.',
      );
    }

    const folder = (options.folder || 'general')
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '') || 'general';
    const tags = (options.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
    const buffer = Buffer.from(await file.arrayBuffer());

    let uploaded: {
      url: string;
      publicId: string;
      width?: number;
      height?: number;
      format: string;
      bytes: number;
      resourceType: 'image' | 'video' | 'raw';
    };

    if (isCloudinaryConfigured()) {
      uploaded = await uploadAsset(buffer, file.type, folder);
      if (tags.length > 0) {
        await updateCloudinaryTags(uploaded.publicId, tags, uploaded.resourceType).catch(() => {});
      }
    } else {
      const slug = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-z0-9-_]/gi, '-').toLowerCase();
      const seed = crypto.randomBytes(4).toString('hex');
      uploaded = {
        url:
          validatedType === 'image'
            ? `https://picsum.photos/seed/${seed}/1200/800`
            : `https://res.cloudinary.com/demo/video/upload/elephants.mp4`,
        publicId: `portfolio/${folder}/${slug || 'asset'}-${seed}`,
        width: validatedType === 'image' ? 1200 : undefined,
        height: validatedType === 'image' ? 800 : undefined,
        format: file.name.split('.').pop()?.toLowerCase() || 'webp',
        bytes: buffer.byteLength,
        resourceType: validatedType,
      };
    }

    const displayName = file.name.replace(/\.[^/.]+$/, '').slice(0, 140) || 'Untitled asset';
    const created = await systemRepository.createMediaAsset({
      publicId: uploaded.publicId,
      url: uploaded.url,
      displayName,
      folder,
      resourceType: uploaded.resourceType,
      format: uploaded.format,
      bytes: uploaded.bytes,
      width: uploaded.width,
      height: uploaded.height,
      tags,
      alt: trimmedAlt || displayName,
    });

    await auditLogRepository.record({
      action: 'media.upload',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'media_asset',
      entityId: created.id,
      after: { displayName: created.displayName, folder: created.folder, publicId: created.publicId },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Uploaded ${created.displayName} to ${created.folder}`,
    });

    return {
      ...created,
      width: created.width ?? null,
      height: created.height ?? null,
      inUseCount: 0,
      references: [],
    };
  },

  async updateAsset(id: string, input: MediaUpdateInput, actor: AuditActor): Promise<MediaAssetDto> {
    const existing = await systemRepository.findMediaAssetById(id);
    if (!existing) {
      throw AppError.notFound('Media asset not found.');
    }

    if (input.tags && isCloudinaryConfigured()) {
      await updateCloudinaryTags(existing.publicId, input.tags, existing.resourceType).catch(
        () => {},
      );
    }

    if (existing.resourceType === 'image' && typeof input.alt === 'string' && input.alt.trim().length < 2) {
      throw AppError.validation('Image alt text cannot be empty (minimum 2 characters).');
    }

    const updated = await systemRepository.updateMediaAsset(id, {
      ...(input.displayName ? { displayName: input.displayName } : {}),
      ...(input.folder ? { folder: input.folder } : {}),
      ...(input.tags ? { tags: input.tags } : {}),
      ...(typeof input.alt === 'string' ? { alt: input.alt.trim() } : {}),
    });

    if (!updated) {
      throw AppError.notFound('Media asset not found.');
    }

    await auditLogRepository.record({
      action: 'media.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'media_asset',
      entityId: id,
      before: {
        displayName: existing.displayName,
        folder: existing.folder,
        tags: existing.tags,
        alt: existing.alt,
      },
      after: {
        displayName: updated.displayName,
        folder: updated.folder,
        tags: updated.tags,
        alt: updated.alt,
      },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Updated media asset ${updated.displayName}`,
    });

    const references = await systemRepository.findMediaReferences(updated.url, updated.publicId);
    return {
      ...updated,
      width: updated.width ?? null,
      height: updated.height ?? null,
      inUseCount: references.length,
      references,
    };
  },

  async replaceAssetFile(id: string, file: File, actor: AuditActor): Promise<MediaAssetDto> {
    validateUploadedMediaFile(file);
    const existing = await systemRepository.findMediaAssetById(id);
    if (!existing) {
      throw AppError.notFound('Media asset not found.');
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let nextUrl = existing.url;
    let nextFormat = existing.format;
    let nextBytes = buffer.byteLength;
    let nextWidth = existing.width;
    let nextHeight = existing.height;

    if (isCloudinaryConfigured()) {
      const replaced = await replaceAsset(existing.publicId, buffer, file.type);
      nextUrl = replaced.url;
      nextFormat = replaced.format;
      nextBytes = replaced.bytes;
      nextWidth = replaced.width;
      nextHeight = replaced.height;
    } else {
      nextFormat = file.name.split('.').pop()?.toLowerCase() || existing.format;
    }

    const updated = await systemRepository.updateMediaAsset(id, {
      url: nextUrl,
      format: nextFormat,
      bytes: nextBytes,
      width: nextWidth,
      height: nextHeight,
    });
    if (!updated) throw AppError.notFound('Media asset not found.');

    await auditLogRepository.record({
      action: 'media.update',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'media_asset',
      entityId: id,
      before: { bytes: existing.bytes, format: existing.format },
      after: { bytes: updated.bytes, format: updated.format },
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Replaced file for ${updated.displayName}`,
    });

    const references = await systemRepository.findMediaReferences(updated.url, updated.publicId);
    return {
      ...updated,
      width: updated.width ?? null,
      height: updated.height ?? null,
      inUseCount: references.length,
      references,
    };
  },

  async deleteAssetSafe(id: string, actor: AuditActor): Promise<{ deleted: true; id: string }> {
    const existing = await systemRepository.findMediaAssetById(id);
    if (!existing) {
      throw AppError.notFound('Media asset not found.');
    }

    const references = await systemRepository.findMediaReferences(existing.url, existing.publicId);
    if (references.length > 0) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        `Cannot delete "${existing.displayName}" because it is referenced in ${references.length} place(s). Remove those references first.`,
        409,
        { references },
      );
    }

    if (isCloudinaryConfigured()) {
      await deleteAsset(existing.publicId, existing.resourceType);
    }

    await systemRepository.deleteMediaAsset(id);

    await auditLogRepository.record({
      action: 'media.delete',
      outcome: 'success',
      actorEmail: actor.email,
      entity: 'media_asset',
      entityId: id,
      before: { displayName: existing.displayName, publicId: existing.publicId, url: existing.url },
      after: null,
      ipHash: actor.ipHash,
      userAgent: actor.userAgent,
      reason: `Deleted unused media asset ${existing.displayName}`,
    });

    return { deleted: true, id };
  },
};
