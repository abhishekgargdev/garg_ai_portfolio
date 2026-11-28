import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sampleProfileRaw from '@/data/samples/profile-workspace.sample.json';
import {
  mapWorkspaceToPublicModels,
  profileWorkspaceSchema,
} from '@/lib/validators/profile-workspace';
import { signPreviewToken, verifyPreviewToken } from '@/lib/preview-token';
import { profileSectionConfig } from '@/sections/configs/profile.section';

describe('Profile Admin Section & Signed Preview Tokens', () => {
  it('validates the downloadable sample JSON against profileWorkspaceSchema', () => {
    assert.equal(Array.isArray(sampleProfileRaw), true);
    assert.ok(sampleProfileRaw.length > 0);

    const parsed = profileWorkspaceSchema.safeParse(sampleProfileRaw[0]);
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.fullName, 'Abhishek Garg');
      assert.ok(parsed.data.careerPeriods.length >= 1);
    }
  });

  it('maps ProfileWorkspace into real public Profile, About, CareerClock, and Settings models', () => {
    const parsed = profileWorkspaceSchema.parse(sampleProfileRaw[0]);
    const mapped = mapWorkspaceToPublicModels(parsed);

    assert.equal(mapped.profile.fullName, parsed.fullName);
    assert.equal(mapped.profile.orbitTech.length, parsed.orbitTech.length);
    assert.equal(mapped.about.strengths.length, parsed.aboutStrengths.length);
    assert.equal(mapped.careerClock.periods.length, parsed.careerPeriods.length);
    assert.ok(mapped.sectionOrder.includes('about'));
    assert.ok(mapped.sectionOrder.includes('projects'));
    assert.equal(mapped.sectionVisibility.contact, true);
  });

  it('evaluates conditional visibility rules on profile section fields', () => {
    const resumeField = profileSectionConfig.fields.find((f) => f.name === 'resumeUrl');
    assert.ok(resumeField?.visibleWhen);
    assert.equal(resumeField?.visibleWhen?.({ resumeEnabled: true }), true);
    assert.equal(resumeField?.visibleWhen?.({ resumeEnabled: false }), false);
  });

  it('signs and verifies section-bound preview tokens and rejects wrong sections', async () => {
    const token = await signPreviewToken({
      section: 'profile',
      draftId: 'draft-123',
      adminEmail: 'abhishekgarg959@gmail.com',
    });

    const okPayload = await verifyPreviewToken(token, 'profile');
    assert.notEqual(okPayload, null);
    assert.equal(okPayload?.draftId, 'draft-123');
    assert.equal(okPayload?.section, 'profile');

    const wrongSection = await verifyPreviewToken(token, 'projects');
    assert.equal(wrongSection, null);
  });
});
