/**
 * CLI script to re-encrypt all stored OAuth tokens across ConnectedAccount,
 * MailboxAccount, and LinkedinConnection collections when rotating ENCRYPTION_KEY.
 *
 * Usage:
 *   OLD_ENCRYPTION_KEY="..." NEW_ENCRYPTION_KEY="..." NEW_TOKEN_VERSION=2 \
 *     npx tsx scripts/rotate-encryption-key.ts [--dry-run]
 */
import mongoose from 'mongoose';
import { decryptSecretWithKey, encryptSecretWithKey } from '../src/lib/crypto';
import { ConnectedAccountModel } from '../src/models/connected-account.model';
import { LinkedinConnectionModel } from '../src/models/linkedin-connection.model';
import { MailboxAccountModel } from '../src/models/mailbox-account.model';

function reencryptField(
  ciphertext: string | null | undefined,
  oldKey: string,
  newKey: string,
): { changed: boolean; value: string | null } {
  if (!ciphertext) return { changed: false, value: ciphertext ?? null };
  // If already decryptable with the new key, skip re-encryption (idempotent)
  try {
    decryptSecretWithKey(ciphertext, newKey);
    return { changed: false, value: ciphertext };
  } catch {
    const plaintext = decryptSecretWithKey(ciphertext, oldKey);
    return { changed: true, value: encryptSecretWithKey(plaintext, newKey) };
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const mongoUri = process.env.MONGODB_URI;
  const oldKey = process.env.OLD_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY_PREVIOUS;
  const newKey = process.env.NEW_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY;
  const newVersion = Math.max(1, Number(process.env.NEW_TOKEN_VERSION || '2') || 2);

  if (!mongoUri) {
    throw new Error('MONGODB_URI is required to run key rotation.');
  }
  if (!oldKey || !newKey) {
    throw new Error(
      'Both OLD_ENCRYPTION_KEY (or ENCRYPTION_KEY_PREVIOUS) and NEW_ENCRYPTION_KEY (or ENCRYPTION_KEY) must be set.',
    );
  }
  if (oldKey === newKey) {
    throw new Error('OLD_ENCRYPTION_KEY and NEW_ENCRYPTION_KEY must be different.');
  }

  await mongoose.connect(mongoUri);
  try {
    let connectedRotated = 0;
    const connectedAccounts = await ConnectedAccountModel.find({});
    for (const acc of connectedAccounts) {
      const accessRes = reencryptField(acc.accessTokenEnc, oldKey, newKey);
      const refreshRes = reencryptField(acc.refreshTokenEnc, oldKey, newKey);
      if (accessRes.changed || refreshRes.changed || acc.tokenVersion < newVersion) {
        connectedRotated += 1;
        if (!dryRun) {
          acc.accessTokenEnc = accessRes.value ?? acc.accessTokenEnc;
          acc.refreshTokenEnc = refreshRes.value;
          acc.tokenVersion = newVersion;
          await acc.save();
        }
      }
    }

    let mailboxesRotated = 0;
    const mailboxes = await MailboxAccountModel.find({
      encryptedRefreshToken: { $exists: true, $ne: '' },
    });
    for (const mb of mailboxes) {
      const res = reencryptField(mb.encryptedRefreshToken, oldKey, newKey);
      if (res.changed) {
        mailboxesRotated += 1;
        if (!dryRun && res.value) {
          mb.encryptedRefreshToken = res.value;
          await mb.save();
        }
      }
    }

    let linkedinRotated = 0;
    const linkedins = await LinkedinConnectionModel.find({
      encryptedAccessToken: { $exists: true, $ne: '' },
    });
    for (const li of linkedins) {
      const res = reencryptField(li.encryptedAccessToken, oldKey, newKey);
      if (res.changed) {
        linkedinRotated += 1;
        if (!dryRun && res.value) {
          li.encryptedAccessToken = res.value;
          await li.save();
        }
      }
    }

    process.stdout.write(
      JSON.stringify(
        {
          dryRun,
          targetTokenVersion: newVersion,
          rotated: {
            connectedAccounts: connectedRotated,
            mailboxAccounts: mailboxesRotated,
            linkedinConnections: linkedinRotated,
          },
        },
        null,
        2,
      ) + '\n',
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  process.stderr.write(`Key rotation failed: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
