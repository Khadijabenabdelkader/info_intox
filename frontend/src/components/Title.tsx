import { Children } from "react";
import type { ComponentPropsWithRef } from "react";

type Props = ComponentPropsWithRef<"h1"> & { as?: "h1" | "h2" };

export default function Title({ as: Heading = "h1", children, className, ...props }: Props) {
  const items = Children.toArray(children);
  const last = items.at(-1);
  const match = items.length === 1 && typeof last === "string" ? /^(.*\s)(\S+)$/su.exec(last) : null;
  return (
    <Heading {...props} className={["museum-title", className].filter(Boolean).join(" ")}>
      {match ? <>{match[1]}<em>{match[2]}</em></> : children}
    </Heading>
  );
}

