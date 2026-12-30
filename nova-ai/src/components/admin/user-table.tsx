"use client";

import { Ban, Ellipsis, Gauge, Gift, RotateCcw, Shield, ShieldOff, Trash2 } from "lucide-react";
import { useState } from "react";
import { Notice } from "@/components/auth/auth-shell";
import { Button, ConfirmDialog, Dialog, Field, IconButton, Menu } from "@/components/ui";
import { fullDate, money, whole } from "@/lib/format";
import { useAdmin } from "./use-admin";

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  daily_message_limit: number | null;
  created_at: string;
  last_active_at: string | null;
  conversations: number;
  plan: string;
  granted_plan: string | null;
  creations: number;
  owner: boolean;
  requests: number;
  cost: number;
}

export function UserTable({ users, currentUserId, defaultLimit, plans }: { users: AdminUser[]; currentUserId: string; defaultLimit: number; plans: { id: string; name: string }[] }) {
  const { busy, notice, run } = useAdmin();
  const [dialog, setDialog] = useState<{ kind: "limit" | "plan" | "suspend" | "delete" | "promote"; user: AdminUser } | null>(null);
  const [limit, setLimit] = useState("");
  const [granted, setGranted] = useState("");
  const nameOf = (id: string) => plans.find((p) => p.id === id)?.name ?? id;
  const patch = (u: AdminUser, body: Record<string, unknown>, done: string) => run(`/api/admin/users/${u.id}`, "PATCH", body, done);
  const target = dialog?.user;

  return (
    <>
      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
      <div className="overflow-x-auto rounded-2xl border border-line bg-raised">
        <table className="w-full text-[15px]">
          <thead className="text-left text-sm text-ink-2">
            <tr>
              <th className="px-4 py-2.5 font-medium">User</th>
              <th className="px-4 py-2.5 font-medium max-md:hidden">Joined</th>
              <th className="px-4 py-2.5 font-medium max-md:hidden">Last active</th>
              <th className="px-4 py-2.5 text-right font-medium max-md:hidden">Messages</th>
              <th className="px-4 py-2.5 text-right font-medium max-md:hidden">Creations</th>
              <th className="px-4 py-2.5 text-right font-medium whitespace-nowrap">Est. cost</th>
              <th className="w-12">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className="w-full max-w-0 px-4 py-2.5 md:w-auto md:max-w-72">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{u.display_name || u.email}</span>
                    {u.role === "admin" && <span className="rounded-md bg-accent-soft px-1.5 text-[13px] text-accent">{u.owner ? "Owner" : "Admin"}</span>}
                    {u.plan !== "free" && <span className="rounded-md bg-ink/8 px-1.5 text-[13px] text-ink-2">{nameOf(u.plan)}{u.granted_plan && ", given"}</span>}
                    {u.status === "suspended" && <span className="rounded-md bg-ember-soft px-1.5 text-[13px] text-ember">Suspended</span>}
                  </span>
                  <span className="block truncate text-sm text-ink-3">
                    {u.email}
                    {u.daily_message_limit !== null && `, ${whole(u.daily_message_limit)} a day`}
                  </span>
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap text-ink-2 max-md:hidden">{fullDate(u.created_at)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap text-ink-2 max-md:hidden">{fullDate(u.last_active_at)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums max-md:hidden">{whole(u.requests)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums max-md:hidden">{whole(u.creations)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{money(Number(u.cost))}</td>
                <td className="pr-2">
                  <Menu
                    label={`Actions for ${u.email}`}
                    align="end"
                    width={230}
                    trigger={(p) => (
                      <IconButton {...p} label={`Actions for ${u.email}`} disabled={busy}>
                        <Ellipsis size={17} />
                      </IconButton>
                    )}
                    items={[
                      {
                        label: "Set daily limit",
                        icon: <Gauge size={16} />,
                        onSelect: () => {
                          setLimit(u.daily_message_limit?.toString() ?? "");
                          setDialog({ kind: "limit", user: u });
                        },
                      },
                      {
                        label: "Give a plan for free",
                        icon: <Gift size={16} />,
                        onSelect: () => {
                          setGranted(u.granted_plan ?? "");
                          setDialog({ kind: "plan", user: u });
                        },
                      },
                      ...(u.owner ? [] : [u.role === "admin"
                        ? { label: "Remove admin access", icon: <ShieldOff size={16} />, onSelect: () => void patch(u, { role: "user" }, `${u.email} is no longer an administrator.`) }
                        : { label: "Make administrator", icon: <Shield size={16} />, onSelect: () => setDialog({ kind: "promote", user: u }) }]),
                      ...(u.id === currentUserId || u.owner
                        ? []
                        : [
                            u.status === "suspended"
                              ? { label: "Lift suspension", icon: <RotateCcw size={16} />, onSelect: () => void patch(u, { status: "active" }, `${u.email} can use the service again.`) }
                              : { label: "Suspend", icon: <Ban size={16} />, danger: true, onSelect: () => setDialog({ kind: "suspend", user: u }) },
                            { label: "Delete account", icon: <Trash2 size={16} />, danger: true, onSelect: () => setDialog({ kind: "delete", user: u }) },
                          ]),
                    ]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={dialog?.kind === "limit"} onClose={() => setDialog(null)} title="Daily message limit">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const value = limit.trim() === "" ? null : Number(limit);
            setDialog(null);
            await patch(target!, { daily_message_limit: value }, `Limit updated for ${target!.email}.`);
          }}
        >
          <Field label={`Messages per day for ${target?.email}`} hint={`Leave empty to use the site-wide limit of ${whole(defaultLimit)}. Administrators have no daily limit.`}>
            {(p) => <input {...p} type="number" min={0} max={1000000} step={1} className="field" value={limit} onChange={(e) => setLimit(e.target.value)} />}
          </Field>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button type="submit">Save limit</Button>
          </div>
        </form>
      </Dialog>
      <Dialog open={dialog?.kind === "plan"} onClose={() => setDialog(null)} title="Give a plan for free">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setDialog(null);
            await patch(target!, { granted_plan: granted || null }, granted ? `${target!.email} now has ${nameOf(granted)} for free.` : `${target!.email} is back on their own plan.`);
          }}
        >
          <Field label={`Plan for ${target?.email}`} hint="Nothing is charged. A subscription they already pay for isn’t cancelled.">
            {(p) => (
              <select {...p} className="field" value={granted} onChange={(e) => setGranted(e.target.value)}>
                <option value="">Whatever they pay for</option>
                {plans.filter((x) => x.id !== "free").map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Button type="submit" className="mt-5 w-full">
            Save
          </Button>
        </form>
      </Dialog>
      <ConfirmDialog
        open={dialog?.kind === "promote"}
        onClose={() => setDialog(null)}
        title="Make this person an administrator?"
        body={<p>{target?.email} will be able to manage users, models and settings, and see usage and costs.</p>}
        action="Make administrator"
        onConfirm={async () => void (await patch(target!, { role: "admin" }, `${target!.email} is now an administrator.`))}
      />
      <ConfirmDialog
        open={dialog?.kind === "suspend"}
        onClose={() => setDialog(null)}
        title="Suspend this account?"
        body={<p>{target?.email} won’t be able to sign in or send messages until you lift the suspension. Nothing is deleted.</p>}
        action="Suspend account"
        onConfirm={async () => void (await patch(target!, { status: "suspended" }, `${target!.email} is suspended.`))}
      />
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onClose={() => setDialog(null)}
        title="Delete this account?"
        body={<p>{target?.email} and all their chats, files and memories will be deleted for good. Usage totals are kept without their name.</p>}
        action="Delete account"
        typeToConfirm="delete"
        onConfirm={async () => void (await run(`/api/admin/users/${target!.id}`, "DELETE", undefined, `${target!.email} was deleted.`))}
      />
    </>
  );
}
