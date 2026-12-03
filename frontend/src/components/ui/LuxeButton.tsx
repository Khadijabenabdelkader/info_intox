import { m, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

type Props = { variant?: "primary" | "ghost" | "quiet"; size?: "sm" | "md" | "lg"; children: ReactNode; onClick?: () => void; disabled?: boolean; icon?: ReactNode; to?: string; type?: "button" | "submit" };
const variants = { primary: "border border-gold bg-gold text-ink hover:bg-gold-light", ghost: "border border-gold text-gold-light hover:shadow-[var(--glow-gold)]", quiet: "text-gold-light hover:underline" };
const sizes = { sm: "px-3 py-2 text-xs", md: "px-5 py-3 text-sm", lg: "px-7 py-4 text-base" };

export default function LuxeButton({ variant = "primary", size = "md", icon, children, onClick, disabled, to, type = "button" }: Props) {
  const reduced = useReducedMotion();
  const style = `museum-button inline-flex items-center justify-center gap-2 font-ui font-medium disabled:opacity-45 ${variants[variant]} ${sizes[size]}`;
  if (to && !disabled) return <Link to={to} onClick={onClick} className={style} data-variant={variant} data-luxe-motion>{icon}{children}</Link>;
  return <m.button type={type} onClick={onClick} disabled={disabled} className={style} data-variant={variant}
    whileHover={reduced || disabled ? undefined : { scale: 1.02 }} whileTap={reduced || disabled ? undefined : { scale: .98 }} transition={{ duration: .25 }}>
    {icon}{children}
  </m.button>;
}

