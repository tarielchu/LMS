"use client";

import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void> };

// Registers the service worker and offers "install app" where the browser supports it.
export default function PwaRegister({ user }: { user: string | null }) {
  const [evt, setEvt] = useState<BIP | null>(null);
  // pages kept for offline reading belong to one person: forget them on sign-out or when someone else signs in
  useEffect(() => {
    if (localStorage.getItem("pwa-user") === (user ?? "")) return;
    if ("caches" in window) void caches.delete("emofa-pages");
    localStorage.setItem("pwa-user", user ?? "");
  }, [user]);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const h = (e: Event) => { e.preventDefault(); if (!localStorage.getItem("pwa-dismissed")) setEvt(e as BIP); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (!evt) return null;
  return (
    <div className="install" role="dialog" aria-label="აპის დაყენება">
      <span>📱 დააყენე Emofa LMS ტელეფონზე, როგორც აპი</span>
      <div className="row" style={{ gap: 6 }}>
        <button className="sm" onClick={async () => { await evt.prompt(); setEvt(null); }}>დაყენება</button>
        <button className="sm ghost" onClick={() => { localStorage.setItem("pwa-dismissed", "1"); setEvt(null); }}>არა</button>
      </div>
    </div>
  );
}
