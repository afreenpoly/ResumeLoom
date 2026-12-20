import * as Dialog from '@radix-ui/react-dialog'
import { X, ChevronUp, ChevronDown, Trash2, Lock, LockOpen } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const target = useRef(document.activeElement)
  return (
    <Dialog.Root
      open
      onOpenChange={(o) => {
        if (!o) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content
          aria-describedby={undefined}
          className={'modal ' + (wide ? 'wide' : '')}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (target.current instanceof HTMLElement && target.current.isConnected)
              target.current.focus()
            else document.querySelector<HTMLElement>('header button')?.focus()
          }}
        >
          <div className="modalHead">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Field({
  name,
  value,
  on,
  hint = '',
  area = false,
  type = 'text',
  error = '',
  disabled = false,
}: {
  name: string
  value: string
  on: (v: string) => void
  hint?: string
  area?: boolean
  type?: string
  error?: string
  disabled?: boolean
}) {
  const props = {
    value,
    maxLength: 3000,
    placeholder: hint,
    disabled,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => on(e.target.value),
  }
  return (
    <label>
      {name}
      {area ? <textarea {...props} /> : <input {...props} type={type} />}
      {error && <small className="error">{error}</small>}
    </label>
  )
}
export function Select({
  name,
  value,
  options,
  on,
}: {
  name: string
  value: string
  options: string[]
  on: (v: string) => void
}) {
  return (
    <label>
      {name}
      <select aria-label={name} value={value} onChange={(e) => on(e.target.value)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
}
export function Move({
  index,
  length,
  move,
  remove,
  locked,
  toggle,
}: {
  index: number
  length: number
  move: (d: number) => void
  remove: () => void
  locked?: boolean
  toggle?: () => void
}) {
  return (
    <div className="row compact">
      {toggle && (
        <button title={locked ? 'Unlock' : 'Lock'} className="icon" onClick={toggle}>
          {locked ? <Lock /> : <LockOpen />}
        </button>
      )}
      <button title="Move up" className="icon" disabled={!index || locked} onClick={() => move(-1)}>
        <ChevronUp />
      </button>
      <button
        title="Move down"
        className="icon"
        disabled={index === length - 1 || locked}
        onClick={() => move(1)}
      >
        <ChevronDown />
      </button>
      <button
        title="Delete"
        className="icon"
        disabled={locked}
        onClick={() => confirm('Remove this item?') && remove()}
      >
        <Trash2 />
      </button>
    </div>
  )
}
