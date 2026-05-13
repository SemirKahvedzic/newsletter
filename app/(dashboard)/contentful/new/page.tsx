import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { cma, cmaScope, CONTENT_TYPE, isContentfulConfigured } from "@/lib/contentful";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { StoryForm, type CategoryOption } from "@/components/contentful/StoryForm";

const DEFAULT_LOCALE = "en-US";

function loc<T>(field: Record<string, T> | undefined): T | undefined {
  if (!field) return undefined;
  return field[DEFAULT_LOCALE] ?? Object.values(field)[0];
}

export default async function NewContentfulStoryPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  if (!isContentfulConfigured()) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="font-display text-3xl tracking-tight">New Story</h1>
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            Contentful is not configured. Set Contentful env vars in <code>.env.local</code>.
          </CardContent>
        </Card>
      </div>
    );
  }

  const client = await cma();
  const scope = await cmaScope();
  const categoriesResp = await client.entry.getMany({
    query: { content_type: CONTENT_TYPE.category, limit: 100, order: "fields.categoryName" },
  });

  const categories: CategoryOption[] = categoriesResp.items.map((c) => {
    const fields = c.fields as Record<string, Record<string, unknown>>;
    const name =
      (loc(fields.categoryName as Record<string, string>) as string | undefined) ||
      (loc(fields.internalName as Record<string, string>) as string | undefined) ||
      c.sys.id;
    return { id: c.sys.id, name };
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/contentful">
          <ArrowLeft className="mr-1 h-3 w-3" /> Back to list
        </Link>
      </Button>

      <header>
        <p className="eyebrow">Contentful</p>
        <h1 className="font-display text-3xl tracking-tight">New Story</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Creates a new <code>article</code> entry and a linked <code>seoInclude</code> entry in the{" "}
          <code>{scope.environmentId}</code> environment.
        </p>
      </header>

      <StoryForm categories={categories} mode="create" />
    </div>
  );
}
