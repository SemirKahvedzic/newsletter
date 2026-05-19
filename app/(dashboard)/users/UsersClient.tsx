"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Role } from "@prisma/client";
import { CalendarDays, FolderOpen, Loader2, Mail, Plus, Shield, Trash2, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";
import { formatDistanceToNowStrict } from "date-fns";

type UserRow = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  protected: boolean;
  createdAt: Date;
  lastSeenAt: Date | null;
  invitedBy: { email: string; name: string | null } | null;
  _count: { stories: number; storyFolders: number };
};

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

function UserAvatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("") || name.slice(0, 1).toUpperCase();
  return (
    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-champagne to-amber-700 text-xs font-semibold uppercase text-background">
      {initials}
    </div>
  );
}

function LastSeenCell({ lastSeenAt, isSelf }: { lastSeenAt: Date | null; isSelf: boolean }) {
  if (isSelf) {
    return (
      <span className="inline-flex items-center gap-2 text-xs">
        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
        <span className="text-emerald-700 dark:text-emerald-400">Online now</span>
      </span>
    );
  }
  if (!lastSeenAt) {
    return <span className="text-xs text-muted-foreground">Never</span>;
  }
  const ts = new Date(lastSeenAt).getTime();
  const online = Date.now() - ts < ONLINE_WINDOW_MS;
  if (online) {
    return (
      <span className="inline-flex items-center gap-2 text-xs">
        <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
        <span className="text-emerald-700 dark:text-emerald-400">Online now</span>
      </span>
    );
  }
  return (
    <span
      className="text-xs text-muted-foreground"
      title={new Date(lastSeenAt).toLocaleString()}
    >
      {formatDistanceToNowStrict(new Date(lastSeenAt), { addSuffix: true })}
    </span>
  );
}

type Props = { initialUsers: UserRow[]; currentUserId: string };

