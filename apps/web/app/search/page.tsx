"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageTop } from "@/components/PageTop";
import { DishCard } from "@/components/Dish";
import { BottomNav } from "@/components/BottomNav";
import { Icon } from "@/components/Icon";
import { useHotel } from "@/lib/hotel";
import { useMenu } from "@/lib/useMenu";

function Search() {
  const { menu } = useMenu();
  const { hotel } = useHotel();
  const [q, setQ] = useState(useSearchParams().get("q") ?? "");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (menu ?? []).flatMap((c) => c.items.map((d) => ({ d, c: c.name })))
      .filter(({ d, c }) => !s || d.name.toLowerCase().includes(s) || c.toLowerCase().includes(s) || (d.description ?? "").toLowerCase().includes(s));
  }, [menu, q]);
  return (
    <main className="mx-auto min-h-screen max-w-md bg-white pb-32 lg:max-w-6xl lg:px-4 lg:pt-4">
      <PageTop title="Search" />
      <label className="mx-4 mb-4 flex items-center gap-2.5 rounded-full border border-line px-5 py-3.5">
        <Icon name="search" className="text-mute" />
        <input autoFocus className="w-full bg-transparent text-[15px] outline-none" placeholder="Biryani, dosa, coffee…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search dishes" />
      </label>
      {menu && !list.length && <p className="py-16 text-center text-mute">No dishes match “{q}”.</p>}
      <div className="grid grid-cols-2 gap-3 px-4 lg:grid-cols-4 lg:gap-5">{list.map(({ d, c }) => <DishCard key={d.id} dish={d} open={hotel?.open ?? true} sub={c} />)}</div>
      <BottomNav />
    </main>
  );
}
export default function SearchPage() { return <Suspense><Search /></Suspense>; }
