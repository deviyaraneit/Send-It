import { cache } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getPublicBaseUrl } from "@/lib/env";
import { splitBold, stripBold } from "@/lib/message";
import { getAppSettings } from "@/lib/settings";
import { getCampaignImagePublicUrl, getSupabaseAdmin } from "@/lib/supabase";
import { formatDateIST } from "@/lib/time";
import type { Campaign } from "@/lib/types";
import { parseVideoUrl } from "@/lib/video";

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
    stripBold(campaign.description?.trim() || campaign.caption).slice(0, 300);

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
  const video = campaign.video_url ? parseVideoUrl(campaign.video_url) : null;

  return (
    <main className="min-h-screen bg-[#F1F5F3] px-4 py-6 sm:py-10">
      <article className="mx-auto max-w-xl overflow-hidden rounded-3xl border border-[#D3DED9] bg-white">
        <div className="bg-[#F47216] px-5 py-3.5 text-white flex items-center justify-between">
          <span className="text-sm font-bold tracking-wide text-white">
            {settings.public_name}
          </span>
          <span className="text-sm font-medium text-white">
            {formatDateIST(campaign.date)}
          </span>
        </div>

        {video ? (
          <div className="bg-[#F8FAF9]">
            <iframe
              src={video.embedUrl}
              title={campaign.title?.trim() || "Campaign video"}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen; web-share"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              className={
                video.provider === "instagram"
                  ? "block h-[640px] w-full border-0"
                  : video.vertical
                    ? "mx-auto block aspect-[9/16] w-full max-w-[360px] border-0"
                    : "block aspect-video w-full border-0"
              }
            />
            <a
              href={video.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[48px] items-center justify-center text-sm font-semibold text-[#0B3D36] underline"
            >
              Watch on {video.provider === "youtube" ? "YouTube" : "Instagram"}
            </a>
          </div>
        ) : (
          <div className="bg-[#F8FAF9]">
            <Image
              src={imageUrl}
              alt={stripBold(campaign.caption)}
              width={campaign.image_width || 1200}
              height={campaign.image_height || 1200}
              unoptimized
              className="block h-auto w-full object-contain"
            />
          </div>
        )}

        <div className="p-5 sm:p-6">
          <p className="whitespace-pre-line text-base sm:text-lg leading-relaxed text-[#0E2A26]">
            {splitBold(campaign.caption).map((part, i) =>
              i % 2 ? <strong key={i}>{part}</strong> : part
            )}
          </p>
        </div>
      </article>
    </main>
  );
}
