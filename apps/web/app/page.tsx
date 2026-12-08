import { MenuView } from "@/components/MenuView";
import { serverGet } from "@/lib/server";
import type { MenuSection } from "@/lib/types";

/** Menu is server-rendered (cached 15 s for everyone), so the first screen arrives with dishes in it. */
export default async function Home() {
  const menu = await serverGet<MenuSection[]>("/menu", 15);
  return <MenuView initialMenu={menu} />;
}
