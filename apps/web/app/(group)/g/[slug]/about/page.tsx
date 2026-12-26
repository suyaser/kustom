import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LandingPage } from '@/components/landing/LandingPage';
import { isOriginalGroup } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { landingData } from '@/lib/landing/server';
import { groupPageTitle } from '@/lib/og/titles';
import { WHATS_KUSTOM_LABEL } from '@/lib/shellCopy';

/** `/about` in the original group's own frame, for the reason `../how/page.tsx` gives. */
interface GroupAboutProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: GroupAboutProps): Promise<Metadata> {
  return { title: groupPageTitle(await requirePageGroup((await params).slug), WHATS_KUSTOM_LABEL) };
}

export default async function GroupAboutPage({ params }: GroupAboutProps) {
  if (!isOriginalGroup(await requirePageGroup((await params).slug))) notFound();
  return <LandingPage data={await landingData()} islands />;
}
