import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Sparkles, X, ArrowUp, Square, RotateCcw } from 'lucide-react'
import { useStore } from './store.jsx'
import { ask } from './supa.js'
import './Assistant.css'

const IDEAS = [
  'What’s on tomorrow and who’s on it?',
  'Who owes us money, and how overdue is it?',
  'Which crane has earned the most this month?',
  'Any tickets or inspections running out soon?',
  'Which quotes are still waiting on an answer?',
  'How did this month compare with last month?',
]

// Bold, code and record numbers (J-1004 opens the job).
const LINKS = { J: 'job', Q: 'quote' }
function inline(text, k) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\b[JQ]-\d{3,}\b)/g).map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={`${k}-${i}`}>{p.slice(2, -2)}</strong>
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={`${k}-${i}`}>{p.slice(1, -1)}</code>
    const m = /^([JQ])-\d{3,}$/.exec(p)
    if (m) return <a key={`${k}-${i}`} href={`#${LINKS[m[1]]}-${p}`}>{p}</a>
    return <Fragment key={`${k}-${i}`}>{p}</Fragment>
  })
}
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

// The small slice of Markdown the answers use: paragraphs, lists, headings and tables.
function Answer({ text }) {
  const lines = text.split('\n'), out = []
  for (let i = 0; i < lines.length;) {
    const l = lines[i]
    if (!l.trim()) { i++; continue }
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || '') && (lines[i + 1] || '').includes('-')) {
      const head = cells(l), rows = []
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cells(lines[i]))
      out.push(<div className="ai-table" key={i}><table><thead><tr>{head.map((c, j) => <th key={j}>{inline(c, j)}</th>)}</tr></thead>
        <tbody>{rows.map((r, a) => <tr key={a}>{r.map((c, j) => <td key={j}>{inline(c, j)}</td>)}</tr>)}</tbody></table></div>)
      continue
    }
    const h = /^#{1,4}\s+(.*)$/.exec(l)
    if (h) { out.push(<h4 key={i}>{inline(h[1], i)}</h4>); i++; continue }
    const bullet = /^\s*[-*•]\s+/, num = /^\s*\d+[.)]\s+/
    if (bullet.test(l) || num.test(l)) {
      const re = bullet.test(l) ? bullet : num, items = []
      for (; i < lines.length && re.test(lines[i]); i++) items.push(lines[i].replace(re, ''))
      const Tag = re === num ? 'ol' : 'ul'
      out.push(<Tag key={i}>{items.map((t, j) => <li key={j}>{inline(t, j)}</li>)}</Tag>)
      continue
    }
    const para = []
    for (; i < lines.length && lines[i].trim() && !bullet.test(lines[i]) && !num.test(lines[i]) && !/^#{1,4}\s/.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i]); i++) para.push(lines[i])
    out.push(<p key={i}>{para.map((t, j) => <Fragment key={j}>{j ? <br /> : null}{inline(t, j)}</Fragment>)}</p>)
  }
  return out
}

