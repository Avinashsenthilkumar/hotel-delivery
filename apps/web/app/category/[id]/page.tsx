"use client";
/** One category as a 2-column grid, with Sort / Veg / Price filters (like the reference "Burgers" screen). */
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PageTop } from "@/components/PageTop";
import { DishCard } from "@/components/Dish";
import { BottomNav } from "@/components/BottomNav";
import { Icon } from "@/components/Icon";
import { useHotel } from "@/lib/hotel";
import { useMenu } from "@/lib/useMenu";
import { cx } from "@/lib/format";

type Sort = "popular" | "low" | "high";
const VEG = ["all", "veg", "nonveg"] as const;
type Veg = (typeof VEG)[number];

export default function CategoryPage() {
  const { id } = useParams<{ id: string }>();
  const { menu, category } = useMenu();
  const { hotel } = useHotel();
  const [sort, setSort] = useState<Sort>("popular");
  const [veg, setVeg] = useState<Veg>("all");
  const [max, setMax] = useState<number | null>(null);
  const c = category(id);
  const items = useMemo(() => {
    const list = (c?.items ?? []).filter((d) => (veg === "all" || (veg === "veg") === d.isVeg) && (max == null || d.price <= max));
    if (sort === "low") list.sort((a, b) => a.price - b.price);
    if (sort === "high") list.sort((a, b) => b.price - a.price);
    if (sort === "popular") list.sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller) || Number(b.isAvailable) - Number(a.isAvailable));
    return list;
  }, [c, sort, veg, max]);
  const cycle = <T,>(v: T, all: T[]) => all[(all.indexOf(v) + 1) % all.length];

  return (
    <main className="mx-auto min-h-screen max-w-md bg-white pb-32 lg:max-w-6xl lg:px-4 lg:pt-4">
      <PageTop title={c?.name ?? "Menu"} />
      <div className="rail px-4 pb-3">
        <span className="circle !h-10 !w-10"><Icon name="filter" size={18} /></span>
        <button className={cx("chip !py-2.5 !text-[14px]", sort !== "popular" && "chip-on")} onClick={() => setSort(cycle<Sort>(sort, ["popular", "low", "high"]))}>
          {sort === "popular" ? "Sort" : sort === "low" ? "Price: low → high" : "Price: high → low"} <Icon name="down" size={16} />
        </button>
        <button className={cx("chip !py-2.5 !text-[14px]", veg !== "all" && "chip-on")} onClick={() => setVeg(cycle<Veg>(veg, [...VEG]))}>
          {veg === "all" ? "Veg / Non-veg" : veg === "veg" ? "Veg only" : "Non-veg only"} <Icon name="down" size={16} />
        </button>
        <button className={cx("chip !py-2.5 !text-[14px]", max != null && "chip-on")} onClick={() => setMax(max == null ? 15000 : max === 15000 ? 25000 : null)}>
          {max == null ? "Price" : `Under ₹${max / 100}`} <Icon name="down" size={16} />
        </button>
      </div>
      {!menu && <div className="grid grid-cols-2 gap-3 px-4 lg:grid-cols-4 lg:gap-5">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-52 animate-pulse rounded-3xl bg-line/60" />)}</div>}
      {menu && !items.length && <p className="py-16 text-center text-mute">No dishes match these filters.</p>}
      <div className="grid grid-cols-2 gap-3 px-4 lg:grid-cols-4 lg:gap-5">{items.map((d) => <DishCard key={d.id} dish={d} open={hotel?.open ?? true} sub={hotel?.name} />)}</div>
      <BottomNav />
    </main>
  );
}
