"use client";

import { Check, Plus, TriangleAlert, X } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/useToast";
import type { SizingTable, SizingTableWithId } from "@/modules/catalog/schemas";
import { findSizingTableProblems } from "@/modules/catalog/sizingTables";
import { useCardServices } from "@/modules/drafts/components/card/cardServices";

const ACCURACIES = ["normalna", "zaniżona", "zawyżona"] as const;

type Row = { key: number; size: string; length: string };

const toLength = (text: string) => Number(text.replace(",", "."));

/** The next size and insole after the last row: "31-32" goes to "33-34", the insole grows by half a centimetre. */
function nextRow({ key, size, length }: Row): Row {
  const parts = size.split("-").map(Number);
  const isNumber = size !== "" && parts.every(Number.isFinite);
  return {
    key: key + 1,
    size: isNumber ? parts.map((part) => part + parts.length).join("-") : "",
    length:
      toLength(length) > 0
        ? String(toLength(length) + 0.5).replace(".", ",")
        : "",
  };
}

/**
 * A new sizing table, or a fix of one: saved in the panel and on Allegro in one go. Mounted only while open. After a
 * refusal of Allegro the window stays, and a repeat goes under the same id.
 */
export default function SizingTableDialog({
  table,
  tables,
  initialName = "",
  onSaved,
  onClose,
}: {
  /** Absent: a new one. */
  table?: SizingTableWithId;
  tables: SizingTableWithId[];
  initialName?: string;
  /** The table exists in the panel, also when Allegro refused it. */
  onSaved: (id: string) => void;
  onClose: () => void;
}) {
  const { putSizingTable } = useCardServices();
  const { showToast } = useToast();
  const [id] = useState(() => table?.id ?? crypto.randomUUID());
  const [name, setName] = useState(table?.name ?? initialName);
  const [accuracy, setAccuracy] = useState<SizingTable["sizingAccuracy"]>(
    table?.sizingAccuracy ?? "normalna",
  );
  const [rows, setRows] = useState<Row[]>(
    () =>
      table?.insoleLengths.map(({ size, insoleLength }, key) => ({
        key,
        size,
        length: String(insoleLength).replace(".", ","),
      })) ?? [{ key: 0, size: "", length: "" }],
  );
  const [isSaving, setIsSaving] = useState(false);
  const [refusal, setRefusal] = useState<string>();

  const data: SizingTable = {
    name: name.trim(),
    sizingAccuracy: accuracy,
    insoleLengths: rows.map(({ size, length }) => ({
      size: size.trim(),
      insoleLength: toLength(length),
    })),
  };
  const [problem] = findSizingTableProblems(data, {
    otherNames:
      data.name === table?.name
        ? []
        : tables.filter((other) => other.id !== id).map((other) => other.name),
    keptSizes: table?.insoleLengths.map(({ size }) => size),
  });

  const setRow = (key: number, patch: Partial<Row>) =>
    setRows((before) =>
      before.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );

  const save = async () => {
    setIsSaving(true);
    setRefusal(undefined);
    const result = await putSizingTable({ id, data })
      .catch(() => null)
      .finally(() => setIsSaving(false));
    if (!result)
      return setRefusal("Brak odpowiedzi serwera. Spróbuj ponownie.");
    if (!result.ok) return setRefusal(result.error.message);
    onSaved(id);
    const [warning] = result.data.warnings;
    if (warning) return setRefusal(warning);
    showToast(
      table
        ? `Zapisano tabelę „${data.name}” w panelu i na Allegro.`
        : `Dodano tabelę „${data.name}” i wybrano ją dla tego modelu.`,
      "success",
    );
    onClose();
  };

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isSaving && onClose()}>
      <DialogContent
        className="max-h-[90svh]! overflow-y-auto md:max-w-xl"
        // Typed rows are not lost by a stray click or key.
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {table ? `Tabela „${table.name}”` : "Nowa tabela rozmiarów"}
          </DialogTitle>
          <DialogDescription>
            {table
              ? "Z tabeli mogą korzystać także inne modele. Zmiana obejmie je wszystkie."
              : "Powstanie w panelu i na Allegro."}
          </DialogDescription>
        </DialogHeader>
        {refusal ? (
          <Alert variant="destructive" role="alert">
            <TriangleAlert aria-hidden />
            {refusal}
          </Alert>
        ) : (
          table &&
          !table.allegroId && (
            <Alert>
              <TriangleAlert aria-hidden />
              Allegro nie ma tej tabeli. Sprawdź dane i zapisz, wtedy powstanie.
            </Alert>
          )
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sizing-name">Nazwa tabeli</Label>
          <Input
            id="sizing-name"
            value={name}
            maxLength={32}
            autoComplete="off"
            placeholder="np. Lavora sneakersy 36–41"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span id="sizing-accuracy" className="text-sm font-medium">
            Charakterystyka rozmiarówki
          </span>
          <RadioGroup
            aria-labelledby="sizing-accuracy"
            className="flex flex-wrap gap-4"
            value={accuracy}
            onValueChange={(value) =>
              setAccuracy(value as SizingTable["sizingAccuracy"])
            }
          >
            {ACCURACIES.map((value) => (
              <Label
                key={value}
                className="flex items-center gap-2 font-normal"
              >
                <RadioGroupItem value={value} />
                {value}
              </Label>
            ))}
          </RadioGroup>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left">
              <th className="py-1 font-medium">Rozmiar</th>
              <th className="py-1 font-medium">Długość wkładki (cm)</th>
              <th aria-label="Usuwanie" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.key}>
                <td className="py-1 pr-2">
                  <Input
                    value={row.size}
                    disabled={Boolean(table)}
                    placeholder="np. 36"
                    aria-label={`Rozmiar, wiersz ${index + 1}`}
                    onChange={(event) =>
                      setRow(row.key, { size: event.target.value })
                    }
                  />
                </td>
                <td className="py-1 pr-2">
                  <Input
                    value={row.length}
                    inputMode="decimal"
                    placeholder="np. 23,5"
                    aria-label={`Długość wkładki, wiersz ${index + 1}`}
                    onChange={(event) =>
                      setRow(row.key, { length: event.target.value })
                    }
                  />
                </td>
                <td>
                  {!table && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      disabled={rows.length < 2}
                      aria-label={`Usuń wiersz ${index + 1}`}
                      onClick={() =>
                        setRows((before) =>
                          before.filter((other) => other.key !== row.key),
                        )
                      }
                    >
                      <X aria-hidden />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!table && (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() =>
              setRows((before) => [
                ...before,
                nextRow(before[before.length - 1]),
              ])
            }
          >
            <Plus aria-hidden /> Dodaj rozmiar
          </Button>
        )}
        <DialogFooter className="items-center">
          <span className="grow text-sm text-muted-foreground">{problem}</span>
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            {refusal ? "Zamknij" : "Odrzuć"}
          </Button>
          <Button
            variant="important"
            disabled={isSaving || Boolean(problem)}
            onClick={save}
          >
            {table ? <Check aria-hidden /> : <Plus aria-hidden />}
            {isSaving
              ? "Zapisuję…"
              : refusal
                ? "Ponów"
                : table
                  ? "Zapisz tabelę"
                  : "Dodaj tabelę"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
