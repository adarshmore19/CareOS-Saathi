"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileSearch,
  HeartHandshake,
  Landmark,
  Lock,
  Mic,
  Pill,
  Scale,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { PublicFooter } from "@/components/marketing/public-footer";
import { PublicHeader } from "@/components/marketing/public-header";
import {
  BotanicalDivider,
  BotanicalIllustration,
  DecorativeSectionHeading,
  FloralFrame,
  NouveauButton,
  NouveauCard,
  OrnamentalBorder,
} from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/lib/i18n/language-context";

interface LandingPageProps {
  isAuthenticated?: boolean;
}

const CHALLENGE_ICONS = [Pill, CalendarClock, FileSearch, Landmark, ShieldAlert] as const;
const FEATURE_ICONS = [HeartHandshake, Landmark, FileSearch, Users, Mic] as const;
const FEATURE_VARIANTS = ["info", "info", "info", "success", "warning"] as const;
const AUDIENCE_ICONS = [UserCheck, Users, HeartHandshake] as const;
const TRUST_ICONS = [UserCheck, Lock, FileSearch, Scale] as const;

export function LandingPage({ isAuthenticated = false }: LandingPageProps) {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-[#fffff0] text-[#1c2526]">
      <PublicHeader isAuthenticated={isAuthenticated} />

      <main id="main-content" tabIndex={-1}>
        <section className="mx-auto max-w-6xl px-4 pb-12 pt-10 sm:px-6 lg:px-8 lg:pt-16">
          <FloralFrame>
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="nouveau-enter space-y-6 lg:col-span-7">
                <p className="inline-flex items-center gap-2 rounded-full border border-[#cfb53b] bg-[#fffff0] px-4 py-1.5 text-sm font-medium text-[#006666]">
                  {t.hero.eyebrow}
                </p>
                <h1 className="text-[#1c2526]">{t.hero.headline}</h1>
                <p className="max-w-2xl text-lg text-[#495858] sm:text-xl">{t.hero.supporting}</p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <NouveauButton asChild size="lg">
                    <Link href={isAuthenticated ? "/dashboard" : "/register"}>
                      <span>{isAuthenticated ? t.nav.dashboard : t.hero.primaryCta}</span>
                      <ArrowRight className="h-5 w-5" aria-hidden="true" />
                    </Link>
                  </NouveauButton>
                  <NouveauButton asChild variant="secondary" size="lg">
                    <Link href="#how-it-works">{t.hero.secondaryCta}</Link>
                  </NouveauButton>
                </div>
                <p className="text-sm text-[#495858]">{t.hero.phaseNote}</p>
              </div>

              <div className="nouveau-enter nouveau-stagger-1 lg:col-span-5">
                <BotanicalIllustration />
              </div>
            </div>
          </FloralFrame>
        </section>

        <BotanicalDivider />

        <section id="product" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <DecorativeSectionHeading
            id="problems-heading"
            eyebrow={t.landing.problemsEyebrow}
            title={t.landing.problemsTitle}
            description={t.landing.problemsDescription}
          />

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {t.landing.challenges.map((item, idx) => {
              const Icon = CHALLENGE_ICONS[idx] ?? Pill;
              return (
                <NouveauCard key={item.title} ornate interactive className="p-6">
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[#cfb53b]/60 bg-[#fffdd0] text-[#008080]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-bold text-[#1c2526]">{item.title}</h3>
                  <p className="mt-2 text-base text-[#495858]">{item.description}</p>
                </NouveauCard>
              );
            })}
          </div>
        </section>

        <BotanicalDivider />

        <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <DecorativeSectionHeading
            id="workflow-heading"
            eyebrow={t.landing.workflowEyebrow}
            title={t.landing.workflowTitle}
            description={t.landing.workflowDescription}
          />

          <ol className="mt-8 grid gap-4 md:grid-cols-5">
            {t.landing.workflowSteps.map((item, idx) => (
              <li key={item.step} className="list-none">
                <NouveauCard className="flex h-full flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-medium text-[#008080]">
                        {item.step}
                      </span>
                      <Badge
                        variant={idx === 0 || idx === 4 ? "success" : "outline"}
                        className="text-xs"
                      >
                        {item.status}
                      </Badge>
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-[#1c2526]">{item.title}</h3>
                    <p className="mt-2 text-sm text-[#495858]">{item.description}</p>
                  </div>
                </NouveauCard>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-[#fffdd0]/40 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <DecorativeSectionHeading
              id="features-heading"
              eyebrow={t.landing.featuresEyebrow}
              title={t.landing.featuresTitle}
              description={t.landing.featuresDescription}
            />

            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {t.landing.features.map((feature, idx) => {
                const Icon = FEATURE_ICONS[idx] ?? HeartHandshake;
                const variant = FEATURE_VARIANTS[idx] ?? "info";
                return (
                  <NouveauCard key={feature.title} className="p-6">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#008080]/10 text-[#008080]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <Badge variant={variant}>{feature.badge}</Badge>
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-[#1c2526]">{feature.title}</h3>
                    <p className="mt-2 text-base text-[#495858]">{feature.description}</p>
                  </NouveauCard>
                );
              })}
            </div>
          </div>
        </section>

        <section id="for-whom" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <DecorativeSectionHeading
            id="audiences-heading"
            eyebrow={t.landing.audiencesEyebrow}
            title={t.landing.audiencesTitle}
            description={t.landing.audiencesDescription}
          />

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {t.landing.audiences.map((audience, idx) => {
              const Icon = AUDIENCE_ICONS[idx] ?? UserCheck;
              return (
                <OrnamentalBorder key={audience.title}>
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#008080] text-[#fffff0]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-xl font-bold text-[#1c2526]">{audience.title}</h3>
                      <p className="text-sm text-[#495858]">{audience.subtitle}</p>
                    </div>
                  </div>
                  <ul className="mt-5 space-y-3">
                    {audience.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-base text-[#1c2526]">
                        <CheckCircle2
                          className="mt-1 h-4 w-4 shrink-0 text-[#4b5200]"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </OrnamentalBorder>
              );
            })}
          </div>
        </section>

        <BotanicalDivider />

        <section id="about" className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
          <FloralFrame>
            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="space-y-4 lg:col-span-5">
                <DecorativeSectionHeading
                  id="trust-heading"
                  eyebrow={t.landing.trustEyebrow}
                  title={t.landing.trustTitle}
                  description={t.landing.trustDescription}
                />
                <div className="rounded-xl border border-[#800020]/30 bg-[#fae8ec]/60 p-4 text-sm text-[#1c2526]">
                  <p className="font-bold text-[#800020]">{t.landing.eligibilityNoticeTitle}</p>
                  <p className="mt-1">{t.legalNote}</p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                {t.landing.trustCards.map((card, idx) => {
                  const Icon = TRUST_ICONS[idx] ?? UserCheck;
                  return (
                    <NouveauCard key={card.title} className="p-5">
                      <Icon className="h-5 w-5 text-[#008080]" aria-hidden="true" />
                      <h3 className="mt-3 text-lg font-bold">{card.title}</h3>
                      <p className="mt-1 text-sm text-[#495858]">{card.description}</p>
                    </NouveauCard>
                  );
                })}
              </div>
            </div>
          </FloralFrame>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
