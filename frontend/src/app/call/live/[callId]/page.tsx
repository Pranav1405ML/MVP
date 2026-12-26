"use client";

import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import { LiveCallRoom } from "@/components/LiveCallRoom";

function LiveCallInner() {
  const params = useParams<{ callId: string }>();
  return <LiveCallRoom callId={params?.callId || ""} />;
}

export default function LiveCallPage() {
  return (
    <Suspense
      fallback={
        <div className="h-80 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
      }
    >
      <LiveCallInner />
    </Suspense>
  );
}
