import { z } from 'zod';

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid admin email'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(200),
  rememberMe: z.boolean().optional().default(false),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a 6-digit authenticator code')
    .optional(),
  mode: z.enum(['login', 'claim']).optional().default('login'),
});

export const loginSchema = adminLoginSchema;

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type LoginFormValues = z.input<typeof loginSchema>;

/**
 * Ensures post-login redirect targets stay strictly inside /admin and never open-redirect or inject headers.
 */
export function sanitizeAdminRedirectPath(raw: string | null | undefined): string {
  if (!raw) return '/admin';
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/admin') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return '/admin';
  }
  if (trimmed === '/admin/login' || trimmed.startsWith('/admin/login?')) {
    return '/admin';
  }
  return trimmed;
}
