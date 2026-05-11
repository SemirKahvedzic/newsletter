import Link from "next/link";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { Plus, Mail } from "lucide-react";
import { formatDate } from "@/lib/utils";

export default async function NewslettersPage() {
  const newsletters = await db.newsletter.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      stories: { include: { story: { select: { titleEn: true, titleIt: true } } } },
      createdBy: { select: { name: true, email: true } },
    },
    take: 50,
  });

  return (
    <div className="space-y-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Weekly archive</p>
          <h1 className="font-display text-3xl tracking-tight">Newsletters</h1>
        </div>
        <Button asChild>
          <Link href="/newsletters/new">
            <Plus className="mr-2 h-4 w-4" /> Compose issue
          </Link>
        </Button>
      </header>

      {newsletters.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="No issues yet"
          description="When 5 stories are approved & synced, you can compose a new issue."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {newsletters.map((n) => {
            const openRate = n.recipientCount > 0 ? Math.round((n.openCount / n.recipientCount) * 100) : 0;
            return (
              <Link key={n.id} href={`/newsletters/${n.id}`}>
                <Card className="h-full p-5 transition-shadow hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <p className="eyebrow">Issue №{String(n.issueNumber).padStart(3, "0")}</p>
                    <Badge variant={n.status === "SENT" ? "success" : n.status === "SCHEDULED" ? "warning" : "outline"}>
                      {n.status.toLowerCase()}
                    </Badge>
                  </div>
                  <h3 className="mt-2 font-display text-xl leading-tight">{n.title}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {n.stories.length} stories ·{" "}
                    {n.sentAt ? `sent ${formatDate(n.sentAt)}` : `created ${formatDate(n.createdAt)}`}
                  </p>
                  {n.status === "SENT" ? (
                    <div className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-xs">
                      <Stat label="Sent" value={n.recipientCount} />
                      <Stat label="Opens" value={`${openRate}%`} />
                      <Stat label="Clicks" value={n.clickCount} />
                    </div>
                  ) : null}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="eyebrow text-[9px]">{label}</p>
      <p className="font-display text-base">{value}</p>
    </div>
  );
}
