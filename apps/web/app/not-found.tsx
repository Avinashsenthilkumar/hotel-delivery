import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-paper p-6 text-center">
      <div>
        <p className="text-6xl">🍽️</p>
        <h1 className="mt-3 text-2xl font-extrabold">This page isn&apos;t on the menu</h1>
        <Link href="/" className="btn btn-sm mt-5">Back to the menu</Link>
      </div>
    </div>
  );
}
