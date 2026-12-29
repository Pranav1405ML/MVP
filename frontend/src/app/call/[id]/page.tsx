"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { AudioWaveform } from "@/components/FamiliIllustrations";

function StartCallInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    let cancelled = false;
    api
      .startCall(params.id)
      .then((session) => {
        if (!cancelled) {
          router.replace(`/call/live/${session.id}`);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not start call.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [params?.id, router]);

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-6"
      style={{
        background: "linear-gradient(155deg, #254333 0%, #355C46 60%, #4C7E62 100%)",
      }}
    >
      {error ? (
        <div className="max-w-md w-full rounded-[32px] bg-[#FFF8ED] p-9 text-center space-y-4 shadow-[var(--shadow-lift)]">
          <p className="font-display text-xl font-extrabold text-[var(--fm-ink)]">{error}</p>
          <Link
            href="/"
            className="inline-block px-6 py-3 rounded-full home-btn-coral font-bold text-sm"
          >
            Back Home
          </Link>
        </div>
      ) : (
        <div className="max-w-md w-full text-center space-y-5 text-[#FFF8ED]">
          <div className="inline-flex p-5 rounded-full bg-[#FFF8ED]/15 backdrop-blur-sm">
            <AudioWaveform active tone="sun" bars={9} height={38} />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
            Connecting your call...
          </h1>
          <p className="text-sm text-[#FFF8ED]/80">
            Setting up your warm, private family room.
          </p>
        </div>
      )}
    </div>
  );
}

export default function VoiceCallPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--fm-forest)] animate-pulse" />
      }
    >
      <StartCallInner />
    </Suspense>
  );
}
