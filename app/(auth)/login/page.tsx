import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { BrandMark } from "@/components/shared/BrandMark";
import { LoginForm } from "./LoginForm";

type Props = { searchParams: Promise<{ error?: string; callbackUrl?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const session = await auth();
  if (session?.user) redirect("/");

  const params = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4">
      <div className="w-full max-w-sm space-y-8 rounded-lg border border-border/[0.14] bg-card p-10 shadow-card">
        <div className="space-y-3 text-center">
          <BrandMark width={150} className="mx-auto" />
          <p className="eyebrow">Editorial</p>
          <p className="text-sm text-muted-foreground">Sign in to the newsletter workspace.</p>
        </div>
        <LoginForm error={params.error} callbackUrl={params.callbackUrl ?? "/"} />
      </div>
    </main>
  );
}
