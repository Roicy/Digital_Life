import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icon'

export function AuthOverlay({ close, title, children }: { close: () => void, title: string, children: ReactNode }) {
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    const origin = document.activeElement
    const first = card.current?.querySelector<HTMLElement>('input') || card.current
    first?.focus()
    return () => { if (origin instanceof HTMLElement) origin.focus() }
  }, [title])
  return <div className="scrim" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <section className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={card}
      onKeyDown={event => {
        if (event.key === 'Escape') close()
        if (event.key !== 'Tab') return
        const items = event.currentTarget.querySelectorAll<HTMLElement>('input,textarea,select,button:not(:disabled)')
        const last = items[items.length - 1]
        if (event.shiftKey && event.target === items[0]) { event.preventDefault(); last.focus() }
        if (!event.shiftKey && event.target === last) { event.preventDefault(); items[0].focus() }
      }}>
      <div className="row"><h2>{title}</h2><button className="icon" aria-label="关闭" onClick={close}><Icon name="close"/></button></div>
      {children}
    </section>
  </div>
}
