"use client";
import Link from "next/link";
import { PageTop } from "@/components/PageTop";
import { DishCard } from "@/components/Dish";
import { BottomNav } from "@/components/BottomNav";
import { useHotel } from "@/lib/hotel";
import { useMenu } from "@/lib/useMenu";
import { useFavs } from "@/lib/favs";

export default function Favourites() {
  const { dishes, menu } = useMenu();
  const { favs } = useFavs();
  const { hotel } = useHotel();
  const list = dishes.filter((d) => favs.includes(d.id));
  return (
    <main className="mx-auto min-h-screen max-w-md bg-white pb-32 lg:max-w-6xl lg:px-4 lg:pt-4">
      <PageTop title="Saved dishes" />
      {menu && !list.length && <div className="px-8 py-16 text-center"><p className="text-5xl">🤍</p><p className="mt-3 font-bold">Nothing saved yet</p><p className="muted mt-1">Tap the heart on a dish to keep it here.</p><Link href="/" className="btn-black mt-6">Browse the menu</Link></div>}
      <div className="grid grid-cols-2 gap-3 px-4 lg:grid-cols-4 lg:gap-5">{list.map((d) => <DishCard key={d.id} dish={d} open={hotel?.open ?? true} />)}</div>
      <BottomNav />
    </main>
  );
}
