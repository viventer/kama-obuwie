/** Sandbox parcel locker names are not stable, so the test takes the first one the sandbox lists. */
export async function firstSandboxLocker(): Promise<string> {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_INPOST_API_BASE_URL}/v1/points?type=parcel_locker&per_page=1`,
    { headers: { Authorization: `Bearer ${process.env.INPOST_API_SHIPX}` } },
  );
  const data = (await response.json()) as { items?: { name?: string }[] };
  const name = data.items?.[0]?.name;
  if (!name) throw new Error("The InPost sandbox listed no parcel locker");
  return name;
}
