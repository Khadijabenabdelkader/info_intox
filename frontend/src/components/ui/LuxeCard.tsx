import type { ReactNode } from "react";

export default function LuxeCard({ children, hover, className = "" }: { children: ReactNode; hover?: boolean; className?: string }) {
  return <div className={`gallery-card ${className}`} data-hover={hover || undefined}>{children}</div>;
}

