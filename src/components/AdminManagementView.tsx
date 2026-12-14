import React, { useState } from 'react';
import {
  Users,
  UserPlus,
  Mail,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Edit3,
  CheckCircle2,
  XCircle,
  X,
  Info,
  AlertCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { AdminAccount } from '../types';

interface AdminManagementViewProps {
  admins: AdminAccount[];
  loading: boolean;
  ownerEmail: string;
  onAddAdmin: (input: { name: string; email: string; note?: string }) => Promise<void>;
  onUpdateAdmin: (
    emailId: string,
    updates: { name?: string; status?: 'active' | 'inactive'; note?: string }
  ) => Promise<void>;
  onDeleteAdmin: (emailId: string) => Promise<void>;
}

export default function AdminManagementView({
  admins,
  loading,
  ownerEmail,
  onAddAdmin,
  onUpdateAdmin,
  onDeleteAdmin,
}: AdminManagementViewProps) {
  const [showModal, setShowModal] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminAccount | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null);
  const [togglingEmail, setTogglingEmail] = useState<string | null>(null);

  const activeCount = admins.filter((a) => a.status === 'active').length;
  const inactiveCount = admins.filter((a) => a.status !== 'active').length;

  const openAddModal = () => {
    setEditingAdmin(null);
    setName('');
    setEmail('');
    setNote('');
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (admin: AdminAccount) => {
    setEditingAdmin(admin);
    setName(admin.name);
    setEmail(admin.email);
    setNote(admin.note || '');
    setFormError(null);
    setShowModal(true);
  };

  const showToast = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(null), 3500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editingAdmin) {
        await onUpdateAdmin(editingAdmin.email, { name, note });
        showToast(`Data admin "${name.trim()}" berhasil diperbarui.`);
      } else {
        await onAddAdmin({ name, email, note });
        showToast(`Akun admin "${email.trim().toLowerCase()}" berhasil ditambahkan.`);
      }
      setShowModal(false);
    } catch (err: any) {
      setFormError(err?.message || 'Gagal menyimpan akun admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (admin: AdminAccount) => {
    setTogglingEmail(admin.email);
    try {
      const nextStatus = admin.status === 'active' ? 'inactive' : 'active';
      await onUpdateAdmin(admin.email, { status: nextStatus });
      showToast(
        nextStatus === 'active'
          ? `Akses admin "${admin.name}" diaktifkan kembali.`
          : `Akses admin "${admin.name}" dinonaktifkan.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Gagal mengubah status admin.');
    } finally {
      setTogglingEmail(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await onDeleteAdmin(deleteTarget.email);
      showToast(`Akun admin "${deleteTarget.name}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err: any) {
      showToast(err?.message || 'Gagal menghapus akun admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const getInitials = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return fullName.slice(0, 2).toUpperCase() || 'AD';
  };

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Feedback banner */}
      <AnimatePresence>
        {actionMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-bold"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{actionMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header card */}
      <div className="bg-white p-5 md:p-6 rounded-[32px] border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="text-lg md:text-xl font-black text-slate-800 uppercase tracking-tighter flex items-center gap-3">
            <Users className="w-5 h-5 text-blue-600" /> Kelola Akun Admin
          </h2>
          <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-widest leading-relaxed">
            Daftarkan email Google admin agar bisa login dengan akun masing-masing
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="bg-slate-900 hover:bg-slate-800 text-white px-6 py-3.5 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] flex items-center justify-center gap-2.5 active:scale-95 transition-all shadow-xl shadow-slate-200 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Tambah Admin
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-[20px] bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">
              Total Akun Admin
            </div>
            <div className="text-xl font-black text-slate-800 tabular-nums">{admins.length}</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-[20px] bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">
              Admin Aktif
            </div>
            <div className="text-xl font-black text-emerald-600 tabular-nums">{activeCount}</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-[20px] bg-rose-50 text-rose-500 border border-rose-100 flex items-center justify-center shrink-0">
            <ShieldOff className="w-6 h-6" />
          </div>
          <div>
            <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">
              Dinonaktifkan
            </div>
            <div className="text-xl font-black text-rose-500 tabular-nums">{inactiveCount}</div>
          </div>
        </div>
      </div>

      {/* Info strip */}
      <div className="bg-blue-50/70 border border-blue-100 rounded-3xl p-4 md:p-5 flex items-start gap-3.5">
        <Info className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-blue-900">
          <div className="font-black uppercase tracking-wider text-[10px] text-blue-700">
            Cara Login Admin dengan Email Sendiri
          </div>
          <p className="font-medium leading-relaxed text-[11px] text-blue-800/90">
            Setelah Anda mendaftarkan alamat email Google admin di sini, admin cukup membuka aplikasi ini lalu klik{' '}
            <strong className="font-black">Masuk dengan Google</strong> menggunakan email tersebut. Sistem otomatis
            menghubungkan admin ke data toko Anda (<span className="font-bold">{ownerEmail}</span>) dengan hak akses
            khusus Kasir/Admin (Transaksi, Stok Barang, E-Wallet &amp; Pulsa, Kas Masuk/Keluar &amp; Setoran, serta
            Laporan).
          </p>
        </div>
      </div>

      {/* Admin list table */}
      <div className="bg-white rounded-[32px] border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="p-5 md:p-6 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-black uppercase tracking-tighter text-sm flex items-center gap-2 text-slate-800">
            <Mail className="w-4 h-4 text-blue-600" />
            Daftar Akun Admin Terdaftar
          </h3>
          <span className="text-[9px] font-black bg-slate-100 text-slate-500 px-2.5 py-1 rounded-full uppercase tabular-nums">
            {admins.length} AKUN
          </span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs font-bold text-slate-400 uppercase tracking-widest">
            Memuat daftar admin...
          </div>
        ) : admins.length === 0 ? (
          <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-3xl bg-slate-100 text-slate-300 flex items-center justify-center mb-4">
              <Users className="w-8 h-8" />
            </div>
            <div className="text-xs font-black uppercase tracking-[0.2em] text-slate-500">
              Belum Ada Akun Admin
            </div>
            <p className="text-[11px] text-slate-400 font-medium mt-1.5 max-w-xs">
              Klik tombol &ldquo;Tambah Admin&rdquo; untuk mendaftarkan email Google kasir atau admin toko Anda.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50/50 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Admin &amp; Email Login</th>
                    <th className="px-6 py-4">Catatan / Shift</th>
                    <th className="px-6 py-4">Status Akses</th>
                    <th className="px-6 py-4">Ditambahkan</th>
                    <th className="px-6 py-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 font-bold">
                  {admins.map((admin) => (
                    <tr key={admin.email} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={cn(
                              'w-10 h-10 rounded-2xl flex items-center justify-center font-black text-xs shrink-0 border',
                              admin.status === 'active'
                                ? 'bg-blue-50 text-blue-600 border-blue-100'
                                : 'bg-slate-100 text-slate-400 border-slate-200'
                            )}
                          >
                            {getInitials(admin.name)}
                          </div>
                          <div>
                            <div className="text-xs font-black text-slate-800 uppercase">{admin.name}</div>
                            <div className="text-[11px] font-semibold text-slate-500">{admin.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-[11px] text-slate-500 font-semibold max-w-xs truncate">
                          {admin.note || <span className="text-slate-300 italic">Tidak ada catatan</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {admin.status === 'active' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-[10px] font-black uppercase">
                            <CheckCircle2 className="w-3 h-3" /> Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-[10px] font-black uppercase">
                            <XCircle className="w-3 h-3" /> Nonaktif
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">
                          {new Date(admin.createdAt).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            disabled={togglingEmail === admin.email}
                            onClick={() => handleToggleStatus(admin)}
                            className={cn(
                              'px-3 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all border cursor-pointer disabled:opacity-50',
                              admin.status === 'active'
                                ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            )}
                          >
                            {admin.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            onClick={() => openEditModal(admin)}
                            title="Edit Admin"
                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(admin)}
                            title="Hapus Admin"
                            className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {admins.map((admin) => (
                <div key={admin.email} className="p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={cn(
                          'w-10 h-10 rounded-2xl flex items-center justify-center font-black text-xs shrink-0 border',
                          admin.status === 'active'
                            ? 'bg-blue-50 text-blue-600 border-blue-100'
                            : 'bg-slate-100 text-slate-400 border-slate-200'
                        )}
                      >
                        {getInitials(admin.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-black text-slate-800 uppercase truncate">{admin.name}</div>
                        <div className="text-[11px] font-semibold text-slate-500 truncate">{admin.email}</div>
                      </div>
                    </div>
                    {admin.status === 'active' ? (
                      <span className="shrink-0 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-[9px] font-black uppercase">
                        Aktif
                      </span>
                    ) : (
                      <span className="shrink-0 px-2.5 py-1 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-[9px] font-black uppercase">
                        Nonaktif
                      </span>
                    )}
                  </div>

                  {admin.note && (
                    <div className="text-[11px] text-slate-500 bg-slate-50 px-3 py-2 rounded-xl font-medium">
                      {admin.note}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1 gap-2">
                    <button
                      disabled={togglingEmail === admin.email}
                      onClick={() => handleToggleStatus(admin)}
                      className={cn(
                        'flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all',
                        admin.status === 'active'
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      )}
                    >
                      {admin.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      onClick={() => openEditModal(admin)}
                      className="p-2.5 bg-slate-50 text-slate-500 hover:text-blue-600 rounded-xl border border-slate-200"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(admin)}
                      className="p-2.5 bg-slate-50 text-slate-400 hover:text-rose-500 rounded-xl border border-slate-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Admin Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 16 }}
              className="bg-white rounded-[32px] w-full max-w-md shadow-2xl overflow-hidden"
            >
              <div className="p-6 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center">
                    <UserPlus className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-black uppercase tracking-[0.1em] text-xs">
                      {editingAdmin ? 'Edit Akun Admin' : 'Tambah Akun Admin Baru'}
                    </h3>
                    <p className="text-[9px] font-bold text-white/60 uppercase tracking-widest mt-0.5">
                      Akses Kasir / Admin Toko
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="p-2 hover:bg-white/10 rounded-full text-white/60 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {formError && (
                  <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-2.5 text-rose-700 text-xs font-bold">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    Nama Admin / Kasir *
                  </label>
                  <input
                    required
                    autoFocus
                    maxLength={100}
                    placeholder="Misal: Budi Santoso (Kasir 1)"
                    className="w-full bg-slate-50 px-4 py-3.5 rounded-2xl text-sm font-bold text-slate-800 border border-slate-200/70 outline-none focus:ring-2 focus:ring-slate-900 transition-all"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    Email Google Admin *
                  </label>
                  <input
                    required
                    type="email"
                    maxLength={254}
                    disabled={!!editingAdmin}
                    placeholder="contoh: kasir.toko@gmail.com"
                    className={cn(
                      'w-full bg-slate-50 px-4 py-3.5 rounded-2xl text-sm font-bold text-slate-800 border border-slate-200/70 outline-none focus:ring-2 focus:ring-slate-900 transition-all',
                      editingAdmin && 'opacity-60 cursor-not-allowed'
                    )}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {!editingAdmin && (
                    <p className="text-[10px] text-slate-400 font-medium ml-1 pt-0.5">
                      Gunakan alamat Gmail / akun Google aktif yang dipakai admin untuk login.
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    Catatan / Shift (Opsional)
                  </label>
                  <input
                    maxLength={200}
                    placeholder="Misal: Shift Pagi 08:00 - 16:00"
                    className="w-full bg-slate-50 px-4 py-3.5 rounded-2xl text-sm font-semibold text-slate-800 border border-slate-200/70 outline-none focus:ring-2 focus:ring-slate-900 transition-all"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black rounded-2xl uppercase text-[10px] tracking-widest transition-all cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-[2] py-3.5 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-2xl shadow-xl shadow-slate-200 uppercase text-[10px] tracking-[0.2em] active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Menyimpan...' : editingAdmin ? 'Simpan Perubahan' : 'Daftarkan Admin'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteTarget && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[210] p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-[32px] w-full max-w-sm shadow-2xl p-6 text-center space-y-5"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto border border-rose-100">
                <Trash2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-800 uppercase tracking-tight">
                  Hapus Akun Admin?
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-2 leading-relaxed">
                  Admin <strong className="text-slate-800">{deleteTarget.name}</strong> ({deleteTarget.email}) akan
                  langsung kehilangan akses ke data toko Anda.
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-500 font-black rounded-2xl uppercase text-[10px] tracking-widest cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={confirmDelete}
                  className="flex-1 py-3.5 bg-rose-500 hover:bg-rose-600 text-white font-black rounded-2xl uppercase text-[10px] tracking-widest shadow-lg shadow-rose-200 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Menghapus...' : 'Hapus'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
