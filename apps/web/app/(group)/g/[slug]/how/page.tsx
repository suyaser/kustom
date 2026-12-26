import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HowPage } from '@/components/landing/HowPage';
import { isOriginalGroup } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { HOW_TITLE } from '@/lib/landing/copy';
import { landingData } from '@/lib/landing/server';
import { groupPageTitle } from '@/lib/og/titles';

/**
 * `/how` in the original group's own frame: that group has a look of its own (`FightShell`), and its foot
 * should not lead out of it. The same page, the same data. Every other group's foot links `/how` itself, so
 * here they have no such page.
 */
interface GroupHowProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: GroupHowProps): Promise<Metadata> {
  return { title: groupPageTitle(await requirePageGroup((await params).slug), HOW_TITLE) };
}

export default async function GroupHowPage({ params }: GroupHowProps) {
  if (!isOriginalGroup(await requirePageGroup((await params).slug))) notFound();
  const data = await landingData();
  return <HowPage demo={data.demo} calibration={data.calibration} />;
}
