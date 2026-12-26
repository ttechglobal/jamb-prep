import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { MockHome } from "@/components/quiz/mock-home";
import { MOCK_MONTHS, monthName } from "@/lib/quiz/monthly";

/** One month's top scorers, at an address that stays. */
type Props = { params: Promise<{ month: string }> };

export const generateStaticParams = () => MOCK_MONTHS.map((month) => ({ month }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { month } = await params;
  if (!MOCK_MONTHS.includes(month)) return {};
  const title = `Top scorers: ${monthName(month)} JAMB mock`;
  const description = `See who scored highest in the JAMB Prep ${monthName(month)} mock, out of 400.`;
  return { title, description, openGraph: { title, description }, alternates: { canonical: `/mock/${month}` } };
}

export default async function Page({ params }: Props) {
  const { month } = await params;
  if (!MOCK_MONTHS.includes(month)) notFound();
  return (
    <div className="mx-auto min-h-dvh w-full max-w-xl px-4 pb-10 pt-6">
      <Logo />
      <main className="mt-6">
        <MockHome month={month} />
      </main>
    </div>
  );
}
