import type { Metadata } from "next";
import { JoinFormClient } from "@/components/join/JoinFormClient";

export const metadata: Metadata = {
  title: "Booth Committee – Member Details",
  robots: { index: false, follow: false },
};

export default function JoinPage() {
  return <JoinFormClient />;
}