export function UsersClient({ initialUsers, currentUserId }: Props) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function deleteUser(u: UserRow) {
    if (u.protected) return;
    if (!confirm(`Remove ${u.email}? Their stories and newsletters will be reassigned to you.`)) return;
    setBusyId(u.id);
    try {
      const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed");
      }
      toast.success(`Removed ${u.email}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  async function changeRole(u: UserRow, role: Role) {
    if (u.protected) return;
    if (u.role === role) return;
    setBusyId(u.id);
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Failed");
      }
      toast.success(`${u.email} is now ${role.toLowerCase()}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <InviteDialog onInvited={() => router.refresh()} />
      </div>

      {/* Mobile + iPad portrait: stack of cards */}
      <div className="space-y-3 md:hidden">
        {initialUsers.map((u) => {
          const isSelf = u.id === currentUserId;
          const isBusy = busyId === u.id;
          const displayName = u.name ?? u.email.split("@")[0];
          return (
            <Card key={u.id} className="overflow-hidden p-4">
              <div className="flex items-start gap-3">
                <UserAvatar name={displayName} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-medium">{displayName}</p>
                    {isSelf ? <Badge variant="outline" className="shrink-0">You</Badge> : null}
                    {u.protected ? (
                      <Badge variant="accent" className="shrink-0" title="Cannot be removed">
                        <Shield className="mr-1 h-3 w-3" /> Protected
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-0.5 break-all text-xs text-muted-foreground">{u.email}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mr-1 shrink-0"
                  disabled={u.protected || isSelf || isBusy}
                  onClick={() => deleteUser(u)}
                  title={u.protected ? "Protected" : isSelf ? "You can't delete yourself" : "Remove"}
                >
                  {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-muted-foreground" />}
                </Button>
              </div>

              <div className="mt-4 border-t pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Role</span>
                  {u.protected ? (
                    <Badge variant="default">{u.role.toLowerCase()}</Badge>
                  ) : (
                    <Select
                      value={u.role}
                      onValueChange={(v) => changeRole(u, v as Role)}
                      disabled={isBusy || isSelf}
                    >
                      <SelectTrigger className="h-8 w-36 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={Role.MANAGER}>Manager</SelectItem>
                        <SelectItem value={Role.ADMIN}>Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <LastSeenCell lastSeenAt={u.lastSeenAt} isSelf={isSelf} />
                </span>
                <span className="inline-flex items-center gap-1.5" title="Joined">
                  <CalendarDays className="h-3 w-3" strokeWidth={1.5} />
                  {formatDate(u.createdAt)}
                </span>
                <span className="inline-flex items-center gap-1.5" title="Story folders">
                  <FolderOpen className="h-3 w-3" strokeWidth={1.5} />
                  {u._count.storyFolders}
                </span>
              </div>

              {u.invitedBy ? (
                <p className="mt-2 inline-flex items-center gap-1.5 break-all text-[11px] text-muted-foreground">
                  <Mail className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                  Invited by {u.invitedBy.email}
                </p>
              ) : null}
            </Card>
          );
        })}
      </div>

      {/* Desktop / iPad landscape: table */}
      <Card className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Last seen</TableHead>
              <TableHead>Invited by</TableHead>
              <TableHead>Activity</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {initialUsers.map((u) => {
              const isSelf = u.id === currentUserId;
              const isBusy = busyId === u.id;
              return (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-medium">{u.name ?? u.email.split("@")[0]}</p>
                          {u.protected ? (
                            <Badge variant="accent" title="Cannot be removed">
                              <Shield className="mr-1 h-3 w-3" /> Protected
                            </Badge>
                          ) : null}
                          {isSelf ? <Badge variant="outline">You</Badge> : null}
                        </div>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {u.protected ? (
                      <Badge variant="default">{u.role.toLowerCase()}</Badge>
                    ) : (
                      <Select
                        value={u.role}
                        onValueChange={(v) => changeRole(u, v as Role)}
                        disabled={isBusy || isSelf}
                      >
                        <SelectTrigger className="h-7 w-32 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={Role.MANAGER}>Manager</SelectItem>
                          <SelectItem value={Role.ADMIN}>Admin</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  </TableCell>
                  <TableCell>
                    <LastSeenCell lastSeenAt={u.lastSeenAt} isSelf={isSelf} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u.invitedBy?.email ?? "—"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u._count.storyFolders} folder{u._count.storyFolders === 1 ? "" : "s"}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatDate(u.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={u.protected || isSelf || isBusy}
                      onClick={() => deleteUser(u)}
                      title={u.protected ? "Protected" : isSelf ? "You can't delete yourself" : "Remove"}
                    >
                      {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

function InviteDialog({ onInvited }: { onInvited: () => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>(Role.MANAGER);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function reset() {
    setEmail("");
    setName("");
    setRole(Role.MANAGER);
    setPassword("");
  }

  function generatePassword() {
    const charset = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
    let result = "";
    const buf = new Uint32Array(14);
    crypto.getRandomValues(buf);
    for (const n of buf) result += charset[n % charset.length];
    setPassword(result + "!1");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          name: name.trim() || undefined,
          role,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Invite failed");
      toast.success(`Invited ${email}`, {
        description: `Share their password securely — it's not shown again.`,
      });
      reset();
      setOpen(false);
      onInvited();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invite failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="mr-2 h-4 w-4" /> Invite user
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a new user</DialogTitle>
          <DialogDescription>
            Set their password here, then share it with them out-of-band. They can change it later.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Email</Label>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@roarington.com" />
          </div>
          <div className="space-y-2">
            <Label>Name (optional)</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={Role.MANAGER}>Manager — full editorial access</SelectItem>
                <SelectItem value={Role.ADMIN}>Admin — also manages users &amp; settings</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Password</Label>
            <div className="flex gap-2">
              <Input
                type="text"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, mixed case + a digit"
              />
              <Button type="button" variant="outline" onClick={generatePassword}>Generate</Button>
            </div>
            <p className="text-xs text-muted-foreground">Stored hashed. You won't be shown this value again.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting || !email || password.length < 8}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Invite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
