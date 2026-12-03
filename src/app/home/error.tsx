"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sanitizeClientErrorMessage } from "@/lib/error-handling";

export default function HomeErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const reportedRef = useRef(false);

  useEffect(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;

    void fetch("/api/audit/client-error", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "HomeErrorBoundary",
        message: `${error.message || "Unhandled page error"}${
          error.digest ? ` [digest:${error.digest}]` : ""
        }`,
        stack: error.stack,
        url: typeof window !== "undefined" ? window.location.pathname : undefined,
      }),
    }).catch(() => {});
  }, [error]);

  const friendlyMessage = sanitizeClientErrorMessage(
    error,
    "Terjadi kendala sementara saat memuat halaman ini."
  );

  return (
    <div className="mx-auto my-12 flex max-w-lg flex-col items-center rounded-2xl border border-border bg-card p-8 text-center shadow-xs">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-lg font-bold text-foreground">
        Halaman Mengalami Kendala
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {friendlyMessage}
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-[11px] text-muted-foreground/80">
          Kode referensi: {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button type="button" size="sm" onClick={reset} className="gap-1.5 text-xs">
          <RotateCw className="h-3.5 w-3.5" />
          Coba Muat Ulang
        </Button>
        <Link href="/home">
          <Button type="button" variant="outline" size="sm" className="gap-1.5 text-xs">
            <Home className="h-3.5 w-3.5" />
            Ke Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
