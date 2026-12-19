import AccessForm from "@/modules/returns/components/store/AccessForm";

/** The first step: the order number with the e-mail, or the e-mail alone. `?problem=session` after a session ended. */
export default async function ReturnAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ problem?: string }>;
}) {
  const { problem } = await searchParams;
  return (
    <div className="max-w-xl">
      <AccessForm sessionEnded={problem === "session"} titleAs="h1" />
    </div>
  );
}
