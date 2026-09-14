import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TonePresetEditor } from "./TonePresetEditor";
import { PageHeader } from "@/components/shared/PageHeader";

export default async function SettingsPage() {
  const tonePresets = await db.tonePreset.findMany({ orderBy: { isDefault: "desc" } });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
      />

      <Tabs defaultValue="tone">
        <TabsList>
          <TabsTrigger value="tone">Tone presets</TabsTrigger>
          <TabsTrigger value="brand">Brand</TabsTrigger>
        </TabsList>

        <TabsContent value="tone">
          <Card>
            <CardHeader>
              <CardTitle>AI tone presets</CardTitle>
              <CardDescription>
                System prompts used as the cached prefix on every Claude call. Edit carefully — these shape the voice across translations, SEO, and abstracts.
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
              <CardDescription>
                Roarington design system — <code>orange-black</code> theme.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="text-muted-foreground">
                These are the live theme tokens, rendered from CSS custom properties in{" "}
                <code>app/globals.css</code> — they follow the design system rather than
                restating it, so they cannot drift.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: "Accent", token: "--accent-brand" },
                  { label: "Accent hover", token: "--accent-brand-hover" },
                  { label: "Background", token: "--background" },
                  { label: "Card", token: "--card" },
                  { label: "Foreground", token: "--foreground" },
                  { label: "Muted", token: "--muted-foreground" },
                ].map((c) => (
                  <div key={c.label} className="flex items-center gap-3 rounded-md border border-border/[0.14] p-3">
                    <div
                      className="h-8 w-8 shrink-0 rounded-sm border border-border/[0.14]"
                      style={{ backgroundColor: `rgb(var(${c.token}))` }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium">{c.label}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">{c.token}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-1 border-t border-border/[0.14] pt-4">
                <p className="font-display text-lg">Season Serif — display</p>
                <p className="font-sans text-sm text-muted-foreground">
                  Season Sans — body. Both self-hosted, variable 300–800.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
