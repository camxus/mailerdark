"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, Columns3 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ColumnPicker({
  columns,
  selected,
  onToggle,
}: {
  columns: { key: string; label: string }[];
  selected: string[];
  onToggle: (key: string) => void;
}) {
  const count = columns.filter((c) => selected.includes(c.key)).length;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" className="w-full sm:w-auto">
          <Columns3 size={15} /> Columns{count > 0 && ` (${count})`}
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 max-h-80 min-w-48 overflow-y-auto rounded-md border border-line bg-surface p-1 shadow-md"
        >
          <DropdownMenu.Label className="px-2 py-1.5 text-xs text-ink-soft">Custom fields</DropdownMenu.Label>
          {columns.length === 0 && <p className="px-2 py-1.5 text-sm text-ink-soft">No custom fields yet.</p>}
          {columns.map((c) => (
            <DropdownMenu.CheckboxItem
              key={c.key}
              checked={selected.includes(c.key)}
              onCheckedChange={() => onToggle(c.key)}
              // Keep the menu open so several columns can be picked at once.
              onSelect={(e) => e.preventDefault()}
              className="relative flex cursor-pointer select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm text-ink outline-none data-[highlighted]:bg-canvas"
            >
              <DropdownMenu.ItemIndicator className="absolute left-2">
                <Check size={14} />
              </DropdownMenu.ItemIndicator>
              {c.label}
            </DropdownMenu.CheckboxItem>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
