import { publicEnv } from "./public-env";
import { isValidUrl } from "./utils";

/** The public address of an image in our storage. A value that already is an address comes back unchanged: documents keep either. */
export function getImageUrl(pathOrUrl: string): string {
  if (isValidUrl(pathOrUrl)) return pathOrUrl;
  return `https://storage.googleapis.com/${publicEnv.firebase.storageBucket}/${encodeURIComponent(pathOrUrl)}`;
}
