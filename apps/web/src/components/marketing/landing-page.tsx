"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileSearch,
  HeartHandshake,
  Landmark,
  Lock,
  Maximize2,
  Mic,
  Pill,
  Scale,
  ShieldAlert,
  UserCheck,
  Users,
  X,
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
const FEATURE_VARIANTS = ["success", "success", "success", "success", "info"] as const;
const AUDIENCE_ICONS = [UserCheck, Users, HeartHandshake] as const;
const TRUST_ICONS = [UserCheck, Lock, FileSearch, Scale] as const;

export function LandingPage({ isAuthenticated = false }: LandingPageProps) {
  const { t } = useLanguage();
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const activeImage =
    activeImageIndex !== null ? (t.landing.galleryImages[activeImageIndex] ?? null) : null;

  useEffect(() => {
    if (activeImageIndex === null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveImageIndex(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeImageIndex]);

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
            {t.landing.workflowSteps.map((item) => (
              <li key={item.step} className="list-none">
                <NouveauCard className="flex h-full flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-medium text-[#008080]">
                        {item.step}
                      </span>
                      <Badge variant="success" className="text-xs">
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

        <BotanicalDivider />

        <section id="images" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <DecorativeSectionHeading
            id="images-heading"
            eyebrow={t.landing.imagesEyebrow}
            title={t.landing.imagesTitle}
            description={t.landing.imagesDescription}
          />

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {t.landing.galleryImages.map((item, idx) => (
              <NouveauCard key={item.src} interactive className="flex flex-col overflow-hidden p-0">
                <button
                  type="button"
                  onClick={() => setActiveImageIndex(idx)}
                  aria-label={`${item.title} — ${item.badge}`}
                  className="group relative aspect-[16/10] w-full overflow-hidden border-b border-[#d6ceb0] bg-[#fffdd0]/40 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
                >
                  <Image
                    src={item.src}
                    alt={`${item.title}: ${item.description}`}
                    width={1440}
                    height={900}
                    loading="eager"
                    unoptimized
                    className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg border border-[#d6ceb0] bg-[#fffff0]/95 px-2.5 py-1 text-xs font-medium text-[#006666] shadow-xs">
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.badge}</span>
                  </span>
                </button>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-base font-bold text-[#1c2526]">{item.title}</h3>
                    <p className="mt-1 text-sm text-[#495858]">{item.description}</p>
                  </div>
                </div>
              </NouveauCard>
            ))}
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

      {activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeImage.title}
          onClick={() => setActiveImageIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2526]/75 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-5xl overflow-hidden rounded-2xl border border-[#cfb53b] bg-[#fffff0] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#d6ceb0] px-5 py-3">
              <div>
                <Badge variant="success">{activeImage.badge}</Badge>
                <h3 className="mt-1 text-lg font-bold text-[#1c2526]">{activeImage.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveImageIndex(null)}
                aria-label={t.landing.imagePreviewClose}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#d6ceb0] bg-[#fffff9] text-[#1c2526] hover:bg-[#fffdd0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008080]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-[#fffdd0]/40 p-3">
              <Image
                src={activeImage.src}
                alt={`${activeImage.title}: ${activeImage.description}`}
                width={1440}
                height={900}
                unoptimized
                className="max-h-[75vh] w-full rounded-xl border border-[#d6ceb0] object-contain"
              />
            </div>
            <p className="border-t border-[#d6ceb0] px-5 py-3 text-sm text-[#495858]">
              {activeImage.description}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
