import { Card, PageHeader } from "@/components/ui/card";
import { GUIDES, type GuideRole } from "@/lib/guide";
import { GuideVideo } from "./guide-video";

/** The guide, always open from the account menu: the video first, then the same steps in writing. */
export function GuidePage({ role }: { role: GuideRole }) {
  const g = GUIDES[role];
  return (
    <>
      <PageHeader title={g.title} subtitle={g.intro} />
      <div data-print-hide>
        <Card title="Watch the video" titleId="guide-video" action={<span className="text-caption text-tertiary">{g.length}</span>}>
          <div className="mx-auto max-w-[760px]">
            <GuideVideo role={role} />
          </div>
        </Card>
      </div>
      <div id="steps" className="grid scroll-mt-24 items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="In this guide" data-print-hide className="lg:sticky lg:top-24">
          <p className="mb-2 text-caption font-semibold text-muted">In this guide</p>
          <ol className="flex flex-col gap-0.5">
            {g.sections.map((x) => (
              <li key={x.id}>
                <a href={`#${x.id}`} className="block rounded-md px-2 py-1.5 text-body text-secondary hover:bg-inset hover:text-strong">
                  {x.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="flex min-w-0 flex-col gap-6">
          {g.sections.map((x) => (
            <div key={x.id} id={x.id} className="scroll-mt-24">
              <Card title={x.title} titleId={`guide-${x.id}`}>
                <ol className="flex flex-col gap-3">
                  {x.steps.map((step, n) => (
                    <li key={step} className="flex gap-3 text-body text-secondary">
                      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-caption font-semibold text-brand-600">
                        {n + 1}
                      </span>
                      <span className="max-w-[70ch] pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
                {x.note && <p className="mt-4 rounded-md bg-inset px-3 py-2 text-body text-secondary">{x.note}</p>}
              </Card>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
