import React, { useState } from 'react';
import { Cloud, Lock, Mail, User, ArrowRight, Sparkles, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthScreenProps {
  onContinueLocal?: () => void;
  onClose?: () => void;
  isModal?: boolean;
}

const glassPanel =
  'border border-white/[0.1] bg-[rgba(22,22,26,0.86)] backdrop-blur-2xl backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_24px_60px_-16px_rgba(0,0,0,0.85)]';

/**
 * Reftha Liquid Glass Authentication screen / modal for Cloud Sync (Supabase Auth).
 */
export const AuthScreen: React.FC<AuthScreenProps> = ({
  onContinueLocal,
  onClose,
  isModal = false
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim();
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });
        if (error) {
          if (/invalid login credentials/i.test(error.message)) {
            setErrorMsg('Email atau password salah. Pastikan akun sudah terdaftar.');
          } else if (/email not confirmed/i.test(error.message)) {
            setErrorMsg('Email belum dikonfirmasi. Cek inbox email kamu terlebih dahulu.');
          } else {
            setErrorMsg(error.message);
          }
          return;
        }
        onClose?.();
      } else {
        if (password.length < 6) {
          setErrorMsg('Password minimal 6 karakter.');
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: name.trim() || cleanEmail.split('@')[0] || 'Kreator'
            }
          }
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
        if (data.session) {
          onClose?.();
        } else {
          setInfoMsg(
            'Akun berhasil dibuat! Cek inbox email kamu untuk link verifikasi sebelum login.'
          );
          setMode('login');
        }
      }
    } catch {
      setErrorMsg('Terjadi kesalahan jaringan saat menghubungi server.');
    } finally {
      setLoading(false);
    }
  };

  const cardContent = (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`relative w-full max-w-md rounded-3xl p-6 text-neutral-100 ${glassPanel}`}
    >
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-neutral-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      <div className="flex items-center gap-2.5">
        <div className="grid h-9 w-9 place-items-center rounded-2xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
          <Cloud className="h-4 w-4" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[18px] font-semibold tracking-tight text-white">Reftha</span>
            <span className="rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-indigo-300">
              Cloud
            </span>
          </div>
          <p className="text-[12px] text-neutral-400">
            Visual Reference Studio · Sinkron lintas perangkat
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="mt-5 grid grid-cols-2 gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setErrorMsg(null);
          }}
          className={`h-8 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
            mode === 'login'
              ? 'bg-white/[0.12] text-white'
              : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          Masuk
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setErrorMsg(null);
          }}
          className={`h-8 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
            mode === 'signup'
              ? 'bg-white/[0.12] text-white'
              : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          Daftar Akun
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        {mode === 'signup' && (
          <label className="block">
            <span className="text-[11px] font-medium text-neutral-400">Nama Panggilan</span>
            <div className="relative mt-1">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Misal: Arthas"
                className="h-10 w-full rounded-xl border border-white/[0.1] bg-black/40 pl-9 pr-3 text-[13px] text-white placeholder:text-neutral-600 outline-none focus:border-indigo-400 select-text"
              />
            </div>
          </label>
        )}

        <label className="block">
          <span className="text-[11px] font-medium text-neutral-400">Email</span>
          <div className="relative mt-1">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-black/40 pl-9 pr-3 text-[13px] text-white placeholder:text-neutral-600 outline-none focus:border-indigo-400 select-text"
            />
          </div>
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-neutral-400">Password</span>
          <div className="relative mt-1">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-black/40 pl-9 pr-3 text-[13px] text-white placeholder:text-neutral-600 outline-none focus:border-indigo-400 select-text"
            />
          </div>
        </label>

        {errorMsg && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
            {infoMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-[13px] font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all disabled:opacity-50 cursor-pointer"
        >
          <span>{loading ? 'Memproses...' : mode === 'login' ? 'Masuk ke Workspace' : 'Buat Akun & Masuk'}</span>
          {!loading && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>

      {onContinueLocal && (
        <div className="mt-4 border-t border-white/[0.08] pt-3 text-center">
          <button
            type="button"
            onClick={onContinueLocal}
            className="inline-flex items-center gap-1.5 text-[12px] text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Lanjutkan mode lokal tanpa akun</span>
          </button>
        </div>
      )}
    </div>
  );

  if (isModal) {
    return (
      <div
        data-no-drag="true"
        data-no-zoom="true"
        onClick={onClose}
        className="fixed inset-0 z-[80] grid place-items-center bg-black/75 p-4 backdrop-blur-md"
      >
        {cardContent}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#0b0b0c] p-4 select-none">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:22px_22px]" />
      <div className="pointer-events-none absolute -top-40 left-1/3 h-[520px] w-[720px] rounded-full bg-indigo-500/[0.06] blur-[130px]" />
      <div className="pointer-events-none absolute bottom-[-200px] right-[-100px] h-[480px] w-[560px] rounded-full bg-white/[0.03] blur-[120px]" />
      {cardContent}
    </div>
  );
};
