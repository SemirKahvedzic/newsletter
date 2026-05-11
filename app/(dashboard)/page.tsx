import Link from "next/link";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight, FileText, Image as ImageIcon, Languages } from "lucide-react";
import { formatDate } from "@/lib/utils";

export default async function DashboardHome() {
  const [folderCount, recentFolders] = await Promise.all([
    db.storyFolder.count(),
    db.storyFolder.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { files: { select: { id: true, kind: true, bytes: true } } },
    }),
  ]);

  const totalFiles = recentFolders.reduce((acc, f) => acc + f.files.length, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <header>
        <p className="eyebrow">Editorial Workspace</p>
        <h1 className="font-display text-4xl tracking-tight">Overview</h1>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <Link href="/translate" className="block">
          <Card className="h-full overflow-hidden border-champagne/40 bg-gradient-to-br from-champagne/15 via-champagne/5 to-transparent transition-shadow hover:shadow-md">
            <CardContent className="flex h-full flex-col gap-4 py-6">
              <div className="flex items-start gap-4">
                <div className="rounded-md bg-champagne/30 p-3">
                  <Languages className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="eyebrow">Quick tool</p>
                  <h2 className="font-display text-2xl leading-tight">Translate a document</h2>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Drop Italian .docx → English Word doc with SEO + abstract.
                  </p>
                </div>
              </div>
              <Button size="sm" className="self-start">
                Open <ArrowRight className="ml-2 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        </Link>

        <Link href="/images" className="block">
          <Card className="h-full overflow-hidden border-champagne/40 bg-gradient-to-br from-champagne/15 via-champagne/5 to-transparent transition-shadow hover:shadow-md">
            <CardContent className="flex h-full flex-col gap-4 py-6">
              <div className="flex items-start gap-4">
                <div className="rounded-md bg-champagne/30 p-3">
                  <ImageIcon className="h-5 w-5" strokeWidth={1.5} />
                </div>
                <div>
                  <p className="eyebrow">Quick tool</p>
                  <h2 className="font-display text-2xl leading-tight">Optimise images</h2>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Drop images → smart compression, crop, resize, convert format. Bulk ZIP download.
                  </p>
                </div>
              </div>
              <Button size="sm" className="self-start">
                Open <ArrowRight className="ml-2 h-3 w-3" />
              </Button>
            </CardContent>
          </Card>
        </Link>
      </section>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent story folders</CardTitle>
            <CardDescription>
              {folderCount === 0 ? "No story folders yet." : `${folderCount} total · ${totalFiles} files in latest`}
            </CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/stories">
              Open library <ArrowRight className="ml-2 h-3 w-3" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="divide-y">
          {recentFolders.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Drop a folder on the Stories page to add one.
            </p>
          ) : (
            recentFolders.map((f) => {
              const bytes = f.files.reduce((acc, x) => acc + x.bytes, 0);
              const imgs = f.files.filter((x) => x.kind === "IMAGE").length;
              const docs = f.files.filter((x) => x.kind === "DOCUMENT").length;
              return (
                <Link
                  key={f.id}
                  href={`/stories/${f.id}`}
                  className="-mx-2 flex items-center gap-4 rounded-sm px-2 py-3 hover:bg-secondary/50"
                >
                  <div className="grid aspect-square w-12 place-items-center rounded-sm bg-secondary text-muted-foreground">
                    <FileText className="h-4 w-4" strokeWidth={1.5} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{f.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {docs} doc · {imgs} image{imgs === 1 ? "" : "s"} · {(bytes / 1024 / 1024).toFixed(1)} MB · {formatDate(f.createdAt)}
                    </p>
                  </div>
                </Link>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
