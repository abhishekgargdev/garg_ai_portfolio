/**
 * Generates a fresh VAPID keypair for Admin Web Push notifications.
 * Run: npx tsx scripts/generate-vapid-keys.ts
 */
import { generateVAPIDKeys } from 'web-push';

const keys = generateVAPIDKeys();

console.log('# Add these to your .env / Vercel Environment Variables:');
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${keys.publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
console.log('VAPID_SUBJECT=mailto:abhishekgarg959@gmail.com');
