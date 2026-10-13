import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_VISIBILITY,
  PORTFOLIO_SECTION_KEYS,
  type PortfolioSectionKey,
} from '@/constants/sections';
import { VERSION_HISTORY_LIMIT } from '@/constants/routes';
import { connectDB, isDatabaseConfigured } from '@/lib/db';
import { AppError } from '@/lib/errors';
import {
  DEFAULT_ABOUT_DATA,
  DEFAULT_CAREER_CLOCK_DATA,
  DEFAULT_PROFILE_DATA,
  SectionItemModel,
  type SectionItemDocument,
} from '@/models';
import { aboutRepository } from '@/repositories/about.repository';
import { auditLogRepository } from '@/repositories/audit-log.repository';
import { profileRepository } from '@/repositories/profile.repository';
import { settingsRepository } from '@/repositories/settings.repository';
import {
  mapWorkspaceToPublicModels,
  profileWorkspaceSchema,
  type ProfileWorkspaceInput,
} from '@/lib/validators/profile-workspace';
import { invalidateSectionPublicCaches } from '@/services/section.service';
import type { VersionSnapshot } from '@/types/section';

export interface ProfileWorkspaceSnapshot {
  workspace: ProfileWorkspaceInput;
  version: number;
  versions: VersionSnapshot[];
  updatedAt: string;
  source: 'database' | 'sample';
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.length >= 10 ? iso.slice(0, 10) : iso;
}

function buildWorkspaceFromParts(input: {
  profile: typeof DEFAULT_PROFILE_DATA;
  about: typeof DEFAULT_ABOUT_DATA;
  careerClock: typeof DEFAULT_CAREER_CLOCK_DATA;
  sectionOrder: PortfolioSectionKey[];
  sectionVisibility: Record<PortfolioSectionKey, boolean>;
}): ProfileWorkspaceInput {
  return {
    fullName: input.profile.fullName,
    headline: input.profile.headline,
    roles: [...input.profile.roles],
    typewriterLines: [...input.profile.typewriterLines],
    profileImageUrl: input.profile.profileImage.url,
    profileImageAlt: input.profile.profileImage.alt,
    availabilityStatus: input.profile.availability.status,
    availabilityLabel: input.profile.availability.label,
    ctaPrimaryLabel: input.profile.ctaPrimary.label,
    ctaPrimaryHref: input.profile.ctaPrimary.href,
    ctaSecondaryLabel: input.profile.ctaSecondary.label,
    ctaSecondaryHref: input.profile.ctaSecondary.href,
    resumeEnabled: input.profile.resume.enabled,
    resumeUrl: input.profile.resume.url,
    socials: input.profile.socials.map((s) => ({ ...s })),
    orbitTech: input.profile.orbitTech.map((o) => ({ ...o })),
    aboutSummary: input.about.summary,
    aboutLocation: input.about.location,
    aboutLanguages: [...input.about.languages],
    aboutCurrentFocus: [...input.about.currentFocus],
    aboutFunFacts: [...input.about.funFacts],
    aboutImageUrl: input.about.image?.url ?? '',
    aboutImageAlt: input.about.image?.alt ?? '',
    aboutHighlights: input.about.highlights.map((h) => ({ ...h })),
    aboutStrengths: input.about.strengths.map((s) => ({ ...s })),
    careerStartDate: toDateInputValue(input.careerClock.careerStartDate),
    careerPeriods: input.careerClock.periods.map((p) => ({
      company: p.company,
      role: p.role,
      start: toDateInputValue(p.start),
      end: p.end ? toDateInputValue(p.end) : null,
      relevant: p.relevant,
    })),
    careerSectionTitle: input.careerClock.customLabels.sectionTitle,
    careerSectionSubtitle: input.careerClock.customLabels.sectionSubtitle,
    careerTotalTitle: input.careerClock.customLabels.totalTitle,
    careerRelevantTitle: input.careerClock.customLabels.relevantTitle,
    sectionOrder: Array.from(
      new Set<PortfolioSectionKey>([...input.sectionOrder, ...DEFAULT_SECTION_ORDER]),
    ),
    sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY, ...input.sectionVisibility },
  };
}

