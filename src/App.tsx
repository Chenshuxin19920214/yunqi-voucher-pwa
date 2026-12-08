import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, ScanLine, Settings, Ticket } from 'lucide-react';
import { api } from './api/client';
import { IssueTab } from './components/IssueTab';
import { RecordsTab } from './components/RecordsTab';
import { TechManageModal } from './components/TechManageModal';
import { VerifyTab } from './components/VerifyTab';
import { VoucherModal } from './components/VoucherModal';
import type { StoreConfig, Technician, VoucherRecord, VoucherStats } from './types';

type TabKey = 'issue' | 'verify' | 'records';

export function App() {
  const [tab, setTab] = useState<TabKey>('issue');
  const [config, setConfig] = useState<StoreConfig | null>(null);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [stats, setStats] = useState<VoucherStats | null>(null);
  const [activeVoucher, setActiveVoucher] = useState<VoucherRecord | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBootstrap = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.getBootstrap();
      setConfig(data.config);
      setTechnicians(data.technicians);
      setStats(data.stats);
    } catch (err) {
      setLoadError((err as Error).message || '无法连接本地服务');
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  if (loadError) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', padding: 24, textAlign: 'center' }}>
        <h3>连接本地后端失败</h3>
        <p style={{ fontSize: 13, color: '#627068' }}>{loadError}</p>
        <button className="primary-btn" onClick={loadBootstrap}>
          重新连接
        </button>
      </div>
    );
  }

  if (!config || !stats) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ color: '#627068', fontSize: 14 }}>正在加载本地验券系统...</div>
      </div>
    );
  }

  const usedCount = stats.total - stats.available;
  const usedPercent = stats.total > 0 ? Math.min(100, (usedCount / stats.total) * 100) : 0;

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      {/* Top Brand Header */}
      <header className="app-header">
        <div className="header-top">
          <div>
            <h1 className="brand-title">{config.storeName}</h1>
            <p className="brand-sub">本地发券 · 扫码核销工作台</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setManageOpen(true)}
          >
            <Settings size={14} /> 门店/技师
          </button>
        </div>

        <div className="quota-strip">
          <div className="quota-row">
            <span>
              {stats.exhausted ? '300 个密码已全部发完（发券失效）' : '本地密码表剩余可发'}
            </span>
            <span>
              <strong>{stats.available}</strong> / {stats.total}
            </span>
          </div>
          <div className="quota-bar">
            <div
              className={`quota-bar-fill ${stats.exhausted ? 'exhausted' : ''}`}
              style={{ width: `${usedPercent}%` }}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="app-main">
        {tab === 'issue' && (
          <IssueTab
            config={config}
            technicians={technicians}
            stats={stats}
            onIssued={(voucher, nextStats) => {
              setStats(nextStats);
              setActiveVoucher(voucher);
            }}
            onOpenManage={() => setManageOpen(true)}
            onToast={showToast}
          />
        )}

        {tab === 'verify' && (
          <VerifyTab
            onStatsUpdated={setStats}
            onToast={showToast}
          />
        )}

        {tab === 'records' && (
          <RecordsTab
            stats={stats}
            onStatsUpdated={setStats}
            onBackupRestored={(restored) => {
              setConfig(restored.config);
              setTechnicians(restored.technicians);
              setStats(restored.stats);
            }}
            onPreviewVoucher={setActiveVoucher}
            onToast={showToast}
          />
        )}
      </main>

      {/* Bottom Tab Navigation */}
      <nav className="bottom-nav" aria-label="主导航">
        <button
          type="button"
          className={`nav-item ${tab === 'issue' ? 'active' : ''}`}
          onClick={() => setTab('issue')}
        >
          <span className="nav-icon-wrap">
            <Ticket size={20} />
          </span>
          发券
        </button>

        <button
          type="button"
          className={`nav-item ${tab === 'verify' ? 'active' : ''}`}
          onClick={() => setTab('verify')}
        >
          <span className="nav-icon-wrap">
            <ScanLine size={20} />
          </span>
          验券
        </button>

        <button
          type="button"
          className={`nav-item ${tab === 'records' ? 'active' : ''}`}
          onClick={() => setTab('records')}
        >
          <span className="nav-icon-wrap">
            <ClipboardList size={20} />
          </span>
          记录 / 码表
        </button>
      </nav>

      {/* Generated Voucher Image Preview & Save Modal */}
      <VoucherModal
        voucher={activeVoucher}
        config={config}
        onClose={() => setActiveVoucher(null)}
        onToast={showToast}
      />

      {/* Store & Technicians Management Modal */}
      <TechManageModal
        open={manageOpen}
        config={config}
        technicians={technicians}
        onClose={() => setManageOpen(false)}
        onUpdated={({ config: nextConfig, technicians: nextTechs }) => {
          if (nextConfig) setConfig(nextConfig);
          if (nextTechs) setTechnicians(nextTechs);
        }}
        onToast={showToast}
      />
    </div>
  );
}
export default App;
