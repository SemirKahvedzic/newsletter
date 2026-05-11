import { db } from "@/lib/db";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/utils";

export default async function LogsPage() {
  const [syncLogs, aiLogs] = await Promise.all([
    db.contentfulSyncLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { story: { select: { titleEn: true, titleIt: true } } },
    }),
    db.aIGeneration.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { story: { select: { titleEn: true, titleIt: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Audit trail</p>
        <h1 className="font-display text-3xl tracking-tight">Logs</h1>
      </header>

      <Tabs defaultValue="contentful">
        <TabsList>
          <TabsTrigger value="contentful">Contentful</TabsTrigger>
          <TabsTrigger value="ai">AI generations</TabsTrigger>
        </TabsList>

        <TabsContent value="contentful">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Story</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {syncLogs.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No Contentful activity yet.</TableCell></TableRow>
                ) : (
                  syncLogs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs text-muted-foreground">{formatDate(l.createdAt, { hour: "2-digit", minute: "2-digit" })}</TableCell>
                      <TableCell className="text-sm">{l.story?.titleEn ?? l.story?.titleIt ?? "—"}</TableCell>
                      <TableCell><Badge variant="outline">{l.entity}</Badge></TableCell>
                      <TableCell><Badge variant="outline">{l.action}</Badge></TableCell>
                      <TableCell>
                        <Badge variant={l.status === "SUCCESS" ? "success" : l.status === "FAILED" ? "destructive" : "warning"}>
                          {l.status.toLowerCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {l.error ?? ""}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="ai">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Story</TableHead>
                  <TableHead>Tokens</TableHead>
                  <TableHead>Cache hit</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {aiLogs.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No AI activity yet.</TableCell></TableRow>
                ) : (
                  aiLogs.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="text-xs text-muted-foreground">{formatDate(l.createdAt, { hour: "2-digit", minute: "2-digit" })}</TableCell>
                      <TableCell><Badge variant="outline">{l.type}</Badge></TableCell>
                      <TableCell className="text-sm">{l.story?.titleEn ?? l.story?.titleIt ?? "—"}</TableCell>
                      <TableCell className="text-xs">
                        {l.promptTokens ?? 0} in / {l.outputTokens ?? 0} out
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {l.cacheReadTokens ?? 0} read
                      </TableCell>
                      <TableCell>
                        <Badge variant={l.status === "SUCCESS" ? "success" : l.status === "FAILED" ? "destructive" : "warning"}>
                          {l.status.toLowerCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{l.durationMs ?? 0}ms</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
