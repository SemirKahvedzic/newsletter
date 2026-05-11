import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TonePresetEditor } from "./TonePresetEditor";

export default async function SettingsPage() {
  const tonePresets = await db.tonePreset.findMany({ orderBy: { isDefault: "desc" } });
  const subscriberCount = await db.newsletterSubscriber.count({ where: { confirmed: true } });
  const userCount = await db.user.count();

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Configuration</p>
        <h1 className="font-display text-3xl tracking-tight">Settings</h1>
      </header>

      <Tabs defaultValue="tone">
        <TabsList>
          <TabsTrigger value="tone">Tone presets</TabsTrigger>
          <TabsTrigger value="brand">Brand</TabsTrigger>
          <TabsTrigger value="email">Email</TabsTrigger>
        </TabsList>

        <TabsContent value="tone">
          <Card>
            <CardHeader>
              <CardTitle>AI tone presets</CardTitle>
              <CardDescription>
                System prompts used as the cached prefix on every Claude call. Edit carefully — these shape the voice across all generated copy.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TonePresetEditor presets={tonePresets} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="brand">
          <Card>
            <CardHeader>
              <CardTitle>Brand identity</CardTitle>
              <CardDescription>Editorial colour and type tokens.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                Tokens currently live in <code>tailwind.config.ts</code> and <code>emails/tokens.ts</code>. Future enhancement: surface here for non-engineer editing.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: "Ink", value: "#0B0B0C" },
                  { label: "Champagne", value: "#C9A961" },
                  { label: "Porcelain", value: "#F7F4EE" },
                  { label: "Graphite", value: "#2B2B2E" },
                  { label: "Oxblood", value: "#5C1E20" },
                  { label: "Mist", value: "#E6E2D9" },
                ].map((c) => (
                  <div key={c.label} className="flex items-center gap-3 rounded-sm border p-3">
                    <div className="h-8 w-8 rounded-sm border" style={{ backgroundColor: c.value }} />
                    <div>
                      <p className="text-xs font-medium">{c.label}</p>
                      <p className="font-mono text-xs text-muted-foreground">{c.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="email">
          <Card>
            <CardHeader>
              <CardTitle>Email delivery</CardTitle>
              <CardDescription>Resend connection and audience.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <Stat label="Confirmed subscribers" value={subscriberCount} />
              <Stat label="Team members" value={userCount} />
              <Stat label="From address" value={process.env.RESEND_FROM_EMAIL ?? "—"} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-sm border bg-card p-4">
      <p className="eyebrow">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
    </div>
  );
}
