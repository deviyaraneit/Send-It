"use client";

import Image from "next/image";
import { useState } from "react";
import { NO_COVER } from "@/lib/video";

/** The picture fetched from a video link. Use key={link} so a new link starts afresh. */
export function VideoCover({ link, onFailed }: { link: string; onFailed?: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  return (
    <div role="status" className="mt-2 text-sm text-[#55706A]">
      {state === "loading" && "Getting the picture from the link…"}
      {state === "ready" && "This picture from the link will be used:"}
      {state === "failed" && <span className="text-[#8A5200]">{NO_COVER}</span>}
      {state !== "failed" && (
        <Image
          src={`/api/admin/video-cover?url=${encodeURIComponent(link)}`}
          alt="Picture from the video link"
          width={320}
          height={320}
          unoptimized
          loading="eager"
          onLoad={() => setState("ready")}
          onError={() => {
            setState("failed");
            onFailed?.();
          }}
          className={state === "ready" ? "mt-2 h-auto max-h-64 w-auto max-w-full rounded-2xl border border-[#D3DED9]" : "h-0 w-0"}
        />
      )}
    </div>
  );
}
