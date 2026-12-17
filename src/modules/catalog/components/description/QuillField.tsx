"use client";

import dynamic from "next/dynamic";
import { useCallback, useId, useMemo } from "react";
import type ReactQuillType from "react-quill-new";

import "react-quill-new/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("./LazyQuill"), {
  loading: () => <p>Loading editor...</p>,
  ssr: false,
});

/** Tab leaves the editor instead of writing a tab or indenting a list, which Allegro does not take anyway. */
const NO_TAB_BINDINGS = {
  tab: false,
  "remove tab": false,
  indent: false,
  outdent: false,
};

/**
 * Undo goes back only through the person's own edits. A text set from outside (AI, "Cofnij", an import) starts a new
 * history: undoing over it would put back the old text, or mix the old words into the new one, and save that.
 */
const OWN_HISTORY = { userOnly: true };

/** The toolbar and the editor of a description text, as two siblings. The text is HTML. */
export default function QuillField({
  value,
  onChange,
  className,
  readOnly = false,
  isTabFree = false,
}: {
  value: string;
  /** Also called with the source "api" when Quill rewrites a value it was given. */
  onChange: (value: string, source: string) => void;
  className?: string;
  readOnly?: boolean;
  isTabFree?: boolean;
}) {
  const id = useId();
  const toolbarId = `toolbar-${id}`;

  const modules = useMemo(
    () => ({
      toolbar: `#${toolbarId}`,
      ...(isTabFree
        ? { keyboard: { bindings: NO_TAB_BINDINGS }, history: OWN_HISTORY }
        : {}),
    }),
    [toolbarId, isTabFree],
  );

  const forgetOutsideTexts = useCallback((instance: ReactQuillType | null) => {
    if (!instance) return;
    const editor = instance.getEditor();
    const forget = (_delta: unknown, _old: unknown, source: string) => {
      if (source !== "user") editor.history.clear();
    };
    editor.on("text-change", forget);
    return () => {
      editor.off("text-change", forget);
    };
  }, []);

  return (
    <>
      <div id={toolbarId}>
        <span className="ql-formats">
          <button
            type="button"
            className="ql-header"
            value="1"
            aria-label="Nagłówek 1"
            disabled={readOnly}
          >
            H1
          </button>
          <button
            type="button"
            className="ql-header"
            value="2"
            aria-label="Nagłówek 2"
            disabled={readOnly}
          >
            H2
          </button>
          <button
            type="button"
            className="ql-header"
            value=""
            aria-label="Zwykły akapit"
            disabled={readOnly}
          >
            P
          </button>
        </span>
        <button
          type="button"
          className="ql-bold"
          aria-label="Pogrubienie"
          disabled={readOnly}
        />
        <button
          type="button"
          className="ql-list"
          value="ordered"
          aria-label="Lista numerowana"
          disabled={readOnly}
        />
        <button
          type="button"
          className="ql-list"
          value="bullet"
          aria-label="Lista punktowana"
          disabled={readOnly}
        />
      </div>

      <ReactQuill
        theme="snow"
        value={value}
        onChange={(next, _delta, source) => onChange(next, source)}
        readOnly={readOnly}
        modules={modules}
        className={className}
        editorRef={isTabFree ? forgetOutsideTexts : undefined}
      />
    </>
  );
}
