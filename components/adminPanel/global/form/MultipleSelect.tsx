import { ChevronDown } from "lucide-react";
import React from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormItem, FormLabel } from "@/components/ui/form";
import { truncateString } from "@/lib/utils";
import { Option } from "./SingleSelect";

interface MultiSelectProps {
  label: string;
  value: string[];
  onChange: (values: string[]) => void;
  availableOptions: Option[];
}

export default function MultipleSelect({
  label,
  value,
  onChange,
  availableOptions,
}: MultiSelectProps) {
  const isSelected = (option: string) => value.includes(option);

  const toggleOption = (option: string) => {
    if (isSelected(option)) {
      onChange(value.filter((v) => v !== option));
    } else {
      onChange([...value, option]);
    }
  };

  const selectedOptions = availableOptions
    .filter((option) => isSelected(option.value))
    .map((option) => option.name);
  const joinedValues =
    selectedOptions.length > 0 ? selectedOptions.join(", ") : "Wybierz";
  const truncatedJoinedValues = truncateString(joinedValues, 42);

  return (
    <FormItem className="w-full">
      <FormLabel>{label}</FormLabel>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="justify-between w-full text-base  bg-transparent border-input focus-visible:border-secondary border hover:bg-primary/15 hover:cursor-pointer font-normal ">
            <p>{truncatedJoinedValues}</p>
            <ChevronDown className="ml-2 h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-md max-h-60 overflow-auto scrollbar">
          {availableOptions.map((option) => (
            <DropdownMenuCheckboxItem
              key={option.value}
              checked={isSelected(option.value)}
              onCheckedChange={() => toggleOption(option.value)}
            >
              {option.name}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </FormItem>
  );
}
