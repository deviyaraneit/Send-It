import type { Metadata } from "next";
import CampaignImagePage, { generateMetadata as baseGenerateMetadata } from "../page";
import { recordLinkOpen } from "@/lib/link-opens";

export const dynamic = "force-dynamic";

type VoterPageProps = {
  params: Promise<{ slug: string; voter: string }>;
};

export async function generateMetadata({ params }: VoterPageProps): Promise<Metadata> {
  return baseGenerateMetadata({ params });
}

export default async function VoterCampaignImagePage({ params }: VoterPageProps) {
  const { slug, voter } = await params;
  await recordLinkOpen(slug, voter);
  return CampaignImagePage({ params: Promise.resolve({ slug }) });
}
