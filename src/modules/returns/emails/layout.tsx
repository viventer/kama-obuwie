import { Fragment, type ReactNode } from "react";
import OrderEmailLayout, {
  Divider,
} from "@/modules/orders/emails/order/OrderEmailLayout";

/** The frame of the order e-mails with a line between the sections of the body. */
export default function ReturnEmailLayout({
  preview,
  heading,
  description,
  sections,
}: {
  preview: string;
  heading: string;
  description: string;
  sections: ReactNode[];
}) {
  return (
    <OrderEmailLayout
      preview={preview}
      heading={heading}
      description={description}
    >
      {sections.map((section, index) => (
        <Fragment key={index}>
          {index > 0 && <Divider />}
          {section}
        </Fragment>
      ))}
    </OrderEmailLayout>
  );
}
