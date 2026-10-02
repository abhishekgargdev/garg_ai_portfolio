import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PUBLIC_ROUTES } from '@/constants/routes';
import { buildPageMetadata } from '@/lib/seo';
import { profileService } from '@/services/profile.service';
import { publicPortfolioService } from '@/services/public-portfolio.service';
import { ContactSection } from '@/components/public/contact';

export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: 'Contact',
  description:
    'Get in touch with Abhishek Garg for Senior AI & Full Stack engineering roles, technical advisory, freelance projects, or collaborations.',
  path: PUBLIC_ROUTES.CONTACT,
});

export default async function ContactPage() {
  const [{ settings }, { profile }] = await Promise.all([
    publicPortfolioService.getPublicSettings(),
    profileService.getPublicProfile(),
  ]);

  return (
    <div className="pt-8">
      <div className="container-page">
        <Link
          href={PUBLIC_ROUTES.HOME}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--accent-solid)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Portfolio
        </Link>
      </div>
      <ContactSection
        source="contact-page"
        socials={settings.socials}
        availabilityText={profile.availability.label}
      />
    </div>
  );
}
