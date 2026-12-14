import { t } from "@lingui/core/macro";
import { ArrowUpIcon, InfoIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "./button";
import { Spinner } from "./spinner";
import { Textarea } from "./textarea";

export function RecordCommentComposer({
  onSubmit,
  pending,
}: {
  onSubmit: (body: string) => Promise<boolean>;
  pending: boolean;
}) {
  const [body, setBody] = useState("");
  const noteId = useId();
  const trimmed = body.trim();
  const submit = async () => {
    if (trimmed === "" || pending) return;
    if (await onSubmit(trimmed)) setBody("");
  };
  const sendLabel = t`Publicar comentário`;
  return (
    <form
      className="flex min-w-0 flex-col rounded-xl border bg-card shadow-xs/5 focus-within:ring-2 focus-within:ring-ring/24"
      data-slot="record-comment-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Textarea
        unstyled
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void submit();
          }
        }}
        aria-label={t`Comentário`}
        aria-describedby={noteId}
        placeholder={t`Escrever um comentário…`}
        maxLength={4000}
        className="min-h-16 w-full resize-none bg-transparent px-4 pt-3 text-sm outline-none placeholder:text-muted-foreground/72"
      />
      <div className="flex items-center justify-between gap-3 px-3 pt-1 pb-2.5">
        <p
          id={noteId}
          className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs"
        >
          <InfoIcon aria-hidden="true" className="size-3.5 shrink-0" />
          {t`Comentários entram na trilha e não alteram o registro.`}
        </p>
        <Button
          type="submit"
          size="icon-sm"
          variant="outline"
          aria-label={sendLabel}
          title={sendLabel}
          disabled={trimmed === "" || pending}
          className="shrink-0 rounded-full"
        >
          {pending ? <Spinner /> : <ArrowUpIcon />}
        </Button>
      </div>
    </form>
  );
}
