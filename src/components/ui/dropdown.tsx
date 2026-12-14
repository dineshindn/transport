import * as DM from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function DropdownMenu({ trigger, items, align = 'end', header }: { trigger: ReactNode; items: (MenuItem | 'separator')[]; align?: 'start' | 'end'; header?: ReactNode }) {
  return (
    <DM.Root>
      <DM.Trigger asChild>{trigger}</DM.Trigger>
      <DM.Portal>
        <DM.Content align={align} sideOffset={4} className="z-50 min-w-[180px] rounded-lg border border-gray-200 bg-white p-1 shadow-lg">
          {header}
          {items.map((it, i) =>
            it === 'separator' ? (
              <DM.Separator key={i} className="my-1 h-px bg-gray-100" />
            ) : (
              <DM.Item
                key={i}
                disabled={it.disabled}
                onSelect={it.onClick}
                className={cn('flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[disabled]:cursor-not-allowed data-[highlighted]:bg-gray-100 data-[disabled]:opacity-50 [&_svg]:size-4', it.danger ? 'text-red-600' : 'text-gray-700')}
              >
                {it.icon}
                {it.label}
              </DM.Item>
            ),
          )}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
