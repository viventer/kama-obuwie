import axios from "axios";
import type { CreateInpostShipmentData } from "@/firebase/schemas/inpost/shipmentsSchemas";

/** Sandbox parcel locker names are not stable, so the test takes the first one the sandbox lists. */
async function firstSandboxLocker(): Promise<string> {
  const { data } = await axios.get<{ items?: { name?: string }[] }>(
    `${process.env.NEXT_PUBLIC_INPOST_API_BASE_URL}/v1/points`,
    {
      headers: { Authorization: `Bearer ${process.env.INPOST_API_SHIPX}` },
      params: { type: "parcel_locker", per_page: 1 },
    },
  );
  const name = data.items?.[0]?.name;
  if (!name) throw new Error("The InPost sandbox listed no parcel locker");
  return name;
}

export async function sandboxLockerShipment(
  reference: string,
): Promise<CreateInpostShipmentData> {
  return {
    receiver: {
      email: "odbiorca.sandbox@example.com",
      phone: "500600701",
      first_name: "Anna",
      last_name: "Testowa",
    },
    parcels: [{ template: "small" }],
    custom_attributes: {
      target_point: await firstSandboxLocker(),
      sending_method: "dispatch_order",
    },
    service: "inpost_locker_standard",
    reference,
  };
}
