import { useEffect, useRef, useState } from 'react'

interface InlineEditTitleProps {
  title: string
  onCommit: (newTitle: string) => void
}

export function InlineEditTitle({ title, onCommit }: InlineEditTitleProps) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(title)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const handleCommit = () => {
    setEditing(false)
    if (value.trim() && value !== title) {
      onCommit(value.trim())
    }
  }

  const startEditing = () => {
    setValue(title)
    setEditing(true)
  }

  if (!editing) {
    return (
      <span
        role="button"
        tabIndex={0}
        onClick={startEditing}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            startEditing()
          }
        }}
        style={{ cursor: 'text' }}
      >
        {title}
        <svg
          className="icon icon-sm"
          viewBox="0 0 24 24"
          style={{
            marginLeft: '4px',
            verticalAlign: '-2px',
            color: 'var(--text-tertiary)',
            stroke: 'currentColor',
            fill: 'none',
            strokeWidth: 1.75,
          }}
        >
          <polygon points="14 3 21 10 8 23 1 24 2 17" />
        </svg>
      </span>
    )
  }

  return (
    <input
      ref={inputRef}
      className="field"
      style={{ display: 'inline', width: 'auto', padding: '2px 4px', fontSize: 'inherit' }}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={handleCommit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') handleCommit()
      }}
    />
  )
}
