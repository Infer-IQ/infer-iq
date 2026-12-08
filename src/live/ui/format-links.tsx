import Link from "next/link";
import { ARENA_SIZES, type ArenaSize } from "../formats";
export function FormatLinks({
  path,
  size,
}: {
  path: string;
  size?: ArenaSize;
}) {
  return (
    <nav aria-label="Battle format" className="format-links">
      {[undefined, ...ARENA_SIZES].map((n) => (
        <Link
          key={n ?? "all"}
          scroll={false}
          href={path + (n ? "?size=" + n : "")}
          aria-current={n === size ? "page" : undefined}
        >
          {n ? n + " agents" : "All formats"}
        </Link>
      ))}
    </nav>
  );
}
