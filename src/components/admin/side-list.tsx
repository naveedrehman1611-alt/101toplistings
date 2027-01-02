import Link from 'next/link';

export type SideItem = { href: string; label: string; note?: string; on: boolean };

/** The list beside an editor that covers several places: grouped links, the open one marked. */
export function SideList({ label, groups }: { label: string; groups: [string, SideItem[]][] }) {
  return (
    <nav
      aria-label={label}
      className="flex max-h-64 flex-col gap-4 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-120px)]"
    >
      {groups.map(([group, items]) => (
        <div key={group} className="flex flex-col gap-0.5">
          <div className="px-2.5 pb-1 text-[11px] font-semibold tracking-[.07em] text-[#64748B] uppercase">
            {group}
          </div>
          {items.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              aria-current={it.on ? 'page' : undefined}
              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-[7px] text-[13.5px] font-medium hover:no-underline ${
                it.on ? 'bg-[#062347] text-white' : 'text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <span className="min-w-0">{it.label}</span>
              {it.note ? (
                <span className={`text-xs ${it.on ? 'text-white/80' : 'text-[#64748B]'}`}>
                  {it.note}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
