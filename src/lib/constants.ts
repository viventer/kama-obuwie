export const choosingSizeImageFilePath =
  "other/jak_dobrac_rozmiar (1).jpg" as const;

export type SalesChannel = "AL1" | "AL2" | "POS" | "DTC";

export type AllegroSalesChannel = "AL1";

export const salesChannels: SalesChannel[] = [
  "AL1",
  "AL2",
  "POS",
  "DTC",
] as const;

export const allegroSalesChannels: AllegroSalesChannel[] = ["AL1"] as const;

export const companyData = {
  name: 'Anna Kamińska - "KAM-A"',
  street: "ul. Krzęczków 42a",
  postalCode: "32-700",
  city: "Bochnia",
  nip: "8681255945",
  regon: "851796282",
  email: "kontakt@kama-obuwie.pl",
  phone: "+48 664 097 737",
  phoneHref: "tel:+48664097737",
} as const;

export const returnsAddress = {
  name: 'Anna Kamińska - "KAM-A"',
  line1: "pl. Gazaris 10 (Hala Targowa)",
  line2: "box 39",
  postalCode: "32-700",
  city: "Bochnia",
} as const;
