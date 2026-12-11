type Money = { amount: number; currency: "PLN" };

type LockerParcel = { template: "small" | "medium" | "large" };

type CourierParcel = {
  dimensions: { length: number; width: number; height: number; unit: "mm" };
  weight: { amount: number; unit: "kg" };
};

/** The body of a new shipment in ShipX: the fields the app sends. */
export type NewInpostShipment = {
  service: "inpost_locker_standard" | "inpost_courier_standard";
  receiver: {
    company_name?: string;
    first_name?: string;
    last_name?: string;
    email: string;
    phone: string;
    /** Only for a courier. */
    address?: {
      street: string;
      building_number: string;
      city: string;
      post_code: string;
      country_code: "PL";
    };
  };
  parcels: (LockerParcel | CourierParcel)[];
  custom_attributes: {
    sending_method: "dispatch_order";
    target_point?: string;
  };
  reference: string;
  insurance: Money;
  cod?: Money;
};

/** The fields of a shipment that the app reads. */
export type InpostShipment = {
  id: number;
  status: string;
  /** Missing until InPost confirms the shipment, and for a moment after. */
  tracking_number?: string | null;
};
