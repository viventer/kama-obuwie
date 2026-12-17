"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRunAction } from "@/hooks/useRunAction";
import {
  acceptDemoAction,
  generateDemoAction,
  saveDemoNoteAction,
} from "@/modules/ai/actions";
import {
  type UseAiProposalOptions,
  useAiProposal,
} from "@/modules/ai/hooks/useAiProposal";
import { type DemoField, DemoOutputSchema } from "@/modules/ai/schemas";
import AiProposalBar from "./AiProposalBar";

const AUTOSAVE_MS = 600;

/**
 * The test task: a field with a proposal and its acceptance, and next to it a field that saves itself, to show that
 * generating blocks nothing. The same three parts as in a feature: the bar, a generate action and an accept action.
 */
export default function DemoFields({
  field,
  initial,
}: {
  field: DemoField;
  initial: UseAiProposalOptions["initial"];
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ProposalField
        subjectKey={field.subjectKey}
        text={field.text}
        initial={initial}
      />
      <NoteField note={field.note} />
    </div>
  );
}

function ProposalField({
  subjectKey,
  text: savedText,
  initial,
}: {
  subjectKey: string;
  text: string;
  initial: UseAiProposalOptions["initial"];
}) {
  const [text, setText] = useState(savedText);
  const [accepting, setAccepting] = useState(false);
  const run = useRunAction();
  const proposal = useAiProposal({
    subjectKey,
    initial,
    generate: (fix) => generateDemoAction({ fix }),
  });

  async function accept(n: number, value: string) {
    if (accepting) return;
    setAccepting(true);
    const result = await run(acceptDemoAction({ n, text: value }));
    setAccepting(false);
    if (!result) return;
    setText(value);
    proposal.refresh();
  }

  return (
    <Card className="border">
      <CardHeader>
        <CardTitle>Pole z propozycją AI</CardTitle>
        <CardDescription>
          Zadanie testowe. Akceptacja zapisuje tekst, ręczna zmiana pola nie.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Label htmlFor="demo-text">Tekst</Label>
        <Textarea
          id="demo-text"
          value={text}
          maxLength={300}
          onChange={(event) => setText(event.target.value)}
        />
        <AiProposalBar proposal={proposal} label="Zaproponuj tekst">
          {(version) =>
            proposal.state === "ACCEPTED" ? null : (
              <ProposalDraft
                key={version.n}
                output={version.output}
                accepting={accepting}
                onAccept={(value) => accept(version.n, value)}
              />
            )
          }
        </AiProposalBar>
      </CardContent>
    </Card>
  );
}

/** The proposal of one version and its accept button. The text can be changed first, which the accept action records. */
function ProposalDraft({
  output,
  accepting,
  onAccept,
}: {
  output: unknown;
  accepting: boolean;
  onAccept(text: string): void;
}) {
  const parsed = DemoOutputSchema.safeParse(output);
  const [draft, setDraft] = useState(parsed.success ? parsed.data.text : "");
  if (!parsed.success) {
    return (
      <p className="text-sm text-destructive">
        Wynik nie ma oczekiwanego kształtu.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded-xs border p-3">
      <Textarea
        value={draft}
        maxLength={300}
        aria-label="Propozycja"
        onChange={(event) => setDraft(event.target.value)}
      />
      <div>
        <Button
          type="button"
          size="sm"
          variant="important"
          disabled={draft.trim() === ""}
          // Not `disabled` while it saves: the button would lose the focus before the bar can take it over.
          aria-disabled={accepting || undefined}
          onClick={() => onAccept(draft)}
        >
          <Check aria-hidden />
          Akceptuj
        </Button>
      </div>
    </div>
  );
}

/** Saves itself 0.6 s after the last key. It keeps working while the other field generates. */
function NoteField({ note: savedNote }: { note: string }) {
  const [note, setNote] = useState(savedNote);
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const run = useRunAction();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(savedNote);

  useEffect(() => () => clearTimeout(timer.current), []);

  function change(value: string) {
    setNote(value);
    setStatus("saving");
    latest.current = value;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const result = await run(saveDemoNoteAction({ note: value }));
      // A newer text is already waiting to be saved.
      if (latest.current === value) setStatus(result ? "saved" : "idle");
    }, AUTOSAVE_MS);
  }

  return (
    <Card className="border">
      <CardHeader>
        <CardTitle>Pole z autozapisem</CardTitle>
        <CardDescription>
          Pisz w tym polu w trakcie generowania obok: nic nie jest zablokowane.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Label htmlFor="demo-note">Notatka</Label>
        <Textarea
          id="demo-note"
          value={note}
          maxLength={300}
          onChange={(event) => change(event.target.value)}
        />
        <p
          role="status"
          aria-live="polite"
          className="text-xs text-muted-foreground"
        >
          {status === "saving" && "Zapisuję…"}
          {status === "saved" && "Zapisano."}
        </p>
      </CardContent>
    </Card>
  );
}