// Ephemeral in-memory fallback used only when MONGODB_URI is unset in preview
const globalMemory = globalThis as unknown as {
  __agProfileWorkspace?: ProfileWorkspaceSnapshot;
};

function getMemoryWorkspace(): ProfileWorkspaceSnapshot {
  if (!globalMemory.__agProfileWorkspace) {
    globalMemory.__agProfileWorkspace = {
      workspace: buildWorkspaceFromParts({
        profile: DEFAULT_PROFILE_DATA,
        about: DEFAULT_ABOUT_DATA,
        careerClock: DEFAULT_CAREER_CLOCK_DATA,
        sectionOrder: [...DEFAULT_SECTION_ORDER],
        sectionVisibility: { ...DEFAULT_SECTION_VISIBILITY },
      }),
      version: 1,
      versions: [],
      updatedAt: new Date().toISOString(),
      source: 'sample',
    };
  }
  return globalMemory.__agProfileWorkspace;
}

export const adminProfileService = {
  /**
   * Loads unified Profile + About + Career Clock + Home Section Order/Visibility
   * along with stored version history snapshots.
   */
  async getWorkspace(): Promise<ProfileWorkspaceSnapshot> {
    if (!isDatabaseConfigured()) {
      return getMemoryWorkspace();
    }

    await connectDB();
    const [profileDoc, aboutDoc, careerDoc, settingsDoc, historyDoc] = await Promise.all([
      profileRepository.getOrCreate(),
      aboutRepository.getOrCreateAbout(),
      aboutRepository.getOrCreateCareerClock(),
      settingsRepository.getOrCreate(),
      SectionItemModel.findOne({ sectionKey: 'profile' }).lean<SectionItemDocument | null>(),
    ]);

    const sectionOrder = (
      settingsDoc.sectionOrder?.length ? settingsDoc.sectionOrder : DEFAULT_SECTION_ORDER
    ) as PortfolioSectionKey[];
    const sectionVisibility = {
      ...DEFAULT_SECTION_VISIBILITY,
      ...(settingsDoc.sectionVisibility ?? {}),
    } as Record<PortfolioSectionKey, boolean>;

    const workspace = buildWorkspaceFromParts({
      profile: {
        fullName: profileDoc.fullName,
        headline: profileDoc.headline,
        roles: profileDoc.roles,
        typewriterLines: profileDoc.typewriterLines,
        profileImage: profileDoc.profileImage,
        resume: profileDoc.resume,
        socials: profileDoc.socials,
        orbitTech: profileDoc.orbitTech,
        availability: profileDoc.availability,
        ctaPrimary: profileDoc.ctaPrimary,
        ctaSecondary: profileDoc.ctaSecondary,
      },
      about: {
        summary: aboutDoc.summary,
        highlights: aboutDoc.highlights,
        strengths: aboutDoc.strengths,
        currentFocus: aboutDoc.currentFocus,
        location: aboutDoc.location,
        languages: aboutDoc.languages,
        image: aboutDoc.image,
        funFacts: aboutDoc.funFacts,
      },
      careerClock: {
        careerStartDate: careerDoc.careerStartDate,
        periods: careerDoc.periods,
        customLabels: careerDoc.customLabels,
      },
      sectionOrder,
      sectionVisibility,
    });

    return {
      workspace,
      version: historyDoc?.version ?? 1,
      versions: (historyDoc?.versions ?? []) as VersionSnapshot[],
      updatedAt:
        profileDoc.updatedAt instanceof Date
          ? profileDoc.updatedAt.toISOString()
          : new Date().toISOString(),
      source: 'database',
    };
  },

  /**
   * Validates and persists Profile, About, Career Clock, and Settings section order/visibility,
   * records a version snapshot, invalidates public Redis caches, and logs an AuditLog entry.
   */
  async saveWorkspace(
    rawInput: unknown,
    actorEmail: string,
  ): Promise<ProfileWorkspaceSnapshot> {
    const parsed = profileWorkspaceSchema.parse(rawInput);

    if (!isDatabaseConfigured()) {
      const current = getMemoryWorkspace();
      const nextVersions: VersionSnapshot[] = [
        ...current.versions,
        {
          version: current.version,
          savedAt: current.updatedAt,
          data: current.workspace as unknown as Record<string, unknown>,
        },
      ].slice(-VERSION_HISTORY_LIMIT);

      const updated: ProfileWorkspaceSnapshot = {
        workspace: parsed,
        version: current.version + 1,
        versions: nextVersions,
        updatedAt: new Date().toISOString(),
        source: 'sample',
      };
      globalMemory.__agProfileWorkspace = updated;

      await invalidateSectionPublicCaches('profile');
      await auditLogRepository.record({
        action: 'profile.update',
        outcome: 'success',
        actorEmail,
        ipHash: 'admin-session',
        userAgent: 'profile-workspace',
        reason: `Updated profile workspace to v${updated.version} (preview mode)`,
      });

      return updated;
    }

    const previous = await this.getWorkspace();
    const mapped = mapWorkspaceToPublicModels(parsed);

    const normalizedVisibility = {} as Record<PortfolioSectionKey, boolean>;
    for (const key of PORTFOLIO_SECTION_KEYS) {
      normalizedVisibility[key] = mapped.sectionVisibility[key] !== false;
    }

    await Promise.all([
      profileRepository.update(mapped.profile),
      aboutRepository.updateAbout(mapped.about),
      aboutRepository.updateCareerClock(mapped.careerClock),
      settingsRepository.update({
        siteName: mapped.profile.fullName,
        tagline: mapped.profile.headline,
        sectionOrder: mapped.sectionOrder,
        sectionVisibility: normalizedVisibility,
      }),
    ]);

    // Persist version snapshot inside SectionItemModel (sectionKey: 'profile')
    await connectDB();
    const nextVersions: VersionSnapshot[] = [
      ...previous.versions,
      {
        version: previous.version,
        savedAt: previous.updatedAt,
        data: previous.workspace as unknown as Record<string, unknown>,
      },
    ].slice(-VERSION_HISTORY_LIMIT);

    const nextVersion = previous.version + 1;
    await SectionItemModel.findOneAndUpdate(
      { sectionKey: 'profile' },
      {
        $set: {
          sectionKey: 'profile',
          status: 'published',
          visible: true,
          order: 0,
          payload: parsed as unknown as Record<string, unknown>,
          version: nextVersion,
          versions: nextVersions,
        },
      },
      { upsert: true, new: true },
    );

    await invalidateSectionPublicCaches('profile');
    await auditLogRepository.record({
      action: 'profile.update',
      outcome: 'success',
      actorEmail,
      ipHash: 'admin-session',
      userAgent: 'profile-workspace',
      reason: `Published profile, about, career clock & layout v${nextVersion}`,
    });

    return {
      workspace: parsed,
      version: nextVersion,
      versions: nextVersions,
      updatedAt: new Date().toISOString(),
      source: 'database',
    };
  },

  /**
   * Restores a previous ProfileWorkspace version snapshot and invalidates all public caches.
   */
  async revertToVersion(
    targetVersion: number,
    actorEmail: string,
  ): Promise<ProfileWorkspaceSnapshot> {
    const current = await this.getWorkspace();
    const snapshot = current.versions.find((v) => v.version === targetVersion);
    if (!snapshot) {
      throw AppError.notFound(`Version v${targetVersion} not found in profile history`);
    }
    return this.saveWorkspace(snapshot.data, actorEmail);
  },
};
