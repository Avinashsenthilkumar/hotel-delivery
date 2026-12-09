"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageTop } from "@/components/PageTop";
import { BottomNav } from "@/components/BottomNav";
import { OtpLogin } from "@/components/OtpLogin";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useHotel } from "@/lib/hotel";
import { tel } from "@/lib/format";
import type { Address } from "@/lib/types";

export default function AccountPage() {
  const { user, ready, signOut } = useSession();
  const { hotel } = useHotel();
  const router = useRouter();
  const toast = useToast();
  const [addrs, setAddrs] = useState<Address[]>([]);
  const [name, setName] = useState("");
  useEffect(() => {
    if (!user) return;
    api<Address[]>("/addresses").then(setAddrs).catch(() => {});
    api<{ name: string | null }>("/auth/me").then((m) => setName(m.name ?? "")).catch(() => {});
  }, [user]);

  if (ready && !user) return <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-2xl lg:pt-4"><PageTop title="Account" /><div className="p-5"><OtpLogin /></div></main>;

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white lg:max-w-2xl lg:pt-4 pb-32">
      <PageTop title="Account" />
      <section className="soft m-3 p-4">
        <p className="num text-[13px] text-mute">+91 {user?.phone}</p>
        <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await api("/auth/me", { method: "PATCH", body: { name } }); toast("Name saved"); }}>
          <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <button className="btn btn-sm" disabled={!name.trim()}>Save</button>
        </form>
      </section>
      <section className="soft m-3 p-4">
        <h2 className="text-[15px] font-extrabold">Saved addresses</h2>
        {!addrs.length && <p className="muted mt-1">No saved addresses yet. Add one at checkout.</p>}
        {addrs.map((a) => (
          <div key={a.id} className="flex items-start justify-between gap-3 border-b border-line py-3 last:border-0">
            <div><b className="text-[14px]">{a.label}</b><p className="muted">{a.house}, {a.area}</p></div>
            <button className="text-[13px] font-bold text-coral-ink" onClick={async () => { await api(`/addresses/${a.id}`, { method: "DELETE" }); setAddrs((l) => l.filter((x) => x.id !== a.id)); }}>Delete</button>
          </div>
        ))}
      </section>
      <section className="soft m-3 divide-y divide-line px-4 py-1">
        <Link href="/orders" className="block py-3.5 font-semibold">🧾 My orders</Link>
        {hotel?.phone && <a href={tel(hotel.phone)} className="block py-3.5 font-semibold">📞 Call {hotel.name}</a>}
        {user?.role === "DELIVERY" && <Link href="/delivery" className="block py-3.5 font-semibold">🛵 Delivery app</Link>}
        {(user?.role === "ADMIN" || user?.role === "STAFF") && <Link href="/admin" className="block py-3.5 font-semibold">📊 Admin dashboard</Link>}
      </section>
      <div className="px-3"><button className="btn-black" onClick={async () => { await signOut(); router.replace("/"); }}>Log out</button></div>
      <BottomNav />
    </main>
  );
}
