import type { Role } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Props = {
  userLabel: string;
  role: Role;
  signOutAction: () => Promise<void>;
};

/**
 * Signed-in user block at the foot of the nav. Shared by the desktop sidebar
 * and the mobile sheet, which previously carried identical copies.
 */
export function SidebarFooter({ userLabel, role, signOutAction }: Props) {
  return (
    <div className="border-t border-border/[0.14] p-4">
      <p className="truncate text-sm font-medium">{userLabel}</p>
      <div className="mt-2">
        <Badge variant="neutral">{role.toLowerCase()}</Badge>
      </div>
      <form action={signOutAction} className="mt-3">
        <Button
          type="submit"
          variant="ghost"
          size="sm"
          className="w-full justify-start px-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
        >
          Sign out
        </Button>
      </form>
    </div>
  );
}
