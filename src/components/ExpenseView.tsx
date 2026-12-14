import React, { useState } from 'react';
import { 
  ReceiptText, 
  Trash2, 
  Plus, 
  PieChart as PieIcon, 
  ArrowDownToLine, 
  ArrowUpFromLine, 
  Landmark, 
  ArrowRightLeft, 
  Wallet, 
  AlertCircle,
  Building2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatCurrency, cn } from '../lib/utils';
import { EXPENSE_CATEGORIES } from '../constants';

const INCOME_CATEGORIES = ['Modal Awal', 'Pembayaran Piutang', 'Suntikan Dana', 'Pendapatan Lainnya'];

export default function ExpenseView({ 
  expenses = [], 
  setExpenses, 
  incomes = [],
  setIncomes,
  cashBalance = 0,
  setCashBalance,
  bankBalance = 0,
  setBankBalance,
  setBalances,
  products,
  setProducts,
  setStockMovements,
  transfers = [],
  setTransfers,
  userRole,
  currentUserName
}: any) {
  const [activeTab, setActiveTab] = useState<'expense' | 'income' | 'deposit'>('expense');
  const [showModal, setShowModal] = useState<any>(null);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositNote, setDepositNote] = useState('');
  const [depositDate, setDepositDate] = useState(new Date().toISOString().split('T')[0]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [paymentSource, setPaymentSource] = useState<'cash' | 'bank'>('cash');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showModal.name || !showModal.amount) return;
    const amount = Number(showModal.amount);
    
    if (activeTab === 'expense') {
      setExpenses([{ id: Date.now().toString(), date: new Date().toISOString(), ...showModal, amount, paymentSource }, ...expenses]);
      if (paymentSource === 'cash') setCashBalance((c: any) => c - amount);
      else setBankBalance((c: any) => c - amount);
    } else {
      setIncomes([{ id: Date.now().toString(), date: new Date().toISOString(), ...showModal, amount, paymentSource }, ...(incomes || [])]);
      if (paymentSource === 'cash') setCashBalance((c: any) => c + amount);
      else setBankBalance((c: any) => c + amount);
    }
    
    setShowModal(null);
  };

  const deleteRecord = (record: any) => {
    if (activeTab === 'expense') {
      // 1. Refund balance
      if (record.paymentSource === 'bank') setBankBalance((prev: any) => prev + record.amount);
      else setCashBalance((prev: any) => prev + record.amount);

      // 2. Reverse stock if restock
      if (record.isRestock && record.productId) {
        setProducts((prevProducts: any) => {
          return prevProducts.map((p: any) => {
            if (p.id !== record.productId) return p;

            let updatedVariants = p.variants ? [...p.variants] : [];
            let totalQtyReduced = 0;

            if (record.items && record.items.length > 0) {
              record.items.forEach((item: any) => {
                if (item.variantId) {
                  updatedVariants = updatedVariants.map(v => {
                    if (v.id === item.variantId) {
                      const reduction = item.qty;
                      totalQtyReduced += reduction;
                      return { ...v, stock: Math.max(0, v.stock - reduction) };
                    }
                    return v;
                  });
                } else {
                  totalQtyReduced += item.qty;
                }
              });
            }

            const newTotalStock = Math.max(0, p.stock - totalQtyReduced);
            return { ...p, stock: newTotalStock, variants: updatedVariants };
          });
        });

        const product = products.find((p: any) => p.id === record.productId);
        const totalQty = record.items?.reduce((acc: number, curr: any) => acc + curr.qty, 0) || 0;
        
        const newMovement = {
          id: `MOV-REV-${Date.now()}`,
          productId: record.productId,
          productName: product?.name || 'Item Terhapus',
          type: 'adjustment',
          quantity: -totalQty,
          date: new Date().toISOString(),
          description: `PEMBATALAN RESTOK: TRANSAKSI BIAYA DIHAPUS`,
        };
        setStockMovements((prev: any) => [newMovement, ...prev]);
      }

      setExpenses(expenses.filter((e: any) => e.id !== record.id));
    } else {
      // Refund income (reduce balance)
      if (record.paymentSource === 'bank') setBankBalance((prev: any) => prev - record.amount);
      else setCashBalance((prev: any) => prev - record.amount);
      
      setIncomes((incomes || []).filter((i: any) => i.id !== record.id));
    }
  };

  // Deposit handler
  const handleSaveDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(depositAmount);
    if (!amount || amount <= 0) return;

    if (amount > cashBalance) {
      const confirmOver = window.confirm(
        `Perhatian: Nominal setoran (${formatCurrency(amount)}) melebihi saldo kas saat ini (${formatCurrency(cashBalance)}). Tetap lanjutkan?`
      );
      if (!confirmOver) return;
    }

    // Atomic balance update: Cash berkurang, Bank bertambah
    if (setBalances) {
      setBalances((prev: any) => ({
        ...prev,
        cashBalance: (prev.cashBalance || 0) - amount,
        bankBalance: (prev.bankBalance || 0) + amount,
      }));
    } else {
      setCashBalance((prev: any) => prev - amount);
      setBankBalance((prev: any) => prev + amount);
    }

    const newDeposit = {
      id: `TRF-SETOR-${Date.now()}`,
      date: depositDate 
        ? new Date(`${depositDate}T${new Date().toTimeString().split(' ')[0]}`).toISOString() 
        : new Date().toISOString(),
      from: 'cash' as const,
      to: 'bank' as const,
      amount,
      note: depositNote.trim() ? depositNote.trim() : 'Setoran Kas Toko ke Bank',
      recordedBy: currentUserName || (userRole === 'owner' ? 'Owner' : 'Kasir / Admin')
    };

    if (setTransfers) {
      setTransfers([newDeposit, ...(transfers || [])]);
    }

    setShowDepositModal(false);
    setDepositAmount('');
    setDepositNote('');
  };

  const handleDeleteDeposit = (transfer: any) => {
    if (!window.confirm(`Batalkan/hapus setoran sebesar ${formatCurrency(transfer.amount)}?\n\nSaldo kas akan dikembalikan (+${formatCurrency(transfer.amount)}) dan saldo bank akan dikurangi (-${formatCurrency(transfer.amount)}).`)) {
      return;
    }

    if (setBalances) {
      setBalances((prev: any) => ({
        ...prev,
        cashBalance: (prev.cashBalance || 0) + transfer.amount,
        bankBalance: (prev.bankBalance || 0) - transfer.amount,
      }));
    } else {
      setCashBalance((prev: any) => prev + transfer.amount);
      setBankBalance((prev: any) => prev - transfer.amount);
    }

    if (setTransfers) {
      setTransfers((transfers || []).filter((t: any) => t.id !== transfer.id));
    }
  };

  // Filter for regular expenses/incomes
  const regularRecords = activeTab === 'expense' ? expenses : (incomes || []);
  const filteredRecords = regularRecords.filter((rec: any) => {
    const recDate = rec.date.split('T')[0];
    if (startDate && recDate < startDate) return false;
    if (endDate && recDate > endDate) return false;
    return true;
  }).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Filter for deposits (from cash to bank)
  const deposits = (transfers || []).filter((t: any) => t.from === 'cash' && t.to === 'bank');
  const filteredDeposits = deposits.filter((rec: any) => {
    const recDate = rec.date.split('T')[0];
    if (startDate && recDate < startDate) return false;
    if (endDate && recDate > endDate) return false;
    return true;
  }).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const regularTotal = filteredRecords.reduce((acc: any, curr: any) => acc + curr.amount, 0);
  const depositTotal = filteredDeposits.reduce((acc: any, curr: any) => acc + curr.amount, 0);

  const total = activeTab === 'deposit' ? depositTotal : regularTotal;

  return (
    <div className="space-y-4 md:space-y-6">
      {/* 3-tab navigation with Setoran right next to Uang Masuk */}
      <div className="flex bg-slate-200/50 p-1 rounded-2xl gap-1 overflow-hidden w-full max-w-md mb-4 shadow-inner">
        <button 
          onClick={() => setActiveTab('expense')}
          className={cn(
            "flex-1 py-3 rounded-xl text-[10px] sm:text-[11px] font-black uppercase transition-all flex items-center justify-center gap-1.5 xs:gap-2",
            activeTab === 'expense' 
              ? "bg-white text-rose-500 shadow-sm shadow-slate-200" 
              : "text-slate-400 hover:text-slate-600"
          )}
        >
          <ArrowUpFromLine className="w-3.5 h-3.5" /> Pengeluaran
        </button>
        <button 
          onClick={() => setActiveTab('income')}
          className={cn(
            "flex-1 py-3 rounded-xl text-[10px] sm:text-[11px] font-black uppercase transition-all flex items-center justify-center gap-1.5 xs:gap-2",
            activeTab === 'income' 
              ? "bg-white text-emerald-500 shadow-sm shadow-slate-200" 
              : "text-slate-400 hover:text-slate-600"
          )}
        >
          <ArrowDownToLine className="w-3.5 h-3.5" /> Uang Masuk
        </button>
        <button 
          onClick={() => setActiveTab('deposit')}
          className={cn(
            "flex-1 py-3 rounded-xl text-[10px] sm:text-[11px] font-black uppercase transition-all flex items-center justify-center gap-1.5 xs:gap-2",
            activeTab === 'deposit' 
              ? "bg-white text-blue-600 shadow-sm shadow-slate-200" 
              : "text-slate-400 hover:text-slate-600"
          )}
        >
          <Landmark className="w-3.5 h-3.5" /> Setoran
        </button>
      </div>

      {/* Saldo summary strip when on deposit tab */}
      {activeTab === 'deposit' && (
        <div className="grid grid-cols-2 gap-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 p-4 rounded-3xl border border-blue-100/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Saldo Kas Fisik (Toko)</div>
              <div className="text-sm md:text-base font-black text-slate-800 tabular-nums">{formatCurrency(cashBalance)}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Saldo Rekening Bank</div>
              <div className="text-sm md:text-base font-black text-slate-800 tabular-nums">{formatCurrency(bankBalance)}</div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex items-center gap-4">
          <div className={cn(
            "w-12 h-12 rounded-[20px] flex items-center justify-center shrink-0 border shadow-sm",
            activeTab === 'expense' 
              ? 'bg-rose-50 text-rose-500 border-rose-100 shadow-rose-50' 
              : activeTab === 'income'
                ? 'bg-emerald-50 text-emerald-500 border-emerald-100 shadow-emerald-50'
                : 'bg-blue-50 text-blue-600 border-blue-100 shadow-blue-50'
          )}>
            {activeTab === 'expense' && <ArrowUpFromLine className="w-6 h-6" />}
            {activeTab === 'income' && <ArrowDownToLine className="w-6 h-6" />}
            {activeTab === 'deposit' && <Landmark className="w-6 h-6" />}
          </div>
          <div>
            <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1.5">
              {activeTab === 'expense' ? 'Total Pengeluaran' : activeTab === 'income' ? 'Total Pemasukan' : 'Total Setoran Bank'}
            </div>
            <div className="text-xl font-black text-slate-800 tabular-nums">{formatCurrency(total)}</div>
          </div>
        </div>
        
        <div className="sm:col-span-2 bg-white p-4 rounded-3xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
          <div className="grid grid-cols-2 gap-3 w-full">
            <div className="flex-1">
              <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-1 ml-1">Periode Awal</label>
              <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-[10px] font-black px-3 py-2 outline-none" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-1 ml-1">Periode Akhir</label>
              <input type="date" className="w-full bg-slate-50 border-none rounded-xl text-[10px] font-black px-3 py-2 outline-none" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </div>
          <button onClick={() => { setStartDate(''); setEndDate(''); }} className="hidden sm:flex p-2.5 bg-slate-50 text-slate-300 hover:text-rose-500 rounded-xl transition-all active:scale-90 border border-transparent hover:border-rose-100"><Trash2 className="w-4 h-4" /></button>
        </div>

        {activeTab === 'deposit' ? (
          <button 
            onClick={() => {
              setDepositAmount('');
              setDepositNote('');
              setDepositDate(new Date().toISOString().split('T')[0]);
              setShowDepositModal(true);
            }} 
            className="text-white px-6 py-4 rounded-[24px] font-black shadow-xl flex items-center justify-center gap-3 uppercase tracking-[0.2em] text-[10px] active:scale-95 transition-all bg-blue-600 shadow-blue-200 hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 
            Input Setoran
          </button>
        ) : (
          <button 
            onClick={() => setShowModal({ name: '', amount: '', category: activeTab === 'expense' ? 'Operasional' : 'Pendapatan Lainnya', description: '' })} 
            className={cn(
              "text-white px-6 py-4 rounded-[24px] font-black shadow-xl flex items-center justify-center gap-3 uppercase tracking-[0.2em] text-[10px] active:scale-95 transition-all cursor-pointer", 
              activeTab === 'expense' ? "bg-slate-900 shadow-slate-200 hover:bg-slate-800" : "bg-emerald-500 shadow-emerald-200 hover:bg-emerald-600"
            )}
          >
            <Plus className="w-4 h-4" /> 
            Input Data
          </button>
        )}
      </div>

      {/* Main Table Container */}
      <div className="bg-white rounded-[32px] border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div className="p-5 md:p-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0 z-10">
          <h3 className="font-black uppercase tracking-tighter text-sm flex items-center gap-2 text-slate-800">
            {activeTab === 'expense' && <PieIcon className="w-4 h-4 text-rose-500" />}
            {activeTab === 'income' && <PieIcon className="w-4 h-4 text-emerald-500" />}
            {activeTab === 'deposit' && <Landmark className="w-4 h-4 text-blue-600" />}
            {activeTab === 'expense' ? 'Riwayat Pengeluaran' : activeTab === 'income' ? 'Riwayat Pemasukan' : 'Riwayat Setoran (Kas ke Bank)'}
          </h3>
          <span className="text-[9px] font-black bg-slate-100 text-slate-400 px-2.5 py-1 rounded-full uppercase tabular-nums">
            {activeTab === 'deposit' ? filteredDeposits.length : filteredRecords.length} ENTRY
          </span>
        </div>
        
        {/* Table for Setoran (Kas ke Bank) */}
        {activeTab === 'deposit' ? (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50/50 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Waktu & Jalur</th>
                    <th className="px-6 py-4">Keterangan / Detail Setoran</th>
                    <th className="px-6 py-4 text-right">Nominal Setor</th>
                    <th className="px-6 py-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 font-bold">
                  {filteredDeposits.map((rec: any) => (
                    <tr key={rec.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="text-[8px] text-slate-400 uppercase tracking-widest font-black leading-none mb-1.5">
                          {new Date(rec.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-blue-50 text-[9px] font-black text-blue-600 uppercase rounded-lg border border-blue-100">
                          <Wallet className="w-3 h-3 text-amber-500" />
                          Kas Toko
                          <ArrowRightLeft className="w-2.5 h-2.5 text-blue-400" />
                          <Building2 className="w-3 h-3 text-blue-500" />
                          Bank
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-[12px] text-slate-800 uppercase font-black mb-0.5">
                          {rec.note || 'Setoran Kas ke Bank'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-xs flex items-center gap-2">
                          <span>Setoran Tunai Fisik</span>
                          {rec.recordedBy && (
                            <span className="text-[8px] px-1.5 py-0.5 bg-slate-100 rounded text-slate-500">
                              Oleh: {rec.recordedBy}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="text-sm font-black tabular-nums text-blue-600">{formatCurrency(rec.amount)}</div>
                        <div className="text-[8px] font-black text-slate-400 uppercase tracking-tight">
                          - Kas &nbsp;/&nbsp; + Bank
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button 
                          onClick={() => handleDeleteDeposit(rec)} 
                          title="Batalkan/Hapus Setoran"
                          className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all active:scale-90"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile View for Setoran */}
            <div className="md:hidden divide-y divide-slate-50">
              {filteredDeposits.map((rec: any) => (
                <motion.div layout key={rec.id} className="p-5 active:bg-slate-50 transition-colors">
                  <div className="flex justify-between items-start mb-3">
                    <div className="space-y-1">
                      <div className="text-[8px] text-slate-400 font-black uppercase tracking-widest mb-1">
                        {new Date(rec.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="text-[14px] font-black text-slate-800 uppercase leading-tight">
                        {rec.note || 'Setoran Kas ke Bank'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[14px] font-black tabular-nums leading-none mb-1 text-blue-600">
                        {formatCurrency(rec.amount)}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[8px] font-black text-blue-600 uppercase bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100">
                        Kas ➔ Bank
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-tight truncate flex-1 pr-4">
                      Mengurangi Saldo Kas & Menambah Saldo Bank
                    </div>
                    <button onClick={() => handleDeleteDeposit(rec)} className="p-2 text-slate-300 hover:text-rose-500 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>

            {filteredDeposits.length === 0 && (
              <div className="py-20 text-center flex flex-col items-center justify-center opacity-20">
                <Landmark className="w-16 h-16 mb-4 text-blue-500" />
                <div className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-600">Belum Ada Riwayat Setoran</div>
                <div className="text-[9px] font-bold text-slate-400 uppercase mt-1">Gunakan tombol "Input Setoran" untuk menyetor uang kas ke bank</div>
              </div>
            )}
          </>
        ) : (
          /* Table for Regular Expenses / Incomes */
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50/50 text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-4">Waktu & Kategori</th>
                    <th className="px-6 py-4">Deskripsi Data</th>
                    <th className="px-6 py-4 text-right">Nominal</th>
                    <th className="px-6 py-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 font-bold">
                  {filteredRecords.map((rec: any) => (
                    <tr key={rec.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="text-[8px] text-slate-400 uppercase tracking-widest font-black leading-none mb-1">
                          {new Date(rec.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        </div>
                        <span className="px-2 py-0.5 bg-slate-100 text-[8px] font-black text-slate-500 uppercase rounded-md tracking-tighter border border-slate-200">
                          {rec.category}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-[12px] text-slate-800 uppercase font-black mb-0.5">{rec.name}</div>
                        <div className="text-[10px] text-slate-400 font-bold uppercase truncate max-w-xs">{rec.description}</div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className={cn("text-sm font-black tabular-nums", activeTab === 'expense' ? 'text-rose-500' : 'text-emerald-500')}>
                          {formatCurrency(rec.amount)}
                        </div>
                        <div className="text-[8px] font-black text-slate-300 uppercase tracking-widest">{rec.paymentSource || 'CASH'}</div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button onClick={() => deleteRecord(rec)} className="p-2 text-slate-200 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all active:scale-90">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile View */}
            <div className="md:hidden divide-y divide-slate-50">
              {filteredRecords.map((rec: any) => (
                <motion.div layout key={rec.id} className="p-5 active:bg-slate-50 transition-colors">
                  <div className="flex justify-between items-start mb-3">
                    <div className="space-y-1">
                      <div className="text-[8px] text-slate-400 font-black uppercase tracking-widest mb-1">
                        {new Date(rec.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="text-[14px] font-black text-slate-800 uppercase leading-tight">{rec.name}</div>
                    </div>
                    <div className="text-right">
                      <div className={cn("text-[14px] font-black tabular-nums leading-none mb-1", activeTab === 'expense' ? 'text-rose-500' : 'text-emerald-500')}>
                        {formatCurrency(rec.amount)}
                      </div>
                      <span className="text-[8px] font-black text-slate-400 uppercase bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                        {rec.category}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-tight truncate flex-1 pr-4 italic">
                      {rec.description || 'Tanpa catatan tambahan'}
                    </div>
                    <button onClick={() => deleteRecord(rec)} className="p-2 text-slate-300 hover:text-rose-500 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>

            {filteredRecords.length === 0 && (
              <div className="py-20 text-center flex flex-col items-center justify-center opacity-10">
                <PieIcon className="w-16 h-16 mb-4" />
                <div className="text-[10px] font-black uppercase tracking-[0.2em]">Belum Ada Data</div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal for Expense / Income */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-white rounded-[32px] w-full max-w-sm shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
               <div className={cn("p-6 flex justify-between items-center text-white", activeTab === 'expense' ? "bg-slate-900" : "bg-emerald-600")}>
                 <h3 className="font-black uppercase tracking-[0.1em] text-xs">Catat {activeTab === 'expense' ? 'Biaya' : 'Pemasukan'}</h3>
                 <button onClick={() => setShowModal(null)} className="p-2 hover:bg-white/10 rounded-full text-white/50 transition-colors">
                   <Trash2 className="w-4 h-4" />
                 </button>
               </div>
               <form onSubmit={handleSave} className="p-6 space-y-5 overflow-y-auto no-scrollbar flex-1">
                 <div className="space-y-1">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Deskripsi/Pihak</label>
                   <input required autoFocus className="w-full bg-slate-50 px-4 py-3 rounded-2xl text-[13px] font-black uppercase border-none outline-none focus:ring-2 focus:ring-slate-900 transition-all" placeholder={activeTab === 'expense' ? "MISAL: BAYAR LISTRIK" : "MISAL: SUNTIKAN MODAL BAPAK X"} value={showModal.name} onChange={e => setShowModal({...showModal, name: e.target.value})} />
                 </div>
                 
                 <div className="grid grid-cols-2 gap-4">
                   <div className="space-y-1">
                     <label className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Nominal</label>
                     <input required type="number" className="w-full bg-slate-50 px-4 py-3 rounded-2xl text-[13px] font-black border-none outline-none focus:ring-2 focus:ring-slate-900 transition-all tabular-nums" placeholder="0" value={showModal.amount} onChange={e => setShowModal({...showModal, amount: e.target.value})} />
                   </div>
                   <div className="space-y-1">
                     <label className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Kategori</label>
                     <select className="w-full bg-slate-50 px-4 py-3 rounded-2xl text-[13px] font-black border-none outline-none focus:ring-2 focus:ring-slate-900 transition-all uppercase" value={showModal.category} onChange={e => setShowModal({...showModal, category: e.target.value})}>
                       {activeTab === 'expense' ? EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>) : INCOME_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                     </select>
                   </div>
                 </div>

                 <div className="space-y-1">
                   <label className="text-[8px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Catatan Tambahan</label>
                   <textarea className="w-full bg-slate-50 px-4 py-3 rounded-2xl text-[12px] font-bold border-none outline-none focus:ring-2 focus:ring-slate-900 h-24 resize-none uppercase" placeholder="KETERANGAN OPSIONAL..." value={showModal.description} onChange={e => setShowModal({...showModal, description: e.target.value})} />
                 </div>

                 <div className="space-y-3 p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <label className="text-[8px] font-black text-slate-400 uppercase tracking-widest block text-center mb-1">{activeTab === 'expense' ? 'Kurangi Dari Saldo:' : 'Masuk Ke Saldo:'}</label>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setPaymentSource('cash')} className={cn("flex-1 py-3 rounded-[14px] border-2 font-black uppercase text-[9px] tracking-tight transition-all", paymentSource === 'cash' ? "bg-white border-slate-900 text-slate-900 shadow-sm" : "bg-transparent border-transparent text-slate-300")}>Kas Toko</button>
                      <button type="button" onClick={() => setPaymentSource('bank')} className={cn("flex-1 py-3 rounded-[14px] border-2 font-black uppercase text-[9px] tracking-tight transition-all", paymentSource === 'bank' ? "bg-white border-slate-900 text-slate-900 shadow-sm" : "bg-transparent border-transparent text-slate-300")}>Bank Transfer</button>
                    </div>
                  </div>

                 <button type="submit" className={cn("w-full py-4 text-white font-black rounded-2xl shadow-xl uppercase tracking-[0.2em] text-[10px] active:scale-95 transition-all", activeTab === 'expense' ? "bg-rose-500 hover:bg-rose-600 shadow-rose-200" : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200")}>SIMPAN DATA</button>
               </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal for Setoran (Kas ke Bank) */}
      <AnimatePresence>
        {showDepositModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-white rounded-[32px] w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              <div className="p-6 bg-gradient-to-r from-blue-600 to-indigo-600 flex justify-between items-center text-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white/10 flex items-center justify-center">
                    <Landmark className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-black uppercase tracking-[0.1em] text-xs">Setor Kas ke Rekening Bank</h3>
                    <p className="text-[9px] font-bold text-white/70 uppercase tracking-widest mt-0.5">Kasir / Admin Toko</p>
                  </div>
                </div>
                <button onClick={() => setShowDepositModal(false)} className="p-2 hover:bg-white/10 rounded-full text-white/70 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveDeposit} className="p-6 space-y-4 overflow-y-auto no-scrollbar flex-1">
                {/* Explanation Card */}
                <div className="p-3.5 bg-blue-50/70 rounded-2xl border border-blue-100 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p className="text-[10px] font-bold text-blue-900 leading-relaxed">
                    Setoran memindahkan uang tunai toko ke rekening bank. <strong className="font-black text-rose-600">Saldo Kas akan berkurang</strong> dan <strong className="font-black text-blue-700">Saldo Bank akan bertambah</strong>.
                  </p>
                </div>

                {/* Available Cash Balance Indicator */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-amber-500" />
                      Saldo Kas Toko Saat Ini:
                    </span>
                    <span className="text-xs font-black text-slate-800 tabular-nums">
                      {formatCurrency(cashBalance)}
                    </span>
                  </div>

                  {/* Quick Fill Buttons */}
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setDepositAmount(String(50000))}
                      className="py-1.5 px-2 bg-white rounded-lg border border-slate-200 text-[9px] font-black text-slate-600 hover:bg-slate-100 active:scale-95 transition-all text-center"
                    >
                      50 Rb
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositAmount(String(100000))}
                      className="py-1.5 px-2 bg-white rounded-lg border border-slate-200 text-[9px] font-black text-slate-600 hover:bg-slate-100 active:scale-95 transition-all text-center"
                    >
                      100 Rb
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositAmount(String(500000))}
                      className="py-1.5 px-2 bg-white rounded-lg border border-slate-200 text-[9px] font-black text-slate-600 hover:bg-slate-100 active:scale-95 transition-all text-center"
                    >
                      500 Rb
                    </button>
                    <button
                      type="button"
                      onClick={() => setDepositAmount(cashBalance > 0 ? String(cashBalance) : '')}
                      className="py-1.5 px-2 bg-blue-50 text-blue-600 rounded-lg border border-blue-200 text-[9px] font-black hover:bg-blue-100 active:scale-95 transition-all text-center"
                    >
                      Semua
                    </button>
                  </div>
                </div>

                {/* Nominal Input */}
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    Nominal Setoran (Rp) *
                  </label>
                  <input 
                    required 
                    autoFocus 
                    type="number" 
                    min="1"
                    placeholder="Contoh: 250000" 
                    className="w-full bg-slate-50 px-4 py-3.5 rounded-2xl text-[15px] font-black border-none outline-none focus:ring-2 focus:ring-blue-600 transition-all tabular-nums" 
                    value={depositAmount} 
                    onChange={e => setDepositAmount(e.target.value)} 
                  />
                  {depositAmount && Number(depositAmount) > 0 && (
                    <div className="text-[10px] font-black text-blue-600 ml-1 pt-0.5">
                      {formatCurrency(Number(depositAmount))}
                    </div>
                  )}
                </div>

                {/* Tanggal Setoran */}
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    Tanggal Setor *
                  </label>
                  <input 
                    required 
                    type="date" 
                    className="w-full bg-slate-50 px-4 py-3 rounded-2xl text-[12px] font-black border-none outline-none focus:ring-2 focus:ring-blue-600 transition-all" 
                    value={depositDate} 
                    onChange={e => setDepositDate(e.target.value)} 
                  />
                </div>

                {/* Catatan / Keterangan */}
                <div className="space-y-1">
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">
                    Keterangan / Catatan
                  </label>
                  <textarea 
                    className="w-full bg-slate-50 px-4 py-3 rounded-2xl text-[12px] font-bold border-none outline-none focus:ring-2 focus:ring-blue-600 h-20 resize-none uppercase" 
                    placeholder="MISAL: SETORAN PENJUALAN SHIFT 1, SETOR TUNAI KE BCA CABANG..." 
                    value={depositNote} 
                    onChange={e => setDepositNote(e.target.value)} 
                  />
                </div>

                <button 
                  type="submit" 
                  className="w-full py-4 text-white font-black rounded-2xl shadow-xl uppercase tracking-[0.2em] text-[10px] active:scale-95 transition-all bg-blue-600 hover:bg-blue-700 shadow-blue-200 cursor-pointer flex items-center justify-center gap-2"
                >
                  <Landmark className="w-4 h-4" />
                  SIMPAN SETORAN KAS
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
