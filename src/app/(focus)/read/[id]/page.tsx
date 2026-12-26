import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ScreenLoading } from '@/components/app/screen-loading';
import { catalogueMode } from '@/features/catalogue/models/data-mode';
import { ReaderScreen } from '@/features/reader/components/reader-screen';
import { courseUnitLink, getResource, getTermUnits, getViewer } from '@/features/student-app/data';

export async function generateMetadata({ params }: PageProps<'/read/[id]'>): Promise<Metadata> {
  const resource = await getResource((await params).id);
  return { title: resource ? `${resource.title}, ${resource.courseUnitCode}` : 'Reader' };
}

/** `?page=7` (from 1) as the reader's 0-based start page, or null. */
function startPage(v: string | string[] | undefined): number | null {
  if (typeof v !== 'string' || !/^\d{1,3}$/.test(v)) return null;
  const page = Number(v);
  return page >= 1 ? page - 1 : null;
}

async function Reader({ id, page }: { id: string; page: number | null }) {
  const resource = await getResource(id);
  if (!resource) notFound();
  const viewer = await getViewer();
  const [{ units }, back] = await Promise.all([
    getTermUnits(viewer.studyPlace),
    courseUnitLink(resource.courseUnitCode, viewer.studyPlace),
  ]);
  return (
    <ReaderScreen
      // A new ?page= (a Magezi source in another file) opens the reader afresh at that page.
      key={`${resource.id}:${page ?? ''}`}
      resource={page === null ? resource : { ...resource, startPage: page }}
      mode={catalogueMode()}
      backHref={back.href}
      backLabel={back.label}
      units={units.map((u) => ({ code: u.code, title: u.title }))}
      allowance={{ ...viewer.credits, unlimited: viewer.isPro }}
      isPro={viewer.isPro}
    />
  );
}

export default function ReaderPage({ params, searchParams }: PageProps<'/read/[id]'>) {
  return (
    <Suspense fallback={<ScreenLoading label="Opening the file" />}>
      {Promise.all([params, searchParams]).then(([{ id }, sp]) => (
        <Reader id={id} page={startPage(sp.page)} />
      ))}
    </Suspense>
  );
}
