import { useEffect, useRef, useState } from 'react'
import CrmShell from '../components/CrmShell'
import {
  PencilIcon,
  PlusIcon,
  TrashIcon,
  WhiteboardsIcon,
} from '../components/Icons'
import { LeadEditorModal } from '../components/LeadModal'
import { formatCfa } from '../lib/crm-metrics'

const STICKY_COLORS = [
  { label: 'Soleil', value: '#FEF3C7' },
  { label: 'Menthe', value: '#DCFCE7' },
  { label: 'Glacier', value: '#E0F2FE' },
  { label: 'Rose', value: '#FCE7F3' },
  { label: 'Lavande', value: '#EEF2FF' },
]

export default function WhiteboardsPage() {
  const [boards, setBoards] = useState([])
  const [leads, setLeads] = useState([])
  const [counts, setCounts] = useState(null)
  const [activeId, setActiveId] = useState(null)
  const [tool, setTool] = useState('select') // select | draw
  const [selectedItemId, setSelectedItemId] = useState(null)
  const [dragging, setDragging] = useState(null)
  const [drawingPath, setDrawingPath] = useState(null)
  const [leadPickerOpen, setLeadPickerOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const canvasRef = useRef(null)

  async function loadData() {
    const [bRes, lRes] = await Promise.all([fetch('/api/whiteboards'), fetch('/api/leads')])
    if (bRes.ok) {
      const data = await bRes.json()
      setBoards(data.whiteboards || [])
      setCounts(data.counts || null)
      if (!activeId && data.whiteboards?.length) {
        setActiveId(data.whiteboards[0].id)
      }
    }
    if (lRes.ok) setLeads((await lRes.json()).leads || [])
  }

  useEffect(() => {
    loadData()
  }, [])

  const activeBoard = boards.find((b) => b.id === activeId) || boards[0] || null

  function flash(msg) {
    setNotice(msg)
    window.setTimeout(() => setNotice(''), 2400)
  }

  async function persistBoard(updatedBoard) {
    setBoards((prev) => prev.map((b) => (b.id === updatedBoard.id ? updatedBoard : b)))
    const res = await fetch('/api/whiteboards', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: updatedBoard.id,
        title: updatedBoard.title,
        items: updatedBoard.items,
        paths: updatedBoard.paths,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      setCounts(data.counts || null)
    }
  }

  async function handleCreateBoard() {
    const res = await fetch('/api/whiteboards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `Planche créative ${boards.length + 1}`,
        items: [
          {
            id: `s-${Date.now()}`,
            kind: 'sticky',
            x: 80,
            y: 80,
            w: 220,
            color: '#FEF3C7',
            title: 'Nouvelle idée',
            text: 'Double-cliquez ou modifiez directement ce bloc.',
          },
        ],
      }),
    })
    if (res.ok) {
      const data = await res.json()
      setBoards(data.whiteboards || [])
      setCounts(data.counts || null)
      setActiveId(data.board.id)
      flash('Nouveau tableau créé.')
    }
  }

  function addSticky(kind = 'sticky') {
    if (!activeBoard) return
    const offset = (activeBoard.items.length % 5) * 28
    const newItem = {
      id: `item-${Date.now()}`,
      kind,
      x: 100 + offset,
      y: 90 + offset,
      w: kind === 'frame' ? 320 : 220,
      color: kind === 'frame' ? '#EEF2FF' : STICKY_COLORS[activeBoard.items.length % STICKY_COLORS.length].value,
      title: kind === 'frame' ? 'Section collection' : 'Note visuelle',
      text: kind === 'frame' ? 'Regroupez ici vos pièces et priorités.' : 'Ajoutez une note ou une action…',
    }
    const updated = { ...activeBoard, items: [...activeBoard.items, newItem] }
    setSelectedItemId(newItem.id)
    persistBoard(updated)
  }

  function addLeadCard(lead) {
    if (!activeBoard) return
    const offset = (activeBoard.items.length % 5) * 24
    const newItem = {
      id: `lead-${Date.now()}`,
      kind: 'lead',
      lead_id: lead.id,
      x: 140 + offset,
      y: 120 + offset,
      w: 240,
      color: '#FFFFFF',
      title: lead.nom || lead.telephone,
      text: `${lead.produit || 'Article'} · ${formatCfa(lead.montant_potentiel)}`,
    }
    const updated = { ...activeBoard, items: [...activeBoard.items, newItem] }
    setSelectedItemId(newItem.id)
    setLeadPickerOpen(false)
    persistBoard(updated)
  }

  function updateItem(itemId, patch) {
    if (!activeBoard) return
    const updated = {
      ...activeBoard,
      items: activeBoard.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)),
    }
    persistBoard(updated)
  }

  function removeItem(itemId) {
    if (!activeBoard) return
    const updated = {
      ...activeBoard,
      items: activeBoard.items.filter((it) => it.id !== itemId),
    }
    setSelectedItemId(null)
    persistBoard(updated)
  }

  function getCanvasCoords(clientX, clientY) {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return {
      x: Math.max(0, Math.round(clientX - rect.left)),
      y: Math.max(0, Math.round(clientY - rect.top)),
    }
  }

  function handleCanvasPointerDown(e) {
    if (!activeBoard) return
    if (tool === 'draw') {
      const pt = getCanvasCoords(e.clientX, e.clientY)
      setDrawingPath(`M ${pt.x} ${pt.y}`)
      return
    }
    if (e.target === canvasRef.current) {
      setSelectedItemId(null)
    }
  }

  function handleCanvasPointerMove(e) {
    if (tool === 'draw' && drawingPath) {
      const pt = getCanvasCoords(e.clientX, e.clientY)
      setDrawingPath((prev) => `${prev} L ${pt.x} ${pt.y}`)
      return
    }
    if (dragging && activeBoard) {
      const pt = getCanvasCoords(e.clientX, e.clientY)
      const nextX = Math.max(12, pt.x - dragging.offsetX)
      const nextY = Math.max(12, pt.y - dragging.offsetY)
      setBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? {
                ...b,
                items: b.items.map((it) => (it.id === dragging.id ? { ...it, x: nextX, y: nextY } : it)),
              }
            : b
        )
      )
    }
  }

  function handleCanvasPointerUp() {
    if (tool === 'draw' && drawingPath && activeBoard) {
      const updated = {
        ...activeBoard,
        paths: [...(activeBoard.paths || []), { id: `p-${Date.now()}`, d: drawingPath }],
      }
      setDrawingPath(null)
      persistBoard(updated)
      return
    }
    if (dragging && activeBoard) {
      setDragging(null)
      persistBoard(activeBoard)
    }
  }

  return (
    <CrmShell
      active="whiteboards"
      breadcrumb="Tableaux blancs"
      workspaceCounts={counts}
      leads={leads}
      onNewLead={() => setEditorOpen(true)}
    >
      {/* Top Board Switcher Bar */}
      <div className="px-4 md:px-6 min-h-[48px] py-2 liquid-glass-bar flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {boards.map((board) => (
            <button
              key={board.id}
              type="button"
              onClick={() => setActiveId(board.id)}
              className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 accordee-transition ${
                activeBoard?.id === board.id ? 'bg-white/90 text-gray-900 shadow-sm' : 'text-gray-600 hover:bg-white/50'
              }`}
            >
              <WhiteboardsIcon className="w-3.5 h-3.5 text-gray-500" />
              <span>{board.title}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCreateBoard}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white/90 whitespace-nowrap shrink-0 accordee-transition"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Nouveau tableau</span>
        </button>
      </div>

      {/* Interactive Whiteboard Canvas */}
      <div className="flex-1 relative overflow-auto accordee-scroll bg-white/15 min-h-[540px]">
        {/* Floating Liquid Glass Tool Dock */}
        <div className="sticky top-3 left-4 z-20 mx-4 mt-3 inline-flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl liquid-glass-modal">
          <button
            type="button"
            onClick={() => setTool('select')}
            className={`h-8 px-3 rounded-xl text-[12px] font-medium accordee-transition ${
              tool === 'select' ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-white/70'
            }`}
          >
            Déplacer
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('select')
              addSticky('sticky')
            }}
            className="h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white"
          >
            + Note adhésive
          </button>
          <button
            type="button"
            onClick={() => {
              setTool('select')
              addSticky('frame')
            }}
            className="h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white"
          >
            + Cadre
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setLeadPickerOpen((v) => !v)}
              className="h-8 px-3 rounded-xl liquid-glass-pill text-[12px] font-medium text-gray-800 hover:bg-white"
            >
              + Prospect CRM
            </button>
            {leadPickerOpen && (
              <div className="absolute left-0 mt-2 w-60 max-h-60 overflow-y-auto liquid-glass-modal rounded-xl p-1.5 z-30 accordee-scroll">
                {leads.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => addLeadCard(l)}
                    className="w-full px-2.5 py-1.5 rounded-lg text-left text-[12px] hover:bg-white/80 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-gray-900 truncate">{l.nom || l.telephone}</span>
                    <span className="text-[11px] font-mono-num text-gray-500 shrink-0">{formatCfa(l.montant_potentiel)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTool((t) => (t === 'draw' ? 'select' : 'draw'))}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-[12px] font-medium accordee-transition ${
              tool === 'draw' ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-white/70'
            }`}
          >
            <PencilIcon className="w-3.5 h-3.5" />
            <span>Crayon</span>
          </button>
          {(activeBoard?.paths?.length || 0) > 0 && (
            <button
              type="button"
              onClick={() => persistBoard({ ...activeBoard, paths: [] })}
              className="h-8 px-2.5 rounded-xl text-[12px] text-red-600 hover:bg-red-50/80"
            >
              Effacer tracés
            </button>
          )}
        </div>

        {/* Dot Grid Canvas Surface */}
        <div
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          className={`relative min-w-[960px] min-h-[560px] h-full select-none ${
            tool === 'draw' ? 'cursor-crosshair' : 'cursor-default'
          }`}
          style={{
            backgroundImage: 'radial-gradient(rgba(15, 23, 42, 0.14) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        >
          {/* Freehand Drawing Layer */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            {(activeBoard?.paths || []).map((p) => (
              <path key={p.id} d={p.d} fill="none" stroke="#1E293B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {drawingPath && (
              <path d={drawingPath} fill="none" stroke="#2563EB" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>

          {/* Draggable Cards & Sticky Notes */}
          {(activeBoard?.items || []).map((item) => {
            const isSelected = selectedItemId === item.id
            return (
              <div
                key={item.id}
                style={{
                  left: item.x,
                  top: item.y,
                  width: item.w || 220,
                  backgroundColor: item.kind === 'lead' ? 'rgba(255,255,255,0.88)' : item.color,
                }}
                onPointerDown={(e) => {
                  if (tool === 'draw') return
                  e.stopPropagation()
                  setSelectedItemId(item.id)
                  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') {
                    return
                  }
                  const pt = getCanvasCoords(e.clientX, e.clientY)
                  setDragging({ id: item.id, offsetX: pt.x - item.x, offsetY: pt.y - item.y })
                }}
                className={`absolute rounded-2xl p-3.5 shadow-[0_10px_28px_-10px_rgba(15,23,42,0.16)] border transition-shadow ${
                  isSelected ? 'border-gray-900 ring-2 ring-gray-900/10 z-10' : 'border-white/90'
                } ${tool === 'select' ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <input
                    value={item.title}
                    onChange={(e) => updateItem(item.id, { title: e.target.value })}
                    aria-label="Titre du bloc"
                    className="w-full text-[13px] font-semibold text-gray-900 bg-transparent outline-none"
                  />
                  {isSelected && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label="Supprimer le bloc"
                      className="p-1 rounded hover:bg-black/5 text-gray-500 hover:text-red-600 shrink-0"
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={item.kind === 'frame' ? 2 : 3}
                  value={item.text}
                  onChange={(e) => updateItem(item.id, { text: e.target.value })}
                  aria-label="Contenu du bloc"
                  className="w-full text-[12px] text-gray-700 bg-transparent outline-none resize-none leading-relaxed"
                />
                {isSelected && item.kind !== 'lead' && (
                  <div className="flex items-center gap-1.5 pt-1.5 border-t border-black/5">
                    {STICKY_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        aria-label={`Couleur ${c.label}`}
                        onClick={() => updateItem(item.id, { color: c.value })}
                        className="w-4 h-4 rounded-full border border-black/15"
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {notice && (
        <div role="status" className="fixed right-5 bottom-5 z-40 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-[12.5px] shadow-lg">
          {notice}
        </div>
      )}

      <LeadEditorModal open={editorOpen} lead={null} onClose={() => setEditorOpen(false)} onSaved={loadData} />
    </CrmShell>
  )
}
