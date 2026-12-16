import { ImageIcon, Type } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SECTION_LAYOUTS } from "@/modules/drafts/schemas";
import type { SectionLayout } from "./sections";

const NAMES: Record<string, string> = { image: "zdjęcie", text: "tekst" };

export default function LayoutPicker({
  value,
  onChange,
  disabled,
}: {
  /** "image.text" and so on. An inherited description may have none of the list. */
  value: string;
  onChange(layout: SectionLayout): void;
  disabled: boolean;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      // A second click on the chosen one gives "".
      onValueChange={(layout) => layout && onChange(layout as SectionLayout)}
      disabled={disabled}
      aria-label="Układ sekcji"
    >
      {SECTION_LAYOUTS.map((layout) => {
        const parts = layout.split(".");
        const label = `Układ: ${parts.map((part) => NAMES[part]).join(" i ")}`;
        return (
          <ToggleGroupItem
            key={layout}
            value={layout}
            title={label}
            aria-label={label}
          >
            {parts.map((part, index) => {
              const Icon = part === "image" ? ImageIcon : Type;
              return <Icon key={index} aria-hidden />;
            })}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
