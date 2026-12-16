"use client";

import { useState } from "react";
import QuillField from "@/modules/catalog/components/description/QuillField";

/**
 * The editor of one text. Every change is saved as it is typed. A text that comes from outside, from an import, "Cofnij"
 * or AI, replaces the shown one.
 */
export default function SectionText({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange(value: string): void;
  disabled: boolean;
}) {
  // `seen` is the last text of the draft, `shown` how the editor writes it.
  const [text, setText] = useState({ seen: value, shown: value });

  return (
    <QuillField
      value={text.seen === value ? text.shown : value}
      readOnly={disabled}
      isTabFree
      className="flex min-h-0 flex-1 flex-col [&_.ql-container]:min-h-0! [&_.ql-container]:flex-1 [&_.ql-editor]:max-h-full! [&_.ql-editor]:min-h-0!"
      onChange={(next, source) => {
        // Quill rewriting a text it was given is not a change of the person, so it is not saved.
        if (source !== "user") {
          setText({ seen: value, shown: next });
          return;
        }
        setText({ seen: next, shown: next });
        onChange(next);
      }}
    />
  );
}
