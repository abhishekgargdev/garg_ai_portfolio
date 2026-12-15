import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_DIRECT_ATTACHMENT_BYTES } from '@/constants/contact';
import {
  extractTemplateVariables,
  interpolateReplyVariables,
  renderEmailBundle,
} from '@/lib/emails/render';
import { resetEnvCache } from '@/config/env';
import { emailTemplateCreateSchema } from '@/lib/validators/emails';
import { queryReplySchema, replyTemplateInputSchema } from '@/lib/validators/queries';
import { emailTemplateService } from '@/services/email-template.service';
import {
  buildQueriesCsv,
  detectReplyCommitmentFlags,
  escapeCsvCell,
  queryService,
} from '@/services/query.service';
import type { QueryRecord } from '@/types/queries';

describe('EJS email templates & variable interpolation', () => {
  it('renders contact-ack, new-query-notification, and reply templates with HTML escaping', () => {
    const ack = renderEmailBundle('contact-ack', {
      name: 'Priya <script>alert(1)</script>',
      subject: 'Job Opportunity',
      receivedAt: '2026-11-24T09:15:00.000Z',
      referenceId: 'qry-101',
      messagePreview: 'Hello Abhishek',
    });
    assert.ok(ack.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!ack.html.includes('<script>alert(1)</script>'));
    assert.ok(ack.text.includes('Priya'));

    const notify = renderEmailBundle('new-query-notification', {
      name: 'Daniel',
      email: 'daniel@example.com',
      subject: 'Freelance',
      message: 'Need RAG architecture review.',
      receivedAt: '2026-11-24T09:15:00.000Z',
      adminQueryUrl: 'http://localhost:3000/admin/queries/qry-102',
    });
    assert.ok(notify.html.includes('Open Query in Admin Console'));
    assert.ok(notify.text.includes('daniel@example.com'));

    const reply = renderEmailBundle('reply', {
      subject: 'Re: Freelance',
      replyBody: 'Thanks for reaching out, Daniel.',
      senderName: 'Daniel',
      originalMessage: 'Original question here.',
      originalReceivedAt: 'Tue, 24 Nov 2026 09:15:00 GMT',
      signatureName: 'Abhishek Garg',
      signatureTitle: 'Senior AI & Full Stack Engineer',
      linkedAttachments: [{ filename: 'architecture.pdf', url: 'https://res.cloudinary.com/demo/arch.pdf' }],
    });
    assert.ok(reply.html.includes('Thanks for reaching out, Daniel.'));
    assert.ok(reply.html.includes('Original question here.'));
    assert.ok(reply.html.includes('Abhishek Garg'));
    assert.ok(reply.html.includes('architecture.pdf'));
  });

  it('interpolates {{name}}, {{subject}}, and {{email}} safely without code execution', () => {
    const output = interpolateReplyVariables(
      'Hi {{name}}, regarding {{subject}} ({{email}}).',
      { name: 'Priya', subject: 'Job Opportunity', email: 'priya@example.com' },
    );
    assert.equal(output, 'Hi Priya, regarding Job Opportunity (priya@example.com).');
    assert.deepEqual(
      extractTemplateVariables('Re: {{subject}}', 'Hi {{name}}, confirming {{subject}}'),
      ['{{subject}}', '{{name}}'],
    );
  });
});

