import { NewStoryForm } from "./NewStoryForm";

export default function NewStoryPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <p className="eyebrow">Pipeline</p>
        <h1 className="font-display text-3xl tracking-tight">New story</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Paste the Italian article. After it's saved you'll translate, add images, and submit for review.
        </p>
      </header>
      <NewStoryForm />
    </div>
  );
}
