import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Download, Eye, Search, Upload } from 'lucide-react';
import { api } from '../api/client';
import type { BootstrapResponse, VoucherRecord, VoucherStats } from '../types';
import { formatDateDots, formatDateTime, isExpiredIso } from '../utils/format';
import { getAndroidNative } from '../utils/voucherCanvas';

interface RecordsTabProps {
  stats: VoucherStats;
  onStatsUpdated: (stats: VoucherStats) => void;
  onBackupRestored: (data: BootstrapResponse) => void;
  onPreviewVoucher: (voucher: VoucherRecord) => void;
  onToast: (msg: string) => void;
}

type FilterKey = 'used' | 'active' | 'redeemed' | 'expired' | 'available' | 'all';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'used', label: '发券记录' },
  { key: 'active', label: '待核销' },
  { key: 'redeemed', label: '已核销' },
  { key: 'expired', label: '已过期' },
  { key: 'available', label: '未发码表' },
  { key: 'all', label: '全部300码' },
];

export function RecordsTab({
  stats,
  onStatsUpdated,
  onBackupRestored,
  onPreviewVoucher,
  onToast,
}: RecordsTabProps) {
  const [filter, setFilter] = useState<FilterKey>('used');
  const [query, setQuery] = useState('');
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const onStatsRef = useRef(onStatsUpdated);
  onStatsRef.current = onStatsUpdated;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.listVouchers(filter, query);
        if (!cancelled) {
          setVouchers(res.vouchers);
          onStatsRef.current(res.stats);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, query ? 180 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filter, query, refreshTick]);

  const handleExport = () => {
    const json = api.exportBackupJson();
    const filename = `青丘验券备份_${new Date().toISOString().slice(0, 10)}.json`;
    const native = getAndroidNative();
    if (native?.saveBackupJson) {
      try {
        const res = JSON.parse(native.saveBackupJson(json, filename)) as {
          ok: boolean;
          message?: string;
        };
        onToast(res.ok ? res.message || '备份已保存到手机「下载」目录' : res.message || '备份失败');
        return;
      } catch {
        onToast('备份保存失败，请重试');
        return;
      }
    }
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('已导出本地数据备份文件');
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const restored = await api.importBackupJson(text);
      onBackupRestored(restored);
      setRefreshTick((t) => t + 1);
      onToast('已成功从备份恢复数据');
    } catch (err) {
      onToast((err as Error).message || '恢复备份失败');
    }
  };

  const getBadge = (v: VoucherRecord): { cls: string; text: string } => {
    if (v.status === 'available') return { cls: 'available', text: '未发放' };
    if (v.status === 'redeemed') return { cls: 'redeemed', text: '已核销' };
    if (isExpiredIso(v.expiresAt)) return { cls: 'expired', text: '已过期' };
    return { cls: 'active', text: '待核销' };
  };

  return (
    <div>
      {/* Stats Overview */}
      <div className="stats-grid">
        <div className="stat-tile">
          <div className="stat-num">{stats.available}</div>
          <div className="stat-label">剩余可发</div>
        </div>
        <div className="stat-tile">
          <div className="stat-num gold">{stats.activeIssued}</div>
          <div className="stat-label">待核销</div>
        </div>
        <div className="stat-tile">
          <div className="stat-num green">{stats.redeemed}</div>
          <div className="stat-label">已核销</div>
        </div>
        <div className="stat-tile">
          <div className="stat-num red">{stats.expired}</div>
          <div className="stat-label">已过期</div>
        </div>
      </div>

      {/* Search & Backup Export/Import */}
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={15}
              color="#8c9690"
              style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              className="text-input"
              style={{ width: '100%', height: 40, paddingLeft: 32, fontSize: 13 }}
              placeholder="搜券码 / 技师 / 编号..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="record-btn"
            style={{ height: 40, display: 'inline-flex', alignItems: 'center', gap: 3 }}
            title="导出备份 JSON"
          >
            <Download size={14} /> 备份
          </button>
          <label
            className="record-btn"
            style={{ height: 40, display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'pointer' }}
            title="从 JSON 恢复数据"
          >
            <Upload size={14} /> 恢复
            <input type="file" accept="application/json,.json" onChange={handleImport} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="filter-pills">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`pill ${filter === f.key ? 'active' : ''}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="empty-state">加载中...</div>
      ) : vouchers.length === 0 ? (
        <div className="empty-state">
          {filter === 'used' ? '暂无发券记录，去「发券」页生成第一张吧' : '暂无符合条件的券码'}
        </div>
      ) : (
        vouchers.map((v) => {
          const badge = getBadge(v);
          return (
            <div key={v.code} className="record-item">
              {v.technicianAvatar ? (
                <img
                  src={v.technicianAvatar}
                  alt={v.technicianName}
                  className="tech-avatar"
                  style={{ width: 42, height: 42 }}
                />
              ) : (
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: '50%',
                    background: '#ece7dd',
                    color: '#7a827d',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  #{String(v.index).padStart(3, '0')}
                </div>
              )}

              <div className="record-meta">
                <div className="record-top">
                  <span className="record-code">{v.code}</span>
                  <span className={`status-badge ${badge.cls}`}>{badge.text}</span>
                </div>
                {v.status === 'available' ? (
                  <div className="record-sub">
                    本地码表第 {String(v.index).padStart(3, '0')} 号 · 尚未发放
                  </div>
                ) : (
                  <div className="record-sub">
                    {v.technicianName} · {v.serviceName} {v.duration}
                    <br />
                    {v.status === 'redeemed'
                      ? `核销于 ${formatDateTime(v.redeemedAt)}`
                      : `有效期至 ${formatDateDots(v.expiresAt)}`}
                  </div>
                )}
              </div>

              {v.status !== 'available' && (
                <button
                  type="button"
                  className="record-btn"
                  onClick={() => onPreviewVoucher(v)}
                >
                  <Eye size={13} style={{ verticalAlign: -2, marginRight: 3 }} />
                  券图
                </button>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
