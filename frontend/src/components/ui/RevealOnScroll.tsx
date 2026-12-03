import { m, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

export default function RevealOnScroll({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduced = useReducedMotion();
  return <m.div initial={reduced ? false : { opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: .12 }} transition={{ duration: reduced ? 0 : .7, delay: reduced ? 0 : delay, ease: "easeOut" }}>
    {children}
  </m.div>;
}

