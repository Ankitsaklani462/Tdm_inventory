import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PARTS } from './parts.js';
import { buildXlsx } from './xlsx.js';

const KEY = 'jbm-tdm-inventory-v1';
const byCode = Object.fromEntries(PARTS.map((p) => [p.code, p]));
const num = (v) => Number(v) || 0;
const total = (rows) => rows.reduce((a, r) => a + num(r.pack) * num(r.trolleys), 0);
const newRow = (code) => ({ sr: '', id: Date.now() + '-' + Math.random().toString(36).slice(2), code, pack: '', trolleys: '', location: '', desc: '' });
const clean = (list) => (Array.isArray(list) ? list : []).filter((r) => r && byCode[r.code])
  .map((r) => ({ ...newRow(r.code), ...r }));
const nextSr = (rows) => String(rows.reduce((m, r) => Math.max(m, num(r.sr)), 0) + 1);
// One serial number per part code, shared by all of its packing entries.
const numbered = (rows) => {
  let out = rows;
  for (const code of new Set(rows.filter(has).map((r) => r.code))) {
    const sr = out.find((r) => r.code === code && r.sr)?.sr || nextSr(out);
    out = out.map((r) => r.code === code ? { ...r, sr } : r);
  }
  return out;
};
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const load = () => { try { return numbered(clean(JSON.parse(read(KEY)))); } catch { return []; } };
const today = () => new Date().toLocaleDateString('en-CA');
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

const has = (r) => num(r.pack) || num(r.trolleys) || r.location || r.desc;
const trolleyCount = (rows) => rows.reduce((a, r) => a + num(r.trolleys), 0);
const fmt = (n) => n.toLocaleString('en-IN');
const LINES = ['All', '630T', '1000T'];