const Chat = createContext(null)
// One conversation shared by the home page section and the floating panel.
export function AskProvider({ children }) {
  const [msgs, setMsgs] = useState([])
  const [busy, setBusy] = useState(false)
  const stop = useRef(null)
  const send = async (q) => {
    const question = (q || '').trim()
    if (!question || busy) return
    const history = [...msgs.filter((m) => !m.failed), { role: 'user', content: question }]
    setMsgs([...history, { role: 'assistant', content: '' }]); setBusy(true)
    const ctl = new AbortController(); stop.current = ctl
    const patch = (fn) => setMsgs((all) => all.map((m, i) => (i === all.length - 1 ? fn(m) : m)))
    try {
      await ask(history.map(({ role, content }) => ({ role, content })), (t) => patch((m) => ({ ...m, content: m.content + t })), ctl.signal)
      patch((m) => (m.content ? m : { ...m, content: 'No answer came back. Try again.', failed: true }))
    } catch (e) {
      if (e.name === 'AbortError') patch((m) => ({ ...m, content: m.content || 'Stopped.', failed: !m.content }))
      else patch((m) => ({ ...m, failed: true, content: e.message === 'not_configured' ? 'The assistant isn’t connected yet. It needs an Anthropic API key added in Supabase (see Settings, Connections).'
        : e.message === 'not_allowed' ? 'Only office logins can use the assistant.' : 'Couldn’t reach the assistant. Check the connection and try again.' }))
    }
    setBusy(false); stop.current = null
  }
  const reset = () => { stop.current?.abort(); setMsgs([]) }
  const value = useMemo(() => ({ msgs, busy, send, reset, halt: () => stop.current?.abort() }), [msgs, busy]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Chat.Provider value={value}>{children}</Chat.Provider>
}

function Thread({ msgs }) {
  return msgs.map((m, i) => (
    <div key={i} className={`ai-msg ${m.role}${m.failed ? ' failed' : ''}`}>
      {m.role === 'user' ? m.content : m.content ? <Answer text={m.content} /> : <span className="ai-dots"><i /><i /><i /></span>}
    </div>
  ))
}
function AskBox({ chat, placeholder, inputRef }) {
  const [text, setText] = useState('')
  const go = () => { if (text.trim() && !chat.busy) { chat.send(text); setText('') } }
  return (
    <form className="ai-form" onSubmit={(e) => { e.preventDefault(); go() }}>
      <textarea ref={inputRef} rows={1} value={text} placeholder={placeholder} aria-label="Your question"
        onChange={(e) => { setText(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px` }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go() } }} />
      {chat.busy ? <button type="button" className="ai-send" onClick={chat.halt} aria-label="Stop"><Square size={14} fill="currentColor" /></button>
        : <button className="ai-send" disabled={!text.trim()} aria-label="Send"><ArrowUp size={18} /></button>}
    </form>
  )
}

// The assistant as the first thing on the home page.
export function AskHome() {
  const s = useStore(), chat = useContext(Chat)
  const scroller = useRef(null)
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight }, [chat.msgs])
  const live = chat.msgs.length > 0
  return (
    <section className={`ai-home${live ? ' live' : ''}`} aria-label="Ask about the business">
      <div className="ai-home-row">
        <div className="ai-home-top">
          <span className="ai-mark"><Sparkles size={18} /></span>
          <div className="grow">
            <h2>Ask anything about the business</h2>
            <p>Answered from your live records.{s.ai === false && <a className="ai-tag" href="#settings" title="It needs an Anthropic API key added in Supabase before it can answer.">Not connected</a>}</p>
          </div>
          {live && <button type="button" className="ai-ic" onClick={chat.reset} title="Start again" aria-label="Start again"><RotateCcw size={16} /></button>}
        </div>
        {live && <div className="ai-home-thread" ref={scroller}><Thread msgs={chat.msgs} /></div>}
        <AskBox chat={chat} placeholder="Ask about jobs, money, crew, cranes…" />
      </div>
      {!live && <div className="ai-chips">{IDEAS.map((q) => <button type="button" key={q} onClick={() => chat.send(q)}>{q}</button>)}</div>}
    </section>
  )
}

export default function Assistant({ fab = true, open, setOpen }) {
  const s = useStore(), chat = useContext(Chat), { msgs } = chat
  const end = useRef(null), box = useRef(null)

  useEffect(() => { if (open) end.current?.scrollIntoView({ block: 'end' }) }, [msgs, open])
  useEffect(() => { if (open) { s.reloadLinks(); if (window.matchMedia('(pointer: fine)').matches) box.current?.focus() } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc)
  }, [open])
  const first = (s.me.name || '').split(' ')[0]

  return (
    <>
      <button className={`ai-fab${open || !fab ? ' hide' : ''}`} onClick={() => setOpen(true)} aria-label="Ask the assistant"><Sparkles size={18} /><span>Ask</span></button>
      {open && <div className="ai-scrim" onClick={() => setOpen(false)} />}
      <section className={`ai-panel${open ? ' open' : ''}`} aria-label="Assistant" aria-hidden={!open} inert={!open}>
        <header className="ai-head">
          <span className="ai-mark"><Sparkles size={16} /></span>
          <div className="grow"><b>Ask Craneworx</b><small>Answers from your live jobs, invoices, crew and fleet</small></div>
          {msgs.length > 0 && <button className="ai-ic" onClick={chat.reset} title="Start again" aria-label="Start again"><RotateCcw size={16} /></button>}
          <button className="ai-ic" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="ai-body">
          {msgs.length === 0 ? (
            <div className="ai-empty">
              <span className="ai-mark big"><Sparkles size={24} /></span>
              <h3>{first ? `G’day ${first}.` : 'G’day.'} What do you want to know?</h3>
              <p>Ask in your own words. It reads the records, it can’t change anything.</p>
              {s.ai === false && <div className="ai-note">Not connected yet. It needs an Anthropic API key added in Supabase before it can answer.</div>}
              <div className="ai-ideas">{IDEAS.map((q) => <button key={q} onClick={() => chat.send(q)}>{q}</button>)}</div>
            </div>
          ) : <Thread msgs={msgs} />}
          <div ref={end} />
        </div>
        <AskBox chat={chat} inputRef={box} placeholder="Ask about jobs, money, crew, cranes…" />
      </section>
    </>
  )
}
