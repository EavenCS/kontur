'use client'
import * as D from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
export const Dialog = D.Root
export const DialogTitle = D.Title
export const DialogClose = D.Close
export function DialogContent({
  children,
  className,
  ...props
}: React.ComponentProps<typeof D.Content>) {
  return (
    <D.Portal>
      <D.Overlay className="shade" />
      <D.Content aria-describedby={undefined} className={cn('dialog', className)} {...props}>
        {children}
        <D.Close aria-label="Schließen" className="x">
          <X size={18} />
        </D.Close>
      </D.Content>
    </D.Portal>
  )
}
