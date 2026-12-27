"use client";

import { Dropdown, Label } from "@heroui/react";
import { allCategories, categoryLabel } from "@shared/lib/categories";
import type { Kategori } from "@shared/types/receipt";
import { getCategoryVisuals } from "@/components/category-badge";
import { cn } from "@/lib/utils";

/** Kategori menüsü; `children` menüyü açan düğmedir */
export function KategoriMenusu({ etiket, onSec, children }: { etiket: string; onSec: (k: Kategori) => void; children: React.ReactNode }) {
  return (
    <Dropdown>
      {children}
      <Dropdown.Popover placement="bottom end" className="max-h-80 w-60 overflow-y-auto">
        <Dropdown.Menu aria-label={etiket} onAction={(k) => onSec(String(k) as Kategori)}>
          {allCategories().map((k) => (
            <Dropdown.Item key={k} id={k} textValue={categoryLabel(k)}>
              <span className={cn("size-2 shrink-0 rounded-full", getCategoryVisuals(k).dotColor)} />
              <Label>{categoryLabel(k)}</Label>
            </Dropdown.Item>
          ))}
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
