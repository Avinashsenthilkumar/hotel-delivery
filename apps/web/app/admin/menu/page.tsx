"use client";
/** Menu: categories and dishes. Staff can switch "available" (out of stock today); the owner edits everything. */
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { VegMark } from "@/components/Dish";
import { useToast } from "@/components/Toast";
import { useAdmin } from "@/components/admin/AdminShell";
import { api, ApiError, uploadImage } from "@/lib/api";
import { cx, rupee } from "@/lib/format";
import { mediaSrc } from "@/lib/media";

interface Item { id: string; categoryId: string; name: string; description: string | null; price: number; isVeg: boolean; isAvailable: boolean; isBestseller: boolean; imageUrl: string | null; sortOrder: number }
interface Cat { id: string; name: string; sortOrder: number; isActive: boolean; items: Item[] }
type Draft = Partial<Item> & { priceRs?: string };

export default function MenuAdmin() {
  const toast = useToast();
  const { isOwner } = useAdmin();
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [newCat, setNewCat] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const [uploadFor, setUploadFor] = useState<string | null>(null);

  const load = useCallback(() => api<Cat[]>("/admin/menu").then((c) => { setCats(c); setCat((x) => x ?? c[0]?.id ?? null); }).catch(() => setCats([])), []);
  useEffect(() => { load(); }, [load]);

  async function patchItem(id: string, body: Partial<Item>, ok?: string) {
    setCats((cs) => cs && cs.map((c) => ({ ...c, items: c.items.map((i) => (i.id === id ? { ...i, ...body } : i)) })));
    try { await api(`/admin/menu/items/${id}`, { method: "PATCH", body }); if (ok) toast(ok); } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't save"); load(); }
  }
  async function save() {
    if (!edit) return;
    const body = {
      categoryId: edit.categoryId, name: edit.name?.trim(), description: edit.description?.trim() || null,
      price: Math.round(Number(edit.priceRs) * 100), isVeg: !!edit.isVeg, isBestseller: !!edit.isBestseller, isAvailable: edit.isAvailable ?? true,
    };
    try {
      if (edit.id) await api(`/admin/menu/items/${edit.id}`, { method: "PATCH", body });
      else await api("/admin/menu/items", { body });
      toast("Saved"); setEdit(null); load();
    } catch (e) { toast(e instanceof ApiError ? e.message : "Couldn't save"); }
  }
  async function addCat(e: React.FormEvent) {
    e.preventDefault();
    try { const c = await api<Cat>("/admin/menu/categories", { body: { name: newCat.trim() } }); setNewCat(""); setCat(c.id); load(); } catch (er) { toast(er instanceof ApiError ? er.message : "Couldn't add"); }
  }
  async function onFile(f: File | undefined) {
    if (!f || !uploadFor) return;
    toast("Uploading…");
    try { await uploadImage(`/admin/menu/items/${uploadFor}/image`, f); toast("Photo updated"); load(); } catch (e) { toast(e instanceof ApiError ? e.message : "Upload failed"); }
    finally { setUploadFor(null); if (file.current) file.current.value = ""; }
  }

  const current = cats?.find((c) => c.id === cat);
  const s = q.trim().toLowerCase();
  const items = s ? (cats ?? []).flatMap((c) => c.items).filter((i) => i.name.toLowerCase().includes(s)) : current?.items ?? [];

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <aside className="rounded-3xl bg-white p-3">
        {cats?.map((c) => (
          <button key={c.id} onClick={() => { setCat(c.id); setQ(""); }} className={cx("flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[14px] font-semibold", cat === c.id && !s ? "bg-ink text-white" : "hover:bg-paper", !c.isActive && "opacity-50")}>
            <span>{c.name}</span><span className="num text-[12px] opacity-70">{c.items.filter((i) => i.isAvailable).length}/{c.items.length}</span>
          </button>
        ))}
        {isOwner && (
          <form onSubmit={addCat} className="mt-3 flex gap-1.5 border-t border-line pt-3">
            <input className="input py-2 text-[13px]" placeholder="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
            <button className="btn btn-sm" disabled={newCat.trim().length < 2}>+</button>
          </form>
        )}
      </aside>

      <section className="rounded-3xl bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[17px] font-extrabold">{s ? `Search: ${q}` : current?.name}</h2>
          {isOwner && current && !s && (
            <button className="chip" onClick={() => api(`/admin/menu/categories/${current.id}`, { method: "PATCH", body: { isActive: !current.isActive } }).then(load)}>{current.isActive ? "Hide category" : "Show category"}</button>
          )}
          <input className="input ml-auto w-56 py-2" placeholder="Search all dishes" value={q} onChange={(e) => setQ(e.target.value)} />
          {isOwner && <button className="btn btn-sm" onClick={() => setEdit({ categoryId: cat ?? cats?.[0]?.id, isVeg: true, isAvailable: true, priceRs: "" })}>+ Add dish</button>}
        </div>
        <p className="muted mt-1">Switch off <b>Available</b> when a dish runs out — customers see “Not available” within 30 seconds.</p>

        <div className="mt-3 divide-y divide-line">
          {items.map((i) => {
            const img = mediaSrc(i.imageUrl);
            return (
              <div key={i.id} className={cx("flex items-center gap-3 py-3", !i.isAvailable && "opacity-60")}>
                <button className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-paper text-[11px] font-bold text-mute" disabled={!isOwner}
                  onClick={() => { setUploadFor(i.id); file.current?.click(); }} title={isOwner ? "Upload photo" : undefined}>
                  {img ? <Image src={img} alt="" fill sizes="56px" className="object-cover" /> : isOwner ? "+ Photo" : "—"}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[14.5px] font-bold"><VegMark veg={i.isVeg} /> {i.name} {i.isBestseller && <span className="text-[11px] text-coral-ink">★ Bestseller</span>}</p>
                  <p className="muted truncate">{i.description ?? ""}</p>
                </div>
                <span className="num w-20 text-right font-semibold">{rupee(i.price)}</span>
                <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold">
                  <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--brand))]" checked={i.isAvailable} onChange={(e) => patchItem(i.id, { isAvailable: e.target.checked }, e.target.checked ? `${i.name} is back on` : `${i.name} marked not available`)} />
                  Available
                </label>
                {isOwner && <button className="chip" onClick={() => setEdit({ ...i, priceRs: String(i.price / 100) })}>Edit</button>}
              </div>
            );
          })}
          {!items.length && <p className="py-10 text-center text-mute">No dishes here yet.</p>}
        </div>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </section>

      {edit && (
        <div className="fixed inset-0 z-[1500] grid place-items-center bg-ink/40 p-4" onClick={(e) => e.target === e.currentTarget && setEdit(null)}>
          <div className="w-full max-w-md rounded-3xl bg-white p-5">
            <h3 className="text-lg font-extrabold">{edit.id ? "Edit dish" : "Add dish"}</h3>
            <label className="label">Name</label>
            <input className="input" value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={80} />
            <label className="label">Description</label>
            <textarea className="input min-h-[70px]" value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={300} />
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Price (₹)</label><input className="input num" inputMode="decimal" value={edit.priceRs ?? ""} onChange={(e) => setEdit({ ...edit, priceRs: e.target.value.replace(/[^\d.]/g, "") })} /></div>
              <div><label className="label">Category</label>
                <select className="input" value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}>{cats?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setEdit({ ...edit, isVeg: true })} className={cx("chip", edit.isVeg && "border-veg bg-veg/10 text-veg")}><span className="vegmark" /> Veg</button>
              <button type="button" onClick={() => setEdit({ ...edit, isVeg: false })} className={cx("chip", !edit.isVeg && "border-nonveg bg-nonveg/10 text-nonveg")}><span className="vegmark nv" /> Non-veg</button>
              <button type="button" onClick={() => setEdit({ ...edit, isBestseller: !edit.isBestseller })} className={cx("chip", edit.isBestseller && "chip-on")}>★ Bestseller</button>
            </div>
            <div className="mt-5 flex gap-2">
              {edit.id && <button className="btn btn-ghost btn-sm text-coral-ink" onClick={async () => { if (confirm("Delete this dish?")) { await api(`/admin/menu/items/${edit.id}`, { method: "DELETE" }); setEdit(null); load(); } }}>Delete</button>}
              <button className="btn btn-ghost ml-auto btn-sm" onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn btn-sm" disabled={!edit.name || (edit.name?.trim().length ?? 0) < 2 || !(Number(edit.priceRs) >= 1) || !edit.categoryId} onClick={save}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
