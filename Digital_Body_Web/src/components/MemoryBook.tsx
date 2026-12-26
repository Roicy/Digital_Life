import { useState } from 'react'
import type { MemoAction, MemoData, Memory } from '../types'
import { Icon } from './Icon'

interface Props {
  memories: Memory[]
  initial?: number
  disabled: boolean
  send: (action: MemoAction, data: MemoData) => void
  back: () => void
}

const topics: Record<string, string> = {
  drink: '饮品', food: '美食', color: '颜色', birthday: '生日', pet: '宠物', city: '居住地',
  sport: '运动', song: '音乐', plan: '计划', study: '学习', job: '职业', allergy: '忌口',
  name: '名字', instrument: '乐器', movie: '电影', book: '阅读', coffee: '咖啡',
}
const segmenter = 'Segmenter' in Intl ? new Intl.Segmenter('zh', { granularity: 'word' }) : null

// Use the same topics as retrieval, then fill in less common shared words.
function keywords(memory: Memory) {
  const terms = new Set((memory.topics || []).map(key => topics[key]).filter(Boolean))
  const words = memory.content.toLowerCase().replace(/记住|喜欢|自己|我的|我们|一个|知道|不想|就是|可以|希望/g, ' ')
  if (segmenter) {
    for (const token of segmenter.segment(words)) {
      if (token.isWordLike && token.segment.length > 1) terms.add(token.segment)
    }
  } else {
    for (const word of words.match(/[\u4e00-\u9fffa-z0-9]{2,}/g) || []) terms.add(word)
  }
  return terms
}

function Graph({ data, center, select }: { data: Memory[], center: Memory, select: (id: number) => void }) {
  const terms = keywords(center)
  const adjacent = data.filter(m => m.id !== center.id).map(item => ({
    item, common: [...keywords(item)].filter(term => terms.has(term)),
  })).filter(x => x.common.length).sort((a, b) => b.common.length - a.common.length).slice(0, 4)
  const positions = [[19, 20], [81, 80], [81, 20], [19, 80]]
  return <>
    <div className="map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {adjacent.map((x, i) => <line key={x.item.id} x1="50" y1="50" x2={positions[i][0]} y2={positions[i][1]} vectorEffect="non-scaling-stroke"/>)}
      </svg>
      <span title={center.content}>{center.content}</span>
      {adjacent.map(({ item, common }, i) => <button key={item.id} title={item.content}
        style={{ left: positions[i][0] + '%', top: positions[i][1] + '%' }} onClick={() => select(item.id)}>
        <small>{common[0]}</small><b>{item.content}</b>
      </button>)}
    </div>
    <p className="hint">{adjacent.length ? '按共同主题和词语连线，最多展示 4 条。点节点查看关联记忆。' : '暂时没有相同主题或关键词。选择其他记忆试试。'}</p>
  </>
}

export function MemoryBook({ memories, initial, disabled, send, back }: Props) {
  const [query, search] = useState('')
  const [selected, select] = useState(initial)
  const [graph, showGraph] = useState(false)
  const [action, setAction] = useState<MemoAction>()
  const term = query.trim().toLowerCase()
  const filtered = memories.filter(m => m.content.toLowerCase().includes(term))
  const center = filtered.find(m => m.id === selected) || filtered[0]
  const sorted = center ? [center, ...filtered.filter(m => m !== center)] : []
  function focus(id: number) { select(id); search('') }
  return <div className="library">
    <div className="row">
      <h2>记忆库 <small>{memories.length}</small></h2>
      <button className="icon" onClick={back} aria-label="返回对话"><Icon name="close"/></button>
    </div>
    {!action && <>
      <div className="lookup">
        <label className="search"><Icon name="search" size={17}/><input type="search" value={query} placeholder="搜索记忆" aria-label="搜索记忆" onChange={e => search(e.target.value)}/></label>
        <button className="icon" aria-label="记忆关系图" title="记忆关系图" disabled={!memories.length}
          aria-pressed={graph} onClick={() => showGraph(!graph)}><Icon name="graph"/></button>
        <button disabled={disabled} className="primary" onClick={() => setAction('add_memory')}><Icon name="plus" size={17}/>添加</button>
      </div>
      {graph && center && <Graph center={center} data={memories} select={focus}/>}
      {!sorted.length && <div className="empty"><Icon name="book" size={38}/>
        <h3>{term ? '没有找到匹配的记忆' : '还没记下什么'}</h3>
        <p>{term ? '换个关键词试试。' : '在对话中说“记住…”，或从这里添加。'}</p>
      </div>}
      {sorted.map(m => <div key={m.id} className={'memo' + (center === m && (selected || graph) ? ' selected' : '')}>
        <button className="memoText" onClick={() => { focus(m.id); showGraph(true) }}>
          <small>{m.source === 'chat' ? '来自对话' : '手动添加'} {m.updated_at?.slice(0, 10)}</small>{m.content}
        </button>
        <button className="icon" aria-label="编辑记忆" title="编辑记忆" disabled={disabled}
          onClick={() => { select(m.id); setAction('edit_memory') }}><Icon name="edit" size={17}/></button>
        <button className="icon" aria-label="删除记忆" title="删除记忆" disabled={disabled}
          onClick={() => { select(m.id); setAction('delete_memory') }}><Icon name="trash" size={17}/></button>
      </div>)}
    </>}
    {action && <form onSubmit={event => {
      event.preventDefault()
      const content = String(new FormData(event.currentTarget).get('content') || '').trim()
      if (action === 'delete_memory') send(action, { id: center.id })
      else send(action, action === 'edit_memory' ? { id: center.id, content } : { content })
    }}>
      {action === 'delete_memory' ? <p>删除这条记忆？<br/>{center.content}</p> :
        <label>{action === 'edit_memory' ? '编辑记忆' : '添加记忆'}
          <textarea name="content" autoFocus rows={5} required maxLength={500} defaultValue={action === 'edit_memory' ? center.content : ''}
            placeholder="例如，我喜欢喝冰美式。"/>
        </label>}
      {action !== 'add_memory' && <p className="hint">修改或删除后，直接引用这条记忆的对话也会清除。</p>}
      <div className="actions">
        <button type="button" onClick={() => setAction(undefined)}>取消</button>
        <button className={'primary' + (action === 'delete_memory' ? ' danger' : '')} disabled={disabled}>
          {action === 'delete_memory' ? '确认删除' : '保存记忆'}
        </button>
      </div>
    </form>}
  </div>
}
