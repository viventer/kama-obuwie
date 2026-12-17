"use client";

import type { Ref } from "react";
import ReactQuill from "react-quill-new";

/** The editor loaded by `QuillField`: `dynamic` does not pass `ref`, so it comes as a prop. */
export default function LazyQuill({
  editorRef,
  ...props
}: ReactQuill.ReactQuillProps & { editorRef?: Ref<ReactQuill> }) {
  return <ReactQuill ref={editorRef} {...props} />;
}
