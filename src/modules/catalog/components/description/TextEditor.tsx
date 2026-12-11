"use client";

import dynamic from "next/dynamic";
import { useId, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill-new"), {
  loading: () => <p>Loading editor...</p>,
  ssr: false,
});

export default function TextEditor({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const id = useId();
  const toolbarId = `toolbar-${id}`;

  const modules = useMemo(() => ({ toolbar: `#${toolbarId}` }), [toolbarId]);

  const [currentValue, setCurrentValue] = useState(value);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: saves the text when the focus leaves the editor or its toolbar
    <div
      className={cn("h-fit md:w-1/2 md:min-w-1/2 w-full", className)}
      onBlur={() => onChange(currentValue)}
    >
      <div id={toolbarId}>
        <span className="ql-formats">
          <button type="button" className="ql-header" value="1">
            H1
          </button>
          <button type="button" className="ql-header" value="2">
            H2
          </button>
          <button type="button" className="ql-header" value="">
            P
          </button>
        </span>
        <button type="button" className="ql-bold" />
        <button type="button" className="ql-list" value="ordered" />
        <button type="button" className="ql-list" value="bullet" />
      </div>

      <ReactQuill
        theme="snow"
        value={currentValue}
        onChange={setCurrentValue}
        modules={modules}
        className="h-fit w-full min-w-full scrollbar"
      />
    </div>
  );
}
