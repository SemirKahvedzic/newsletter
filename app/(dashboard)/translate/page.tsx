import { db } from "@/lib/db";
import { TranslateDocClient } from "./TranslateDocClient";

export default async function TranslatePage() {
  const tonePresets = await db.tonePreset.findMany({ orderBy: { isDefault: "desc" } });
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="eyebrow">Quick tool</p>
        <h1 className="font-display text-3xl tracking-tight">Translate a document</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Drop an Italian article (.docx, .txt, or .md). Claude translates it into English
          and produces a clean Word document for download.
        </p>
      </header>
      <TranslateDocClient tonePresets={tonePresets} />
    </div>
  );
}
