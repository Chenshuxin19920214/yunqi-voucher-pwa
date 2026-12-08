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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    api.getBootstrap().then((data) => {
      setConfig(data.config);
      setTechnicians(data.technicians);
      setStats(data.stats);
    });
  }, []);

  if (!config || !stats) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div className="serif" style={{ color: '#755b43', fontSize: 15, letterSpacing: 2 }}>
          青丘 · 正在载入...
        </div>
      </div>
    );
  }

  const usedCount = stats.total - stats.available;
  const usedPercent = stats.total > 0 ? Math.min(100, (usedCount / stats.total) * 100) : 0;

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      {/* Top Qingqiu Editorial Header */}
      <header className="app-header">
        <div
          className="header-photo-bg"
          style={{ backgroundImage: 'url(./brand/hero-spa.jpg)' }}
        />
        <div className="header-photo-veil" />

        <div className="header-inner">
          <div className="header-top">
            <div className="brand-lockup">
              <div className="brand-seal">
                <img src="./brand/qingqiu-seal-light.svg" alt="青丘印章" />
              </div>
              <div>
                <h1 className="brand-title">
                  {config.storeName}
                  <span className="brand-en">QING QIU</span>
                </h1>
                <p className="brand-sub">{config.storeSubtitle}</p>
              </div>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={() => setManageOpen(true)}
            >
              <Settings size={13} /> 门店/技师
            </button>
          </div>

          <div className="quota-strip">
            <div className="quota-row">
              <span>
                {stats.exhausted ? '300 个密码已发完 · 发券功能已失效' : '让紧绷，慢慢松开 · 剩余可发'}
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
