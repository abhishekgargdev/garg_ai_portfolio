# LinkedIn Post Image Support

## Overview
Adds end-to-end visual prompt generation, secure image ingestion, Cloudinary storage, LinkedIn Images API publishing, and missing-image safeguards across LinkedIn Studio, Review Queue, Activity Calendar, and the daily cron report.

## Architecture
- **Models**:
  - `LinkedinPost.image` subdocument (`required`, `status`, `prompts[]`, `selectedPromptIndex`, `asset`, `altText`, `linkedinImageUrn`, `uploadError`).
  - `ImageStyleProfile` singleton (`brandDescription`, `defaultAspectRatio`, `preferredStyles`, `forbiddenElements`, `colorPalette`).
  - `CelebrationDay.imageHints` (`visualMotifs`, `palette`, `avoid`, `preferredAspect`).
- **AI Prompt Generation (`image-prompt` task)**:
  - Generates 3 distinct concepts (`abstract-minimal`, `illustrative-scene`, `data-diagram`) tailored with tool variants (`general`, `gemini`, `midjourney`, `dalle-style`), aspect ratios (`1.91:1`, `1:1`, `4:5`), `overlayText` (clamped to `<= 6` words), and `altText` (`<= 125` chars).
- **Secure Upload Pipeline (`src/services/linkedinImages.service.ts`)**:
  - Inspects binary **magic bytes** (JPEG/PNG/WebP only — never trusts client MIME headers).
  - Enforces strict `<= 5MB` upload limit.
  - Strips EXIF / GPS / camera metadata and normalizes orientation via `sharp`.
  - Uploads to Cloudinary under `linkedin/posts/{year}/{month}` and creates a `MediaAsset` entry tagged `post:{postId}`.
- **LinkedIn Images API (`src/lib/linkedin/api.ts`)**:
  - Calls `initializeUpload`, streams the binary to LinkedIn's upload URL, polls asset status until `AVAILABLE`, persists `linkedinImageUrn`, and attaches it to the UGC/Posts publish payload.
- **Missing-Image Policy & Autopilot Guard**:
  - Configurable in Scheduler Settings (`block-and-alert`, `wait-up-to-N-days`, `post-text-only`).
  - Autopilot refuses to auto-publish a post marked `image.required = true` when no image is attached.
  - Daily housekeeping emits alerts at 3 days and 1 day before scheduled publish for posts missing required visuals.

## Admin UI & API
- **Post Editor Tab**: `Image` tab inside LinkedIn Studio (`PostImageTab`) for generating/copying prompts, dragging & dropping images, picking from Media Library, and editing alt text.
- **Dedicated Worklist**: `/admin/linkedin/images` showing upcoming posts needing images, ready visuals, and Brand Image Style Profile configuration.
- **APIs**:
  - `POST /api/admin/linkedin/posts/[id]/image-prompts`
  - `POST / PATCH / DELETE /api/admin/linkedin/posts/[id]/image`
  - `GET /api/admin/linkedin/images`
  - `GET / PUT /api/admin/linkedin/image-style`
