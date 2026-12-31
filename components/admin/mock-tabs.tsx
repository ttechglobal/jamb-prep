import Link from "next/link";
import { MOCK_MONTHS, MONTHLY_MOCKS } from "@/lib/quiz/monthly";

const group = "flex w-max rounded-xl bg-muted p-1";
const item =
  "inline-flex h-10 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-muted-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-sm";
const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "UTC" });

/** Months across the top, then the mocks of the month picked. `chosen` is a mock's code, or "all" to compare them. */
export function MockTabs({ chosen }: { chosen: string }) {
  const current = MONTHLY_MOCKS.find((m) => m.code === chosen);
  const inMonth = current ? MONTHLY_MOCKS.filter((m) => m.opens.slice(0, 7) === current.opens.slice(0, 7)) : [];
  return (
    <div className="space-y-2">
      <nav aria-label="Month" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        <div className={group}>
          {MOCK_MONTHS.map((m) => (
            <Link key={m} href={`/admin/mock?month=${m}`} aria-current={current?.opens.startsWith(m) ? "page" : undefined} className={item}>
              {month.format(new Date(`${m}-01`))}
            </Link>
          ))}
          <Link href="/admin/mock/all" aria-current={chosen === "all" ? "page" : undefined} className={item}>
            All mocks
          </Link>
        </div>
      </nav>
      {inMonth.length > 1 ? (
        <nav aria-label="Mock" className={group}>
          {inMonth.map((m) => (
            <Link key={m.code} href={`/admin/mock?mock=${m.code}`} aria-current={m.code === chosen ? "page" : undefined} className={item}>
              {m.title}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
