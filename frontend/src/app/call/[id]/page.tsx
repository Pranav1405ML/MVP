"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";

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

  if (error) {
    return (
      <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-4">
        <p className="font-bold">{error}</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white font-bold text-sm"
        >
          Back
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center">
      <p className="font-display text-xl font-bold animate-pulse">Starting call...</p>
    </div>
  );
}

export default function VoiceCallPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      }
    >
      <StartCallInner />
    </Suspense>
  );
}
