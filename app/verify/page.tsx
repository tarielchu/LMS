import type { Metadata } from "next";
import CertCheck from "@/components/CertCheck";

export const metadata: Metadata = { title: "სერტიფიკატის შემოწმება" };

export default async function Check({ searchParams }: { searchParams: Promise<{ empty?: string }> }) {
  return <CertCheck title="h1" empty={(await searchParams).empty === "1"} />;
}
