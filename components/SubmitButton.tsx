"use client";

import { useFormStatus } from "react-dom";

export default function SubmitButton({ children, className, confirm: ask, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} type="submit" className={className} disabled={pending || rest.disabled}
      onClick={(e) => { if (ask && !window.confirm(ask)) e.preventDefault(); }}>
      {pending && <span className="spin" aria-hidden />}
      {children}
    </button>
  );
}
