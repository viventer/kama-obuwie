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

export const availableProductFeatures = [
  "lekkie",
  "wodoodporne",
  "oddychające",
  "antypoślizgowe",
  "elastyczne",
  "szerokie",
  "wąskie",
  "stabilne",
  "sztywny zapiętek",
  "zdrowotne",
  "z wkładką ortopedyczną",
  "polski producent",
  "miękkie wnętrze",
  "miękka wkładka",
  "ocieplane",
  "ciepłe",
  "na co dzień",
  "eleganckie",
] as const;

export const availableUserRoles = ["UNVERIFIED", "VERIFIED", "ADMIN"];

export const safetyInformation =
  "Produkt przeznaczony jest do użytku zgodnie z jego przeznaczeniem – jako obuwie do chodzenia. Nie stosować w warunkach, do których nie jest przystosowany (np. kontakt z ogniem, ostrymi przedmiotami, substancjami chemicznymi). Użytkowanie w sposób niezgodny z przeznaczeniem może prowadzić do uszkodzeń obuwia lub urazów. Obuwie należy dobierać do rozmiaru stopy oraz rodzaju aktywności, dla której jest przeznaczone. Nie używać uszkodzonego lub nadmiernie zużytego obuwia. Przechowywać w suchym, przewiewnym miejscu, z dala od źródeł ciepła i ognia.";

export const bankAccountData = {
  owner: "ANNA KAMIŃSKA - KAM-A",
  iban: "PL66 1140 2004 0000 3302 8572 0482",
};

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

export const reasonTranslations: Record<string, string> = {
  NONE: "Nie podano",
  MISTAKE: "Pomyłka",
  TRANSPORT: "Uszkodzenie w transporcie",
  DAMAGED: "Uszkodzone",
  NOT_AS_DESCRIBED: "Niezgodne z opisem",
  DONT_LIKE_IT: "Nie pasuje mi",
  OVERDUE_DELIVERY: "Opóźniona dostawa",
  INCOMPLETE: "Niekompletne",
  HIDDEN_FLAW: "Ukryta wada",
  OTHER_FLAW: "Inna wada",
  DIFFERENT: "Inne niż zamówione",
  COUNTERFEIT: "Podróbka",
};

export const returnStatusTranslations: Record<string, string> = {
  CREATED: "Utworzony",
  DISPATCHED: "Wysłany",
  IN_TRANSIT: "W transporcie",
  DELIVERED: "Doręczony",
  FINISHED: "Zakończony",
  FINISHED_APT: "Zakończony APT",
  REJECTED: "Odrzucony",
  COMMISSION_REFUND_CLAIMED: "Żądanie zwrotu prowizji",
  COMMISSION_REFUNDED: "Prowizja zwrócona",
  WAREHOUSE_DELIVERED: "Dostarczony do magazynu",
  WAREHOUSE_VERIFICATION: "Weryfikacja magazynowa",
};

export const orderStatusTranslations: Record<string, string> = {
  UNPAID: "nieopłacone",
  NEW: "opłacone",
  PROCESSING: "w realizacji",
  READY_FOR_SHIPMENT: "gotowe do wysyłki",
  READY_FOR_PICKUP: "gotowe do odbioru",
  SENT: "wysłane",
  PICKED_UP: "odebrane",
  CANCELLED: "anulowane",
  SUSPENDED: "wstrzymane",
  RETURNED: "zwrócone",
};
