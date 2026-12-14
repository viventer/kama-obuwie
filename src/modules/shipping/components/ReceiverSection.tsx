import type { ReactNode } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

/** The receiver fields, folded: they come from the order and rarely need a change. */
export default function ReceiverSection({ children }: { children: ReactNode }) {
  return (
    <Accordion
      type="single"
      collapsible
      defaultValue=""
      className="shadow-md bg-background/50 rounded-xs max-w-md px-4"
    >
      <AccordionItem value="optional">
        <AccordionTrigger className="font-medium text-lg hover:cursor-pointer">
          Adres odbiorcy
        </AccordionTrigger>
        <AccordionContent className="mt-2 flex flex-col gap-3 max-w-md">
          {children}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
