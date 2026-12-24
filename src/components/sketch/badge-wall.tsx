import { Card } from "@/components/ui/card";
import type { EarnedBadge } from "@/lib/badges";
import { formatDay } from "@/lib/time";
import { BadgeSign } from "./badge-sign";

/** Every badge this program gives, with how to earn the ones still to come. */
export function BadgeWall({ badges }: { badges: EarnedBadge[] }) {
  const won = badges.filter((b) => b.at).length;
  return (
    <div id="badges" className="scroll-mt-24">
      <Card title="Badges" titleId="badges-title" action={<span className="text-body text-tertiary">{won} of {badges.length} earned</span>}>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
          {badges.map((b) => (
            <li key={b.key} className="flex flex-col items-center text-center">
              <BadgeSign badge={b.key} earned={!!b.at} size={76} />
              <p className="mt-2.5 text-body-strong font-semibold text-primary">{b.name}</p>
              <p className="mt-0.5 text-caption text-secondary">{b.how}</p>
              {b.at && <p className="mt-0.5 text-caption font-medium text-success">Earned {formatDay(new Date(b.at))}</p>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
