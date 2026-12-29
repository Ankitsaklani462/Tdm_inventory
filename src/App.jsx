import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { PARTS } from './parts.js';
import { buildXlsx } from './xlsx.js';

const KEY = 'jbm-tdm-inventory-v1';
const LOGO = 'jbm-tdm-logo';
const byCode = Object.fromEntries(PARTS.map((p) => [p.code, p]));
const num = (v) => Number(v) || 0;
const total = (rows) => rows.reduce((a, r) => a + num(r.pack) * num(r.trolleys), 0);
const newRow = (code) => ({ id: Date.now() + '-' + Math.random().toString(36).slice(2), code, pack: '', trolleys: '', location: '', trolley: '', desc: '' });
const clean = (list) => (Array.isArray(list) ? list : []).filter((r) => r && byCode[r.code])
  .map((r) => ({ ...newRow(r.code), ...r }));
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const load = () => { try { return clean(JSON.parse(read(KEY))); } catch { return []; } };
const today = () => new Date().toLocaleDateString('en-CA');
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function PartPicker({ value, onPick }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const hits = PARTS.filter((p) => `${p.code} ${p.model} ${p.line}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="picker">
      <button className="select" onClick={() => { setOpen(!open); setQ(''); }}>{value || 'Part code chunein'} <span>▾</span></button>
      {open && (
        <div className="menu">
          <input autoFocus placeholder="Search: code / model / 630T" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul>
            {hits.map((p) => (
              <li key={p.code}><button onClick={() => { onPick(p.code); setOpen(false); }}><b>{p.code}</b><small>{p.model} · {p.line}</small></button></li>
            ))}
            {!hits.length && <li className="none">Koi part nahi mila</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

function App() {
  const [rows, setRows] = useState(load);
  const [code, setCode] = useState('');
  const [logo, setLogo] = useState(() => read(LOGO));
  const [msg, setMsg] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(rows)); setFailed(false); } catch { setFailed(true); }
  }, [rows]);

  const part = byCode[code];
  const mine = rows.filter((r) => r.code === code);
  const pick = (c) => { setCode(c); setRows((all) => all.some((r) => r.code === c) ? all : [...all, newRow(c)]); };
  const edit = (id, k, v) => setRows((all) => all.map((r) => r.id === id ? { ...r, [k]: v } : r));
  const remove = (id) => { if (confirm('Yeh row delete karein?')) setRows((all) => all.filter((r) => r.id !== id)); };
  const filled = PARTS.map((p) => ({ ...p, rows: rows.filter((r) => r.code === p.code && (num(r.pack) || num(r.trolleys) || r.location || r.trolley || r.desc)) })).filter((p) => p.rows.length);

  const excel = async () => download(await buildXlsx(PARTS, rows), `TDM-Inventory-${today()}.xlsx`);
  const backup = () => download(new Blob([JSON.stringify(rows)], { type: 'application/json' }), `TDM-Backup-${today()}.json`);
  const restore = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const data = clean(JSON.parse(await file.text()));
      if (!data.length) throw new Error();
      if (rows.length && !confirm('Abhi ka data backup file se badal jayega. Continue?')) return;
      setRows(data); setCode(''); setMsg(`${data.length} rows restore ho gayi`);
    } catch { setMsg('Yeh sahi backup file nahi hai'); }
  };
  const setLogoFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => { setLogo(fr.result); try { localStorage.setItem(LOGO, fr.result); } catch { setMsg('Logo file badi hai, save nahi hui'); } };
    fr.readAsDataURL(file);
  };
  const field = (r, k, label, props) => (
    <label className={k === 'desc' ? 'wide' : ''}>{label}
      <input value={r[k]} onChange={(e) => edit(r.id, k, props?.inputMode ? e.target.value.replace(/\D/g, '') : e.target.value)} {...props} />
    </label>
  );

  return (
    <>
      <header>
        <label className="logo" title="Logo badalne ke liye tap karein">
          {logo ? <img src={logo} alt="JBM logo" /> : <b>JBM</b>}
          <input type="file" accept="image/*" onChange={setLogoFile} hidden />
        </label>
        <h1>630T &amp; 1000T TDM Inventory</h1>
      </header>
      <main>
        {failed && <p className="warn">Phone mein save nahi ho raha. Band karne se pehle Excel ya Backup download karein.</p>}
        <section>
          <PartPicker value={code} onPick={pick} />
          {part && (
            <>
              <div className="info"><span>Model</span><b>{part.model}</b><span>Line</span><b>{part.line}</b>
                {part.open !== null && <><span>Plan sheet: opening / day req.</span><b>{part.open} / {part.req}</b></>}</div>
              {mine.map((r, i) => (
                <div className="row" key={r.id}>
                  <div className="rowhead"><b>Row {i + 1}</b><span>{num(r.pack)} × {num(r.trolleys)} = <strong>{num(r.pack) * num(r.trolleys)}</strong></span><button onClick={() => remove(r.id)} aria-label="Row delete">✕</button></div>
                  <div className="grid">
                    {field(r, 'pack', 'Packing qty', { inputMode: 'numeric' })}
                    {field(r, 'trolleys', 'Kitni trolley', { inputMode: 'numeric' })}
                    {field(r, 'location', 'Location')}
                    {field(r, 'trolley', 'Konsi trolley')}
                    {field(r, 'desc', 'Description')}
                  </div>
                </div>
              ))}
              <button className="add" onClick={() => setRows((all) => [...all, newRow(code)])}>+ Packing row add karein</button>
              <div className="total"><span>Total qty ({mine.reduce((a, r) => a + num(r.trolleys), 0)} trolley)</span><b>{total(mine)}</b></div>
            </>
          )}
        </section>
        <section>
          <h2>Saved inventory ({filled.length} parts)</h2>
          {!filled.length && <p className="none">Abhi koi entry nahi hai. Upar se part code chunein.</p>}
          {filled.map((p) => (
            <button className="saved" key={p.code} onClick={() => { setCode(p.code); window.scrollTo({ top: 0 }); }}>
              <span><b>{p.code}</b><small>{p.model} · {[...new Set(p.rows.map((r) => r.location).filter(Boolean))].join(', ') || 'location nahi'}</small></span><strong>{total(p.rows)}</strong>
            </button>
          ))}
        </section>
        <section className="actions">
          <button className="primary" onClick={excel}>⬇ Excel download</button>
          <button onClick={backup}>💾 Phone mein backup</button>
          <label className="btn">↺ Backup restore<input type="file" accept=".json,application/json" onChange={restore} hidden /></label>
          {msg && <p>{msg}</p>}
        </section>
      </main>
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
