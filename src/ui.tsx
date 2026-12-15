import { h, type ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { X, ChevronDown, Check, type IconNode } from 'lucide'
import type { Lang, Theme } from './data'
import { palettes } from './draw'
import { themeName } from './destinations'
export function Icon({ i, s = 18 }: { i: IconNode; s?: number }) {
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {i.map(([tag, attr]) => h(tag, attr))}
    </svg>
  )
}
export function Button({
  i,
  label,
  action,
  active = false,
  cls = '',
  size = 19,
}: {
  i: IconNode
  label: string
  action: () => void
  active?: boolean
  cls?: string
  size?: number
}) {
  return (
    <button
      type="button"
      class={'icon ' + cls + (active ? ' active' : '')}
      title={label}
      aria-label={label}
      onClick={action}
    >
      <Icon i={i} s={size} />
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
  lang,
}: {
  title: string
  close: () => void
  children: ComponentChildren
  wide?: boolean
  lang: Lang
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      class={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <div class="modalhead">
          <h2>{title}</h2>
          <Button i={X} action={close} label={lang === 'cs' ? 'Zavřít' : 'Close'} />
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function Toggle({
  label,
  active,
  action,
  icon,
  color,
  children,
}: {
  label: string
  active: boolean
  action: () => void
  icon?: IconNode
  color?: string
  children?: ComponentChildren
}) {
  return (
    <button type="button" class="toggle" role="switch" aria-checked={active} onClick={action}>
      {icon && (
        <span class="layericon" style={{ color }}>
          <Icon i={icon} />
        </span>
      )}
      {label}
      {children}
      <span class="toggletrack" />
    </button>
  )
}
export function Select({
  value,
  onChange,
  label,
  icon,
  children,
}: {
  value: string | number
  onChange: (v: string) => void
  label: string
  icon?: IconNode
  children: ComponentChildren
}) {
  return (
    <div class={'select' + (icon ? ' leading' : '')}>
      {icon && <Icon i={icon} />}
      <select value={value} aria-label={label} onChange={(e) => onChange(e.currentTarget.value)}>
        {children}
      </select>
      <Icon i={ChevronDown} s={16} />
    </div>
  )
}
export function Sample({
  theme,
  lang,
  active,
  onClick,
}: {
  theme: Theme
  lang: Lang
  active: boolean
  onClick: () => void
}) {
  const [paper, bldg, grass, forest, water, street, main, edge] = palettes[theme]
  const roads =
    'M-10 48L28 30L42 9L62 -5M0 12L19 17L33 24L52 33L87 41L105 59M14 53L40 41L63 40L104 12M-2 30L39 -3M21 -4L10 19L25 35L29 59M72 -6L55 52M89 -4L89 24L106 39M41 56L50 34L38 17L3 -1M2 57L3 25'
  return (
    <button class={'sample' + (active ? ' chosen' : '')} onClick={onClick} aria-pressed={active}>
      <span>
        <svg viewBox="0 0 100 52" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
          <rect width="100" height="52" fill={bldg} />
          <path d="M3 47L25 36L31 52H0M35 21L42 9L57 0H82L62 30Z" fill={paper} />
          <path d="M0 0H37L18 17L0 23M57 45L83 31L100 52H55" fill={grass} />
          <path d="M83 31L100 18V45L94 45Z" fill={forest} />
          <path d="M30 59C36 27 68 35 65 -9" fill="none" stroke={water} strokeWidth="11" />
          <path d={roads} fill="none" stroke={edge} strokeWidth="3.5" />
          <path d={roads} fill="none" stroke={street} strokeWidth="2.8" />
          <path d="M-5 10L32 23L52 33L104 24" fill="none" stroke={main} strokeWidth="4" />
        </svg>
        {active && (
          <b>
            <Icon i={Check} s={13} />
          </b>
        )}
      </span>
      {themeName(lang, theme)}
    </button>
  )
}
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export const uiText = (l: Lang) => (cs: string, en: string) => (l === 'cs' ? cs : en)
