import { CustomerBankAccountData } from "../schemas";

export default function RefundTransferDetails({
  accountData,
}: {
  accountData: CustomerBankAccountData | undefined;
}) {
  if (!accountData) return <p>Brak numeru konta w zgłoszeniu zwrotu.</p>;

  return (
    <div>
      <p>IBAN: {accountData.iban}</p>
      <p>SWIFT: {accountData.swift}</p>
      <p>Właściciel: {accountData.owner}</p>
      <p>
        {accountData.address.postCode} {accountData.address.city}
      </p>
      <p>{accountData.address.street}</p>
    </div>
  );
}
