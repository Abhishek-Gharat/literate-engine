import { Fragment } from 'react'

function inline(text) {
  const parts = String(text || '').split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g)
  return parts.map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{inline(part.slice(2, -2))}</strong>
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (link) {
      const href = link[2]
      if (/^https?:\/\//i.test(href)) {
        return <a key={index} href={href} target="_blank" rel="noreferrer">{link[1]}</a>
      }
      return <Fragment key={index}>{link[1]}</Fragment>
    }
    return <Fragment key={index}>{part}</Fragment>
  })
}

function cells(line) {
  return line.split('|').map((cell) => cell.trim()).filter((cell, index, all) => !(index === 0 && !cell) && !(index === all.length - 1 && !cell))
}

function isTable(lines) {
  return lines.length >= 2 && lines[0].includes('|') && /^\s*\|?[\s:-]*-[\s|:-]*$/.test(lines[1])
}

export default function MessageRenderer({ content = '' }) {
  const blocks = String(content || '').split(/```/g)
  return (
    <div className="rc-markdown">
      {blocks.map((block, index) => {
        if (index % 2 === 1) {
          const newline = block.indexOf('\n')
          const language = newline >= 0 ? block.slice(0, newline).trim() : ''
          const code = newline >= 0 ? block.slice(newline + 1) : block
          return (
            <pre key={index} data-language={language}>
              <code>{code.replace(/\n$/, '')}</code>
            </pre>
          )
        }
        return block.split(/\n{2,}/).filter(Boolean).map((paragraph, pIndex) => {
          const lines = paragraph.split('\n')
          if (isTable(lines)) {
            const header = cells(lines[0])
            const rows = lines.slice(2).map(cells)
            return (
              <table key={`${index}-${pIndex}`}>
                <thead><tr>{header.map((cell, cellIndex) => <th key={cellIndex}>{inline(cell)}</th>)}</tr></thead>
                <tbody>
                  {rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{inline(cell)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            )
          }
          if (lines.every((line) => /^\s*(?:[-*]|\d+[.)])\s+/.test(line))) {
            const ordered = /^\s*\d+[.)]\s+/.test(lines[0])
            const items = lines.map((line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, ''))
            return ordered
              ? (
                <ol key={`${index}-${pIndex}`}>
                  {items.map((item, lIndex) => <li key={lIndex}>{inline(item)}</li>)}
                </ol>
              )
              : (
                <ul key={`${index}-${pIndex}`}>
                  {items.map((item, lIndex) => <li key={lIndex}>{inline(item)}</li>)}
                </ul>
              )
          }
          if (/^#{1,6}\s/.test(lines[0])) {
            const level = lines[0].match(/^#+/)[0].length
            const Heading = `h${Math.min(6, level + 1)}`
            return <Heading key={`${index}-${pIndex}`}>{inline(lines[0].replace(/^#+\s/, ''))}</Heading>
          }
          return <p key={`${index}-${pIndex}`}>{inline(paragraph)}</p>
        })
      })}
    </div>
  )
}