function PartPicker({ rows, onPick, onClose }) {
  const [q, setQ] = useState('');
  const [line, setLine] = useState('All');
  const hits = PARTS.filter((p) => (line === 'All' || p.line === line) && `${p.code} ${p.model}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Select part" onClick={(e) => e.stopPropagation()}>
        <div className="sheethead"><h2>Select part</h2><button className="icon" onClick={onClose} aria-label="Close">✕</button></div>
        <input autoFocus type="search" placeholder="Search part code or model" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          {LINES.map((l) => <button key={l} className={line === l ? 'on' : ''} onClick={() => setLine(l)}>{l}</button>)}
        </div>
        <ul>
          {hits.map((p) => {
            const qty = total(rows.filter((r) => r.code === p.code));
            return (
              <li key={p.code}><button className="item" onClick={() => onPick(p.code)}>
                <span><b>{p.code}</b><small>{p.model} · {p.line}</small></span>{qty > 0 && <em>{fmt(qty)}</em>}
              </button></li>
            );
          })}
          {!hits.length && <li className="empty">No matching part</li>}
        </ul>
      </div>
    </div>
  );
}

function App() {
  const [rows, setRows] = useState(load);
  const [code, setCode] = useState('');
  const [picking, setPicking] = useState(false);
  const [msg, setMsg] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(rows)); setFailed(false); } catch { setFailed(true); }
  }, [rows]);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  const part = byCode[code];
  const mine = rows.filter((r) => r.code === code);
  const pick = (c) => { setCode(c); setPicking(false); setRows((all) => all.some((r) => r.code === c) ? all : [...all, newRow(c)]); window.scrollTo({ top: 0 }); };
  const edit = (id, k, v) => setRows((all) => numbered(all.map((r) => r.id === id ? { ...r, [k]: v } : r)));
  const sr = mine.find((r) => r.sr)?.sr || '';
  const setSr = (v) => setRows((all) => all.map((r) => r.code === code ? { ...r, sr: v } : r));
  const remove = (id) => {
    if (!confirm('Delete this entry?')) return;
    setRows((all) => all.filter((r) => r.id !== id));
    if (mine.length === 1) setCode('');
  };
  const used = rows.filter(has);
  const filled = PARTS.map((p) => ({ ...p, rows: used.filter((r) => r.code === p.code) })).filter((p) => p.rows.length);

  const excel = async () => { download(await buildXlsx(PARTS, rows), `TDM-Inventory-${today()}.xlsx`); setMsg('Excel file downloaded'); };
  const backup = () => { download(new Blob([JSON.stringify(rows)], { type: 'application/json' }), `TDM-Backup-${today()}.json`); setMsg('Backup saved to your downloads'); };
  const restore = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const data = numbered(clean(JSON.parse(await file.text())));
      if (!data.length) throw new Error();
      if (rows.length && !confirm('Replace current data with this backup?')) return;
      setRows(data); setCode(''); setMsg('Backup restored');
    } catch { setMsg('This is not a valid backup file'); }
  };
  const text = (r, k, label, placeholder) => (
    <label className="wide">{label}<input value={r[k]} placeholder={placeholder} onChange={(e) => edit(r.id, k, e.target.value)} /></label>
  );
  const number = (r, k, label) => (
    <label>{label}<input inputMode="numeric" value={r[k]} placeholder="0" onChange={(e) => edit(r.id, k, e.target.value.replace(/\D/g, ''))} /></label>
  );

  return (
    <>
      <header>
        <h1>630T &amp; 1000T TDM Inventory</h1>
        <div className="stats">
          <div><b>{filled.length}<i>/{PARTS.length}</i></b><span>Parts</span></div>
          <div><b>{fmt(trolleyCount(used))}</b><span>Trolleys</span></div>
          <div><b>{fmt(total(used))}</b><span>Total qty</span></div>
        </div>
      </header>
      <main>
        {failed && <p className="warn">Data is not being saved on this phone. Download Excel or a backup before closing.</p>}
        <button className="select" onClick={() => setPicking(true)}>
          <span>{part ? <><b>{part.code}</b><small>{part.model} · {part.line}</small></> : <><b>Select part code</b><small>Search by code or model</small></>}</span>
          <span aria-hidden="true">▾</span>
        </button>

        {part && (
          <section className="card">
            {part.open !== null && <div className="plan"><span>Plan opening stock <b>{fmt(part.open)}</b></span><span>Day requirement <b>{fmt(part.req)}</b></span></div>}
            <label className="serial">Sr. No.<input inputMode="numeric" value={sr} placeholder="Auto" onChange={(e) => setSr(e.target.value.replace(/\D/g, ''))} />
              {sr && used.some((o) => o.code !== code && num(o.sr) === num(sr)) && <small className="dup">This serial no. is used by another part</small>}</label>
            {mine.map((r, i) => (
              <div className="row" key={r.id}>
                <div className="rowhead"><b>Entry {i + 1}</b><span>{fmt(num(r.pack))} × {fmt(num(r.trolleys))} = <strong>{fmt(num(r.pack) * num(r.trolleys))}</strong></span><button className="icon danger" onClick={() => remove(r.id)} aria-label="Delete entry">✕</button></div>
                <div className="grid">
                  {number(r, 'pack', 'Packing qty')}
                  {number(r, 'trolleys', 'No. of trolleys')}
                  {text(r, 'location', 'Location', 'e.g. Rack A-1')}
                  {text(r, 'desc', 'Description', 'Optional note')}
                </div>
              </div>
            ))}
            <button className="add" onClick={() => setRows((all) => [...all, { ...newRow(code), sr }])}>+ Add packing quantity</button>
            <div className="total"><span>Total for this part<small>{fmt(trolleyCount(mine))} trolleys</small></span><b>{fmt(total(mine))}</b></div>
          </section>
        )}

        <h2>Saved inventory</h2>
        <section className="card list">
          {!filled.length && <p className="empty">No entries yet. Select a part code to start.</p>}
          {filled.map((p) => (
            <button className="item" key={p.code} onClick={() => pick(p.code)}>
              <span><b>{p.rows[0].sr ? `${p.rows[0].sr}. ` : ''}{p.code}</b><small>{p.model} · {p.line} · {[...new Set(p.rows.map((r) => r.location).filter(Boolean))].join(', ') || 'No location'}</small></span>
              <em>{fmt(total(p.rows))}</em>
            </button>
          ))}
        </section>
      </main>

      <nav>
        {msg && <p role="status">{msg}</p>}
        <button className="primary" onClick={excel}>Download Excel</button>
        <button onClick={backup}>Backup</button>
        <label className="btn">Restore<input type="file" accept=".json,application/json" onChange={restore} hidden /></label>
      </nav>
      {picking && <PartPicker rows={rows} onPick={pick} onClose={() => setPicking(false)} />}
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