describe('Query CSV export & formula injection protection', () => {
  it('prefixes formula-triggering cells with an apostrophe', () => {
    assert.equal(escapeCsvCell('=HYPERLINK("http://evil")'), `"'=HYPERLINK(""http://evil"")"`);
    assert.equal(escapeCsvCell('+SUM(A1:A2)'), `"'+SUM(A1:A2)"`);
    assert.equal(escapeCsvCell('-cmd'), `"'-cmd"`);
    assert.equal(escapeCsvCell('@evil'), `"'@evil"`);
    assert.equal(escapeCsvCell('Normal text'), '"Normal text"');
  });

  it('builds a valid CSV header and row', () => {
    const sample: QueryRecord = {
      id: 'qry-1',
      name: '=Test',
      email: 'test@example.com',
      phone: '',
      subject: 'Feedback',
      message: 'Great portfolio!',
      status: 'open',
      starred: true,
      tags: ['vip'],
      notes: 'Note',
      replies: [],
      blocked: false,
      readAt: null,
      source: 'home',
      spamScore: 0,
      createdAt: '2026-11-24T09:15:00.000Z',
      updatedAt: '2026-11-24T09:15:00.000Z',
    };
    const csv = buildQueriesCsv([sample]);
    const lines = csv.split('\r\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[0].includes('"ID"'));
    assert.ok(lines[1].includes(`"'=Test"`));
  });
});

describe('AI Draft commitment guardrails & reply validators', () => {
  it('flags date/schedule and rate/pricing questions for admin review', () => {
    const flags = detectReplyCommitmentFlags(
      'Can you start by December 5 and share your hourly rate?',
      'Thanks for writing in, I will review the scope and follow up.',
    );
    assert.equal(flags.length, 2);
    assert.ok(flags.some((f) => f.toLowerCase().includes('rates')));
    assert.ok(flags.some((f) => f.toLowerCase().includes('dates')));
  });

  it('enforces 5 MB direct attachment cap and email validation in queryReplySchema', () => {
    const tooLarge = queryReplySchema.safeParse({
      subject: 'Re: Scope',
      body: 'Attached file',
      attachments: [
        {
          filename: 'huge.pdf',
          mimeType: 'application/pdf',
          sizeBytes: MAX_DIRECT_ATTACHMENT_BYTES + 1,
          mode: 'direct',
          contentBase64: 'AAAA',
        },
      ],
    });
    assert.equal(tooLarge.success, false);

    const invalidCc = queryReplySchema.safeParse({
      subject: 'Re: Scope',
      body: 'Hello',
      cc: ['not-an-email'],
    });
    assert.equal(invalidCc.success, false);

    const validTemplate = replyTemplateInputSchema.safeParse({
      name: 'Discovery',
      category: 'General',
      subject: 'Re: {{subject}}',
      body: 'Hi {{name}}, thanks for writing in!',
    });
    assert.equal(validTemplate.success, true);
  });
});

describe('Email Template Studio service & schema', () => {
  it('validates custom email template creation payloads', () => {
    const valid = emailTemplateCreateSchema.safeParse({
      key: 'interview-invite',
      label: 'Interview Invite',
      category: 'custom',
      subjectTemplate: 'Interview with <%= company %>',
      htmlTemplate: '<p>Hello <%= candidate %>, let us meet.</p>',
      textTemplate: 'Hello <%= candidate %>',
      sampleDataJson: '{"company":"Bajaj Finserv","candidate":"Aarav"}',
    });
    assert.equal(valid.success, true);

    const badKey = emailTemplateCreateSchema.safeParse({
      key: 'Invalid Key!',
      label: 'Bad',
      category: 'custom',
      subjectTemplate: 'Hi',
      htmlTemplate: '<p>Hello world</p>',
    });
    assert.equal(badKey.success, false);
  });

  it('lists 14 built-ins, previews drafts, supports CRUD & system reset, and falls back on broken EJS override', async () => {
    const prevMongo = process.env.MONGODB_URI;
    process.env.MONGODB_URI = '';
    resetEnvCache();

    try {
      const builtIns = await emailTemplateService.listTemplates();
      assert.equal(builtIns.length, 14);
      assert.ok(builtIns.some((t) => t.key === 'contact-ack' && t.isSystem && !t.customized));

      const preview = emailTemplateService.previewDraft({
        subjectTemplate: 'Welcome <%- userName %>',
        htmlTemplate: '<p>Hi <%= userName %> (<%= role %>)</p>',
        textTemplate: 'Hi <%- userName %> - <%- role %>',
        sampleDataJson: '{"userName":"Riya <Admin>","role":"AI Engineer"}',
      });
      assert.equal(preview.renderError, null);
      assert.equal(preview.subject, 'Welcome Riya <Admin>');
      assert.ok(preview.html.includes('Riya &lt;Admin&gt;'));
      assert.equal(preview.text, 'Hi Riya <Admin> - AI Engineer');

      const created = await emailTemplateService.createTemplate(
        {
          key: 'welcome-onboarding',
          label: 'Welcome Onboarding',
          description: 'Custom greeting',
          category: 'custom',
          subjectTemplate: 'Hello <%= name %>',
          htmlTemplate: '<div>Hello <%= name %></div>',
          textTemplate: 'Hello <%= name %>',
          sampleDataJson: '{"name":"Dev"}',
        },
        'admin@example.com',
      );
      assert.equal(created.isSystem, false);
      assert.equal(created.customized, true);

      const listedAfterCreate = await emailTemplateService.listTemplates();
      assert.equal(listedAfterCreate.length, 15);

      const updatedCustom = await emailTemplateService.updateTemplate(
        'welcome-onboarding',
        { label: 'Updated Onboarding' },
        'admin@example.com',
      );
      assert.equal(updatedCustom.label, 'Updated Onboarding');

      const deletedCustom = await emailTemplateService.deleteOrResetTemplate(
        'welcome-onboarding',
        'admin@example.com',
      );
      assert.equal(deletedCustom.resetToDefault, false);
      assert.equal(deletedCustom.template, null);

      await emailTemplateService.updateTemplate(
        'contact-ack',
        {
          htmlTemplate: '<p>Custom Ack for <%= name %></p>',
          textTemplate: 'Custom Ack for <%= name %>',
        },
        'admin@example.com',
      );

      const customResolved = await emailTemplateService.resolveEmailBundleAsync('contact-ack', {
        name: 'Kabir',
      });
      assert.equal(customResolved.html, '<p>Custom Ack for Kabir</p>');
      assert.equal(customResolved.text, 'Custom Ack for Kabir');

      // Broken EJS override should safely fall back to bundled template instead of crashing mail delivery
      await emailTemplateService.updateTemplate(
        'contact-ack',
        { htmlTemplate: '<p>Broken <%= invalid..syntax %></p>' },
        'admin@example.com',
      );
      const fallbackResolved = await emailTemplateService.resolveEmailBundleAsync('contact-ack', {
        name: 'Kabir',
        subject: 'Inquiry',
        receivedAt: '2026-12-07T00:00:00.000Z',
        referenceId: 'qry-500',
        messagePreview: 'Hello',
      });
      assert.ok(fallbackResolved.html.includes('qry-500'));

      const resetSys = await emailTemplateService.deleteOrResetTemplate(
        'contact-ack',
        'admin@example.com',
      );
      assert.equal(resetSys.resetToDefault, true);
      assert.equal(resetSys.template?.customized, false);

      const scheduledCheck = await queryService.processDueScheduledReplies({
        timeBudgetMs: 2_000,
      });
      assert.equal(scheduledCheck.processed, 0);
      assert.equal(scheduledCheck.failed, 0);
    } finally {
      if (prevMongo === undefined) {
        delete process.env.MONGODB_URI;
      } else {
        process.env.MONGODB_URI = prevMongo;
      }
      resetEnvCache();
    }
  });
});
