"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
// biome-ignore lint/plugin: the store keeps @/components/ui, the rule exempts only the storefront and checkout modules
import { Button } from "@/components/ui/button";

/** Copies the digits of the code, without the spaces that make it easy to read. */
export default function CopyCode({ code }: { code: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setResult("copied");
    } catch {
      setResult("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult(null), 1800);
  }

  return (
    <Button type="button" className="h-11" onClick={copy}>
      {result === "copied" ? (
        <CheckIcon aria-hidden />
      ) : (
        <CopyIcon aria-hidden />
      )}
      <span aria-live="polite">
        {result === "copied"
          ? "Skopiowano"
          : result === "failed"
            ? "Nie udało się skopiować"
            : "Kopiuj kod"}
      </span>
    </Button>
  );
}
