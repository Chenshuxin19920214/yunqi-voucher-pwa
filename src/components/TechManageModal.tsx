import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ImagePlus, Plus, Store, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import type { StoreConfig, Technician } from '../types';

interface TechManageModalProps {
  open: boolean;
  config: StoreConfig;
  technicians: Technician[];
  onClose: () => void;
  onUpdated: (next: { config?: StoreConfig; technicians?: Technician[] }) => void;
  onToast: (msg: string) => void;
}

export function TechManageModal({
  open,
  config,
  technicians,
  onClose,
  onUpdated,
  onToast,
}: TechManageModalProps) {
  const [storeName, setStoreName] = useState(config.storeName);
  const [storeSubtitle, setStoreSubtitle] = useState(config.storeSubtitle);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onToast('图片请控制在 4MB 以内');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveStore = async (e: FormEvent) => {
    e.preventDefault();
    if (!storeName.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.updateConfig({ storeName, storeSubtitle });
      if (res.ok) {
        onUpdated({ config: res.config });
        onToast('门店信息已保存');
      }
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTech = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onToast('请输入技师姓名');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.addTechnician({
        name: name.trim(),
        title: title.trim() || '头疗技师',
        avatarDataUrl,
      });
      if (res.ok) {
        onUpdated({ technicians: res.technicians });
        setName('');
        setTitle('');
        setAvatarDataUrl(undefined);
        onToast(`已添加技师「${res.technician.name}」`);
      } else {
        onToast(res.message || '添加失败');
      }
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (tech: Technician) => {
    if (technicians.length <= 1) {
      onToast('至少保留一位技师');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.deleteTechnician(tech.id);
      if (res.ok) {
        onUpdated({ technicians: res.technicians });
        onToast(`已删除「${tech.name}」`);
      } else {
        onToast(res.message || '删除失败');
      }
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>门店与技师管理</h3>
          <button className="close-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        {/* PWA Install Tip */}
        <div
          className="card"
          style={{
            boxShadow: 'none',
            background: '#f5efe4',
            borderColor: 'rgba(198, 159, 97, 0.35)',
            fontSize: 12,
            lineHeight: 1.65,
            color: '#5a4a35',
          }}
        >
          <strong style={{ display: 'block', marginBottom: 4, color: '#2b4a3e', fontSize: 13 }}>
            添加到手机桌面（免下载、离线可用）
          </strong>
          • <strong>iPhone (Safari)</strong>：点底部「分享」图标 →「添加到主屏幕」
          <br />• <strong>安卓 (Chrome / Edge)</strong>：点右上角菜单 →「添加到主屏幕 / 安装应用」
          <br />• 数据保存在当前手机浏览器本地，建议定期在「记录 / 码表」页点击「备份」。
        </div>

        {/* Store settings */}
        <form onSubmit={handleSaveStore} className="card" style={{ boxShadow: 'none' }}>
          <div className="card-title" style={{ marginBottom: 10 }}>
            <Store size={16} /> 门店券面信息
          </div>
          <div className="field">
            <label>门店名称</label>
            <input
              className="text-input"
              style={{ width: '100%' }}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="例如：云栖 · 东方头疗馆"
            />
          </div>
          <div className="field">
            <label>券面副标题</label>
            <input
              className="text-input"
              style={{ width: '100%' }}
              value={storeSubtitle}
              onChange={(e) => setStoreSubtitle(e.target.value)}
              placeholder="例如：专属体验礼券"
            />
          </div>
          <button className="secondary-btn" type="submit" disabled={submitting}>
            保存门店设置
          </button>
        </form>

        {/* Add technician */}
        <form onSubmit={handleAddTech} className="card" style={{ boxShadow: 'none' }}>
          <div className="card-title" style={{ marginBottom: 10 }}>
            <Plus size={16} /> 新增技师（头像自动压缩存本机）
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
            <label
              style={{
                width: 60,
                height: 60,
                borderRadius: '50%',
                border: '1.5px dashed #c69f61',
                background: '#f6ede0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              {avatarDataUrl ? (
                <img
                  src={avatarDataUrl}
                  alt="预览"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <ImagePlus size={22} color="#8b6532" />
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </label>
            <div style={{ flex: 1, display: 'grid', gap: 8 }}>
              <input
                className="text-input"
                style={{ height: 40 }}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="技师姓名（必填）"
              />
              <input
                className="text-input"
                style={{ height: 40 }}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="头衔，如：资深头疗师"
              />
            </div>
          </div>
          <button className="primary-btn" style={{ minHeight: 44, fontSize: 14 }} disabled={submitting}>
            <Plus size={16} /> 添加技师
          </button>
        </form>

        {/* Existing list */}
        <div className="card-title" style={{ marginBottom: 10 }}>
          当前技师列表（{technicians.length} 位）
        </div>
        {technicians.map((tech) => (
          <div key={tech.id} className="tech-manage-row">
            <img src={tech.avatar} alt={tech.name} className="tech-avatar" style={{ width: 42, height: 42 }} />
            <div className="tech-info">
              <div className="tech-name">{tech.name}</div>
              <div className="tech-title">{tech.title}</div>
            </div>
            <button
              type="button"
              className="danger-icon-btn"
              onClick={() => handleDelete(tech)}
              disabled={submitting || technicians.length <= 1}
              aria-label={`删除 ${tech.name}`}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
