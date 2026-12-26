import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DownloadPage } from '@/components/landing/DownloadPage';
import { isOriginalGroup } from '@/lib/groups/pageGroup';
import { requirePageGroup } from '@/lib/groups/requirePageGroup';
import { DOWNLOAD_TITLE } from '@/lib/landing/copy';
import { groupPageTitle } from '@/lib/og/titles';

/** `/download` in the original group's own frame, for the reason `../how/page.tsx` gives. */
interface GroupDownloadProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: GroupDownloadProps): Promise<Metadata> {
  return { title: groupPageTitle(await requirePageGroup((await params).slug), DOWNLOAD_TITLE) };
}

export default async function GroupDownloadPage({ params }: GroupDownloadProps) {
  if (!isOriginalGroup(await requirePageGroup((await params).slug))) notFound();
  return <DownloadPage />;
}
