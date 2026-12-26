"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { FamilyMember } from "@/lib/types";
import { FamilyForm } from "@/components/FamilyForm";

export default function EditFamilyMemberPage() {
  const params = useParams<{ id: string }>();
  const [member, setMember] = useState<FamilyMember | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id) return;
    api
      .getFamilyMember(params.id)
      .then(setMember)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Member not found.")
      );
  }, [params?.id]);

  if (error) {
    return (
      <div className="max-w-lg mx-auto rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] p-8 text-center space-y-4">
        <p className="font-bold text-lg">{error}</p>
        <Link
          href="/"
          className="inline-block px-5 py-2.5 rounded-[10px] bg-[var(--cfm-coral)] text-white font-bold text-sm"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (!member) {
    return (
      <div className="max-w-2xl mx-auto h-96 rounded-[14px] bg-[var(--cfm-paper)] border border-[var(--cfm-border)] animate-pulse" />
    );
  }

  return <FamilyForm mode="edit" initial={member} />;
}
