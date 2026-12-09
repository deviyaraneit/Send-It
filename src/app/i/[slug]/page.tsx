import { cache } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getPublicBaseUrl } from "@/lib/env";
import { getAppSettings } from "@/lib/settings";
import { getCampaignImagePublicUrl, getSupabaseAdmin } from "@/lib/supabase";
import { formatDateIST } from "@/lib/time";
import type { Campaign } from "@/lib/types";

export const dynamic = "force-dynamic";

const getCampaignBySlug = cache(async (slug: string): Promise<Campaign | null> => {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("image_slug", slug)
    .maybeSingle();

  if (error || !data) return null;
  return data as Campaign;
});

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const [campaign, settings] = await Promise.all([
    getCampaignBySlug(slug),
    getAppSettings(),
  ]);

  if (!campaign) {
    return {
      title: "Not Found",
      robots: { index: false, follow: false },
    };
  }

  const baseUrl = getPublicBaseUrl();
  const pageUrl = `${baseUrl}/i/${encodeURIComponent(campaign.image_slug)}`;
  const imageUrl = getCampaignImagePublicUrl(campaign.image_path);
  const title = campaign.title?.trim() || settings.public_name;
  const description =
    campaign.description?.trim() || campaign.caption.slice(0, 200);

  return {
    title,
    description,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      type: "website",
      siteName: settings.public_name,
      images: [
        {
          url: imageUrl,
          width: campaign.image_width || 1200,
          height: campaign.image_height || 1200,
          type: campaign.image_mime || "image/jpeg",
          alt: description,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function CampaignImagePage({ params }: PageProps) {
  const { slug } = await params;
  const [campaign, settings] = await Promise.all([
    getCampaignBySlug(slug),
    getAppSettings(),
  ]);

  if (!campaign) {
    notFound();
  }

  const imageUrl = getCampaignImagePublicUrl(campaign.image_path);

  return (
    <main className="min-h-screen bg-[#FAF7F5] px-4 py-6 sm:py-10">
      <article className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-[#E8DDD6] bg-white">
        <div className="bg-[#F47216] px-5 py-3.5 text-white flex items-center justify-between">
          <span className="text-sm font-bold tracking-wide text-white">
            {settings.public_name}
          </span>
          <span className="text-sm font-medium text-white">
            {formatDateIST(campaign.date)}
          </span>
        </div>

        <div className="bg-[#FCF9F7]">
          <Image
            src={imageUrl}
            alt={campaign.caption}
            width={campaign.image_width || 1200}
            height={campaign.image_height || 1200}
            unoptimized
            className="block h-auto w-full object-contain"
          />
        </div>

        <div className="p-5 sm:p-6">
          <p className="whitespace-pre-line text-base sm:text-lg leading-relaxed text-[#1F140E]">
            {campaign.caption}
          </p>
        </div>
      </article>
    </main>
  );
}
