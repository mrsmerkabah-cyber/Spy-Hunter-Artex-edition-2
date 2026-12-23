import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, RotateCcw, X } from 'lucide-react';
import { DYSON_ART_SRC } from '../game/config';
import { encodeCodexFrame } from '../game/codex';

interface SecretDossierProps {
  score: number;
  kills: number;
  onPlayAgain: () => void;
  onPlayFloor0: () => void;
  onClose: () => void;
}

export function SecretDossier({
  score,
  kills,
  onPlayAgain,
  onPlayFloor0,
  onClose,
}: SecretDossierProps) {
  const [codexInput, setCodexInput] = useState('QUANTUM');
  const [imgFailed, setImgFailed] = useState(false);
  const [showEmbed, setShowEmbed] = useState(false);

  const frame = useMemo(() => encodeCodexFrame(codexInput), [codexInput]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060911]/92 p-4 backdrop-blur-md">
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#0c1322] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-700/70 bg-[#09101c] px-6 py-4">
          <div>
            <p className="font-mono text-xs tracking-[0.22em] text-cyan-300 uppercase">
              Core Breached · Secret Floor 0 Cleared
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-wide text-slate-100 uppercase">
              Ion Core &amp; Dyson Processor Dossier
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
              <span>Score {score}</span>
              <span className="mx-2 text-slate-600">·</span>
              <span>Guards {kills}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dossier"
              className="rounded-lg border border-slate-600/80 p-2 text-slate-300 transition hover:border-cyan-400/60 hover:text-cyan-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          {/* Artwork hero */}
          <div className="overflow-hidden rounded-xl border border-cyan-400/20 bg-[#080d17]">
            {!imgFailed ? (
              <img
                src={DYSON_ART_SRC}
                alt="Isometric cutaway illustration of a Dyson-sphere processor shell around an ion core converter"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="aspect-[16/9] max-h-[340px] w-full object-cover object-center"
              />
            ) : (
              <div className="flex aspect-[16/9] max-h-[260px] w-full items-center justify-center bg-[#091224] p-6">
                <svg viewBox="0 0 420 220" className="h-full w-full max-w-md">
                  <circle cx="210" cy="110" r="96" fill="none" stroke="#38d6f5" strokeWidth="1.5" strokeDasharray="6 6" opacity="0.5" />
                  <circle cx="210" cy="110" r="68" fill="none" stroke="#d4a64a" strokeWidth="3" opacity="0.8" />
                  <circle cx="210" cy="110" r="42" fill="#f5b942" opacity="0.22" />
                  <circle cx="210" cy="110" r="22" fill="#f5b942" opacity="0.85" />
                </svg>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-4 py-2.5 font-mono text-xs text-slate-400">
              <span>Cutaway Schematic · Fe/Ni Inertial Shell + p–¹¹B Ion Core</span>
              <span>S1 → S2 → S3 Bus Shed Sequence</span>
            </div>
          </div>

          {/* 3-column engineering brief */}
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-700/70 bg-[#10192b] p-4">
              <p className="font-mono text-xs text-amber-300">01 · Fusion Core — Ledger A</p>
              <h3 className="mt-1.5 text-base font-semibold text-slate-100">
                Aneutronic Beam Converter
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Proton–boron (p–¹¹B) alpha fragments decelerate along axial fields inside the core ring, converting kinetic flux directly onto the stepped three-stage shed bus.
              </p>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#10192b] p-4">
              <p className="font-mono text-xs text-cyan-300">02 · Processor — Dyson Shell</p>
              <h3 className="mt-1.5 text-base font-semibold text-slate-100">
                Counter-Rotating Buffer
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Eight alternating red/green ring capacitors orbit radius 258 in opposing CW/CCW tracks, smoothing thermal transients across radial heat-rejection fins.
              </p>
            </div>
            <div className="rounded-xl border border-slate-700/70 bg-[#10192b] p-4">
              <p className="font-mono text-xs text-emerald-300">03 · OS — Metatron Codex</p>
              <h3 className="mt-1.5 text-base font-semibold text-slate-100">
                6-Bit + ℝ⁴ Address Lift
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Each alphanumeric symbol maps to a 6×6 spatial lattice coordinate (x,y), Morse pulse length z, and phase lift w = cos(π·dots/z) with exact round-trip recovery.
              </p>
            </div>
          </div>

          {/* Governing Equations */}
          <div className="rounded-xl border border-slate-700/70 bg-[#0b1220] p-4">
            <p className="font-mono text-xs tracking-wider text-slate-400 uppercase">
              Governing Equations &amp; Reduction-to-Practice Gates
            </p>
            <div className="mt-3 grid gap-3 font-mono text-xs text-slate-200 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-[#0f1728] p-3">
                <div className="text-amber-300">E1 · Lattice Map</div>
                <div className="mt-1 text-slate-300">k → (x, y) ∈ {`{1..6}²`}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1728] p-3">
                <div className="text-cyan-300">E12 · Pulse Lift</div>
                <div className="mt-1 text-slate-300">z = |morse|, φ = π·d/z</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1728] p-3">
                <div className="text-emerald-300">E13 · 4D Projection</div>
                <div className="mt-1 text-slate-300">w = cos(φ) ∈ [-1, 1]</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0f1728] p-3">
                <div className="text-amber-200">E14 · Unit Norm</div>
                <div className="mt-1 text-slate-300">⟨Ψ|Ψ⟩ = 1 (exact)</div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Gates: G1 inert bus-order verification (S1→S2→S3) · G2 round-trip symbol recovery without loss · G3 thermally bounded counter-rotating ring buffer · G4 norm-preserving telemetry framing.
            </p>
          </div>

          {/* Interactive Live Metatron Codex Encoder */}
          <div className="rounded-xl border border-cyan-400/30 bg-[#0b1323] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs tracking-wider text-cyan-300 uppercase">
                  Live Metatron Codex Encoder
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  36-symbol A–Z0–9 spatial address, Morse pulse rhythm, and ℝ⁴ lift check
                </p>
              </div>
              <input
                type="text"
                value={codexInput}
                maxLength={12}
                onChange={(e) => setCodexInput(e.target.value)}
                placeholder="QUANTUM"
                aria-label="Metatron Codex input word"
                className="w-44 rounded-lg border border-cyan-400/40 bg-[#070d18] px-3 py-1.5 font-mono text-sm tracking-widest text-cyan-100 uppercase outline-none focus:border-cyan-300"
              />
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-slate-700/80 text-left text-slate-400">
                    <th className="py-2 pr-3 font-medium">Sym</th>
                    <th className="py-2 pr-3 font-medium">(x, y)</th>
                    <th className="py-2 pr-3 font-medium">6-bit Addr</th>
                    <th className="py-2 pr-3 font-medium">Morse</th>
                    <th className="py-2 pr-3 font-medium">Pulse</th>
                    <th className="py-2 pr-3 font-medium">z</th>
                    <th className="py-2 pr-3 font-medium">w = cos(φ)</th>
                    <th className="py-2 font-medium">Round-Trip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-200 tabular-nums">
                  {frame.rows.map((r, idx) => (
                    <tr key={`${r.ch}-${idx}`} className="hover:bg-slate-800/35">
                      <td className="py-1.5 pr-3 font-bold text-amber-300">{r.ch}</td>
                      <td className="py-1.5 pr-3">({r.x},{r.y})</td>
                      <td className="py-1.5 pr-3 text-cyan-300">{r.addr}</td>
                      <td className="py-1.5 pr-3 text-slate-300">{r.morse}</td>
                      <td className="py-1.5 pr-3 text-slate-400">{r.pulse}</td>
                      <td className="py-1.5 pr-3">{r.z}</td>
                      <td className="py-1.5 pr-3">{r.w.toFixed(3)}</td>
                      <td className="py-1.5 font-semibold text-emerald-300">
                        {r.decoded} {r.ok ? 'OK' : 'ERR'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3 font-mono text-xs text-slate-300">
              <div className="break-all">
                <span className="text-slate-500">ADDR STREAM: </span>
                <span className="text-cyan-200">{frame.addrStream}</span>
              </div>
              <div className="break-all">
                <span className="text-slate-500">PULSE STREAM: </span>
                <span className="text-amber-200">{frame.pulseStream}</span>
              </div>
              <div className="text-slate-400">
                Verification: {frame.allOk ? 'PASS' : 'CHECK'} · Basis {frame.basisCount} · ⟨Ψ|Ψ⟩ = {frame.normCheck.toFixed(1)}
              </div>
            </div>
          </div>

          {/* External Blueprint Reference & Optional Embed */}
          <div className="rounded-xl border border-slate-700/70 bg-[#0b1220] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <a
                href="https://perchance.org/l0n2eyavh5"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap text-cyan-300 transition hover:text-cyan-200"
              >
                <span>Open Full Blueprint Reference</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setShowEmbed((v) => !v)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-600/80 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
              >
                <span>{showEmbed ? 'Hide Embedded View' : 'Show Embedded View'}</span>
                {showEmbed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>
            {showEmbed && (
              <div className="mt-3 overflow-hidden rounded-lg border border-slate-700 bg-[#070b14]">
                <iframe
                  title="Dyson Blueprint Reference"
                  src="https://null.perchance.org/l0n2eyavh5"
                  referrerPolicy="no-referrer"
                  className="h-[340px] w-full border-0"
                />
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-700/70 bg-[#09101c] px-6 py-3.5">
          <button
            type="button"
            onClick={onPlayFloor0}
            className="shrink-0 rounded-lg border border-cyan-400/50 px-4 py-2 text-sm font-medium whitespace-nowrap text-cyan-200 transition hover:bg-cyan-400/10"
          >
            Replay Floor 0
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold whitespace-nowrap text-slate-950 transition hover:bg-amber-300"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>
        </div>
      </div>
    </div>
  );
}
