import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getNewsletterWithStories } from "@/lib/services/newsletter.service";
import { NewsletterBuilder } from "./NewsletterBuilder";

type Props = { params: Promise<{ id: string }> };

export default async function NewsletterPage({ params }: Props) {
  const { id } = await params;
  try {
    const newsletter = await getNewsletterWithStories(id);
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <Link href="/newsletters" className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="mr-1 h-3 w-3" /> All newsletters
        </Link>
        <NewsletterBuilder initial={newsletter} />
      </div>
    );
  } catch {
    return notFound();
  }
}
