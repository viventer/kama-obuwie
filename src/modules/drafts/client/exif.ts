/**
 * The time of the shot from the EXIF data of a JPEG, and nothing else of it. Cameras and phones write "YYYY:MM:DD
 * HH:MM:SS" without a zone, which is then the local time of this computer. Any damage gives null.
 */

const EXIF_IFD = 0x8769;
const DATE_TIME = 0x0132;
const DATE_TIME_ORIGINAL = 0x9003;
const OFFSET_TIME_ORIGINAL = 0x9011;
const ASCII = 2;

export function exifTime(buffer: ArrayBuffer): Date | null {
  try {
    return readTime(new DataView(buffer));
  } catch {
    // Every offset comes from the file, and reading outside of the view throws.
    return null;
  }
}

function readTime(view: DataView): Date | null {
  if (view.getUint16(0) !== 0xffd8) return null;
  // Segments: FF, marker, length (with itself), content. The picture starts at FFDA.
  for (let at = 2; view.getUint8(at) === 0xff; ) {
    const marker = view.getUint8(at + 1);
    if (marker === 0xda) return null;
    const isExif =
      marker === 0xe1 &&
      view.getUint32(at + 4) === 0x45786966 && // "Exif"
      view.getUint16(at + 8) === 0;
    if (isExif) return readTiff(view, at + 10);
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

function readTiff(view: DataView, start: number): Date | null {
  const order = view.getUint16(start);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  const u16 = (at: number) => view.getUint16(start + at, little);
  const u32 = (at: number) => view.getUint32(start + at, little);

  /** Where the 12 bytes of each entry of a directory start, by tag. */
  const directory = (at: number) =>
    new Map(
      Array.from({ length: u16(at) }, (_, index) => {
        const entry = at + 2 + index * 12;
        return [u16(entry), entry] as const;
      }),
    );
  const text = (entry: number | undefined): string => {
    if (entry === undefined || u16(entry + 2) !== ASCII) return "";
    const length = u32(entry + 4);
    const at = length > 4 ? u32(entry + 8) : entry + 8;
    return Array.from({ length }, (_, index) =>
      String.fromCharCode(view.getUint8(start + at + index)),
    ).join("");
  };

  const first = directory(u32(4));
  const pointer = first.get(EXIF_IFD);
  const exif = pointer === undefined ? undefined : directory(u32(pointer + 8));
  return (
    dateOf(
      text(exif?.get(DATE_TIME_ORIGINAL)),
      text(exif?.get(OFFSET_TIME_ORIGINAL)),
    ) ?? dateOf(text(first.get(DATE_TIME)), "")
  );
}

function dateOf(value: string, offset: string): Date | null {
  const parts = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(value);
  if (!parts) return null;
  const [, year, month, day, hour, minute, second] = parts;
  // A camera without a set clock writes zeros.
  if (Number(year) < 1990 || !Number(month) || !Number(day)) return null;
  const zone = /^[+-]\d\d:\d\d/.exec(offset)?.[0] ?? "";
  const date = new Date(
    `${year}-${month}-${day}T${hour}:${minute}:${second}${zone}`,
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

/** EXIF is at the start of the file, so the rest of a large photo is not read. */
const HEAD_BYTES = 256 * 1024;

/** When the photo was taken, else when its file was changed (spec §2, step 3). Never rejects. */
export async function takenAtOf(file: File): Promise<string> {
  const head = await file
    .slice(0, HEAD_BYTES)
    .arrayBuffer()
    .catch(() => null);
  const taken = head && exifTime(head);
  return (taken || new Date(file.lastModified)).toISOString();
}
