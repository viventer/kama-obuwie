"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import QuillField from "./QuillField";

export default function TextEditor({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [currentValue, setCurrentValue] = useState(value);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: saves the text when the focus leaves the editor or its toolbar
    <div
      className={cn("h-fit md:w-1/2 md:min-w-1/2 w-full", className)}
      onBlur={() => onChange(currentValue)}
    >
      <QuillField
        value={currentValue}
        onChange={setCurrentValue}
        className="h-fit w-full min-w-full scrollbar"
      />
    </div>
  );
}
