import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Settings2,
  Sparkles,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client';
import type { StoreConfig, Technician, VoucherRecord, VoucherStats } from '../types';
import { playFeedback } from '../utils/feedback';

interface IssueTabProps {
  config: StoreConfig;
  technicians: Technician[];
  stats: VoucherStats;
  onIssued: (voucher: VoucherRecord, stats: VoucherStats) => void;
  onOpenManage: () => void;
  onToast: (msg: string) => void;
}

export function IssueTab({
  config,
  technicians,
  stats,
  onIssued,
  onOpenManage,
  onToast,
}: IssueTabProps) {
  const [selectedTechId, setSelectedTechId] = useState<string>(technicians[0]?.id || '');
  const [issuing, setIssuing] = useState(false);

  const effectiveTechId = technicians.some((t) => t.id === selectedTechId)
    ? selectedTechId
    : technicians[0]?.id || '';

  const selectedTech = technicians.find((t) => t.id === effectiveTechId);

  const today = new Date();
  const expirePreview = new Date(today);
  expirePreview.setDate(expirePreview.getDate() + (config.defaultValidityDays || 10));
  const expireText = `${expirePreview.getFullYear()}.${String(expirePreview.getMonth() + 1).padStart(
    2,
    '0'
  )}.${String(expirePreview.getDate()).padStart(2, '0')}`;

  const handleIssue = async () => {
    if (stats.exhausted) {
      onToast('300 个券码已全部发完，无法继续发券');
      return;
    }
    if (!effectiveTechId) {
      onToast('请先选择技师');
      return;
    }
    setIssuing(true);
    try {
      const res = await api.issueVoucher(effectiveTechId);
      if (res.ok && res.voucher && res.stats) {
        playFeedback('success');
        onIssued(res.voucher, res.stats);
      } else {
        playFeedback('error');
        onToast(res.message || '发券失败');
      }
    } catch (err) {
      playFeedback('error');
      onToast((err as Error).message);
    } finally {
      setIssuing(false);
    }
  };

  const gridClass = technicians.length === 3 ? 'tech-grid' : 'tech-grid cols-2';

  return (
    <div>
      {stats.exhausted && (
        <div className="exhausted-banner">
          <AlertTriangle size={34} color="#b84237" />
          <h3>300 个密码已全部发放完毕</h3>
          <p>
            本地密码表已用尽，发券功能已自动失效。
            <br />
            之前已发出且仍在 10 天有效期内的体验券，仍可切到「验券」页正常扫码核销。
          </p>
        </div>
      )}

      {/* Default service info */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Sparkles size={16} color="#a87b4b" />
            默认发券礼遇
          </h2>
          <span style={{ fontSize: 11.5, color: '#9e8770' }}>一券一码</span>
        </div>
        <div className="service-summary">
          <div className="service-pill">
            <div className="service-pill-label">专享体验项目</div>
            <div className="service-pill-value">{config.defaultServiceName}</div>
            <div className="service-pill-sub">{config.defaultDuration}</div>
          </div>
          <div className="service-pill">
            <div className="service-pill-label">礼券有效期</div>
            <div className="service-pill-value">{config.defaultValidityDays} 日内有效</div>
            <div className="service-pill-sub" style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <CalendarClock size={12} /> 至 {expireText}
            </div>
          </div>
        </div>
      </div>

      {/* Technician studio portrait selector */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <UserCheck size={16} color="#462e16" />
            选择服务技师
          </h2>
          <button type="button" className="link-btn" onClick={onOpenManage}>
            <Settings2 size={14} /> 修改姓名 / 管理
          </button>
        </div>

        <div className={gridClass}>
          {technicians.map((tech) => {
            const selected = tech.id === effectiveTechId;
            return (
              <button
                key={tech.id}
                type="button"
                className={`tech-card ${selected ? 'selected' : ''}`}
                onClick={() => setSelectedTechId(tech.id)}
              >
                <div className="tech-portrait-wrap">
                  <img src={tech.avatar} alt={tech.name} className="tech-portrait" />
                </div>
                <div className="tech-info">
                  <div className="tech-name">{tech.name}</div>
                  <div className="tech-title">{tech.title}</div>
                </div>
                {selected && (
                  <span className="tech-check">
                    <Check size={12} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Action */}
      <button
        type="button"
        className="primary-btn"
        disabled={stats.exhausted || issuing || !selectedTech}
        onClick={handleIssue}
      >
        <Ticket size={19} />
        {stats.exhausted
          ? '300 张礼券已全部发完（已失效）'
          : issuing
          ? '正在绘制高清礼券图片...'
          : `生成体验礼券（${selectedTech?.name || '未选'}）`}
      </button>

      <p
        style={{
          textAlign: 'center',
          fontSize: 12,
          color: '#9e8770',
          marginTop: 12,
          lineHeight: 1.6,
        }}
      >
        发券将从本地 300 码表中取出唯一密码，生成青丘定制高清海报图，
        <br />
        支持一键保存或手机长按存入相册发送给顾客。
      </p>
    </div>
  );
}
