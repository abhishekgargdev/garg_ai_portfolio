'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { calcTenure } from '@/lib/career-clock';
import { ScrollReveal } from '@/components/motion';
import { CareerClockSkeleton, SectionHeader } from '@/components/ui';
import { TenureCard } from '@/components/public/career-clock/tenure-card';
import type { CareerClockData } from '@/types/about';

interface CareerClockSectionProps {
  careerClock: CareerClockData;
}

const subscribeNoop = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

/**
 * "Experience in motion" section rendering side-by-side Total Experience and
 * Relevant Experience live ticking cards. Renders skeleton prior to client mount
 * to eliminate any SSR/client hydration mismatch on live timestamps.
 */
export function CareerClockSection({ careerClock }: CareerClockSectionProps) {
  const mounted = useSyncExternalStore(subscribeNoop, getClientMounted, getServerMounted);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!mounted) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(interval);
  }, [mounted]);

  const relevantPeriods = useMemo(
    () => careerClock.periods.filter((period) => period.relevant),
    [careerClock.periods],
  );

  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);

  const totalTenure = useMemo(
    () => calcTenure(careerClock.periods, nowDate),
    [careerClock.periods, nowDate],
  );

  const relevantTenure = useMemo(
    () => calcTenure(relevantPeriods, nowDate),
    [relevantPeriods, nowDate],
  );

  const labels = careerClock.customLabels;

  return (
    <section
      id="career-clock"
      aria-labelledby="heading-career-clock"
      className="scroll-mt-24 border-t border-[var(--border-subtle)] py-[var(--space-section)]"
    >
      <div className="container-page space-y-10">
        <ScrollReveal>
          <div id="heading-career-clock">
            <SectionHeader
              eyebrow={labels.sectionEyebrow}
              title={labels.sectionTitle}
              subtitle={labels.sectionSubtitle}
            />
          </div>
        </ScrollReveal>

        <ScrollReveal delay={0.08}>
          {!mounted ? (
            <CareerClockSkeleton />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <TenureCard
                eyebrow={labels.cardEyebrow}
                title={labels.totalTitle}
                tenure={totalTenure}
                fallbackStartDate={careerClock.careerStartDate}
                variant="total"
              />
              <TenureCard
                eyebrow={labels.cardEyebrow}
                title={labels.relevantTitle}
                tenure={relevantTenure}
                variant="relevant"
              />
            </div>
          )}
        </ScrollReveal>
      </div>
    </section>
  );
}
