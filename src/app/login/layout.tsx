import Image from "next/image";
import { Check } from "lucide-react";
import { Logo, Star } from "@/components/brand";

const POINTS = ["Know what to learn and do every day", "Learn, practise and explore in one studio", "Get guidance from your trainer, whenever you need it"];

/** Split-screen sign-in (Handoff §3). One page for all roles, so it uses the trainee theme. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside className="relative hidden w-[44%] max-w-[640px] shrink-0 flex-col overflow-hidden bg-[linear-gradient(160deg,#27115f_0%,#4a1fb8_45%,#5925dc_100%)] px-16 py-14 text-white lg:flex">
        <span className="pointer-events-none absolute -right-28 -top-40 size-[460px] rounded-full bg-[#7a5af8] opacity-30 blur-3xl" aria-hidden />
        <span className="pointer-events-none absolute -bottom-40 -left-44 size-[420px] rounded-full bg-[#7a5af8] opacity-30 blur-3xl" aria-hidden />
        <span className="pointer-events-none absolute -bottom-[280px] left-[250px] size-[780px] rounded-full border border-white/10" aria-hidden />
        <Star size={46} className="right-[74px] top-24" opacity={0.35} color="#d9d6fe" />
        <Star size={18} className="right-12 top-40" opacity={0.35} color="#d9d6fe" />
        <Star size={22} className="left-[300px] top-[250px]" opacity={0.25} color="#d9d6fe" />
        <Star size={30} className="bottom-56 left-24" opacity={0.25} color="#d9d6fe" />
        <Logo onDark className="relative" />
        <div className="relative my-auto max-w-[512px]">
          <h1 className="text-[40px] font-bold leading-[1.2]">
            Everything you need to <span className="text-[#bdb4fe]">learn, practise and grow</span> at Novatr.
          </h1>
          <p className="mt-5 max-w-[480px] text-[16px] text-white/80">One place for your training programs, videos, assignments, queries and progress.</p>
          <ul className="mt-6 space-y-5">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[15px]">
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#7a5af8]">
                  <Check className="size-3.5" strokeWidth={3} aria-hidden />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <Image src="/brand/mascot-cat-laptop.svg" alt="" width={440} height={210} unoptimized className="pointer-events-none relative -mr-10 mb-6 self-end" priority />
        <p className="relative text-caption text-white/50">Internal use only · Novatr Learning team</p>
      </aside>
      <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-page px-4 py-12">
        <Star size={40} className="right-[70px] top-[170px]" opacity={0.12} />
        <Star size={32} className="bottom-32 left-28" opacity={0.12} />
        <span className="pointer-events-none absolute -bottom-[300px] -right-[220px] size-[520px] rounded-full border border-divider" aria-hidden />
        <div className="relative w-full max-w-[440px]">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
