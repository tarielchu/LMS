"use client";

export default function PrintButton() {
  return <button type="button" className="ghost" onClick={() => window.print()}>ბეჭდვა ან PDF</button>;
}
