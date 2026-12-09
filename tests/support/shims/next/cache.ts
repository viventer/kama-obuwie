import { requireRequestContext } from "./request-context";

/** Shim `next/cache`: nie unieważnia niczego, tylko zapisuje wywołania w kontekście żądania. */
export function revalidatePath(path: string, type?: "layout" | "page"): void {
  requireRequestContext("revalidatePath()").revalidations.push({
    kind: "path",
    path,
    type,
  });
}

export function revalidateTag(tag: string): void {
  requireRequestContext("revalidateTag()").revalidations.push({
    kind: "tag",
    tag,
  });
}
