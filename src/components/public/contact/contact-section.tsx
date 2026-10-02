import { ContactForm } from '@/components/public/contact/contact-form';
import { ContactInfoPanel } from '@/components/public/contact/contact-info-panel';
import { SectionHeader } from '@/components/ui/section-header';
import { cn } from '@/lib/utils';
import type { SocialLink } from '@/types/settings';

export interface ContactSectionProps {
  source?: 'home' | 'contact-page';
  socials?: SocialLink[];
  location?: string;
  availabilityText?: string;
  className?: string;
}

/**
 * Shared Contact section rendered on both the Home page (`#contact`) and `/contact`.
 */
export function ContactSection({
  source = 'home',
  socials,
  location,
  availabilityText,
  className,
}: ContactSectionProps) {
  const isStandalone = source === 'contact-page';

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className={cn(
        !isStandalone && 'border-t border-[var(--border-subtle)] py-[var(--space-section)]',
        isStandalone && 'py-10 md:py-16',
        className,
      )}
    >
      <div className="container-page space-y-10">
        <SectionHeader
          eyebrow="GET IN TOUCH"
          title="Let's Build Something Meaningful"
          subtitle="Have an AI / Full Stack role, architecture challenge, freelance engagement, or collaboration in mind? Drop a message and I will get back to you promptly."
        />

        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <ContactInfoPanel
              socials={socials}
              location={location}
              availabilityText={availabilityText}
            />
          </div>
          <div className="lg:col-span-7">
            <ContactForm source={source} />
          </div>
        </div>
      </div>
    </section>
  );
}
