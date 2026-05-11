import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

type Props = { searchParams: Promise<{ error?: string; callbackUrl?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const session = await auth();
  if (session?.user) redirect("/");

  const params = await searchParams;

  return (
    <main className="grid min-h-screen place-items-center bg-porcelain px-4">
      <div className="w-full max-w-sm space-y-8 rounded-md border bg-white p-10 shadow-sm">
        <div className="space-y-2 text-center">
          <p className="eyebrow">Editorial</p>
          <h1 className="font-display text-3xl tracking-tight">Roarington</h1>
          <p className="text-sm text-muted-foreground">Sign in to the newsletter workspace.</p>
        </div>
        <LoginForm error={params.error} callbackUrl={params.callbackUrl ?? "/"} />
      </div>
    </main>
  );
}
