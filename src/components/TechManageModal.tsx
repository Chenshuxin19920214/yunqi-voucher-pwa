import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, ImagePlus, Pencil, Plus, Store, Trash2, X } from 'lucide-react';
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

  // Add new technician form
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | undefined>(undefined);

  // Inline edit existing technician state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editAvatar, setEditAvatar] = useState<string | undefined>(undefined);

  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const readImageFile = (file: File, onLoaded: (url: string) => void) => {
    if (file.size > 6 * 1024 * 1024) {
      onToast('图片请控制在 6MB 以内');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoaded(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    readImageFile(file, setAvatarDataUrl);
  };

  const handleEditFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    readImageFile(file, setEditAvatar);
  };

  const startEdit = (tech: Technician) => {
    setEditingId(tech.id);
    setEditName(tech.name);
    setEditTitle(tech.title);
    setEditAvatar(undefined);
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim()) {
      onToast('技师姓名不能为空');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.updateTechnician(id, {
        name: editName.trim(),
        title: editTitle.trim(),
        avatarDataUrl: editAvatar,
      });
      if (res.ok) {
        onUpdated({ technicians: res.technicians });
        setEditingId(null);
        setEditAvatar(undefined);
        onToast('技师资料已更新');
      } else {
        onToast(res.message || '更新失败');
      }
    } catch (err) {
      onToast((err as Error).message);
    } finally {
      setSubmitting(false);
    }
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
        title: title.trim() || '养生技师',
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
        if (editingId === tech.id) setEditingId(null);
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

        {/* Existing list first so renaming is effortless */}
        <div className="card-title" style={{ marginBottom: 10 }}>
          当前技师（点右侧铅笔可直接改名）
        </div>
        <div style={{ marginBottom: 16 }}>
          {technicians.map((tech) => {
            const isEditing = editingId === tech.id;
            if (isEditing) {
              return (
                <div
                  key={tech.id}
                  className="card"
                  style={{ boxShadow: 'none', padding: 12, marginBottom: 8, background: '#f7efe3' }}
                >
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 10 }}>
                    <label
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        border: '2px solid #a87b4b',
                        cursor: 'pointer',
                        flexShrink: 0,
                        position: 'relative',
                      }}
                      title="点击更换头像"
                    >
                      <img
                        src={editAvatar || tech.avatar}
                        alt={tech.name}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          objectPosition: '50% 18%',
                        }}
                      />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleEditFileChange}
                        style={{ display: 'none' }}
                      />
                    </label>
                    <div style={{ flex: 1, display: 'grid', gap: 7 }}>
                      <input
                        className="text-input"
                        style={{ height: 38, background: '#ffffff' }}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="技师姓名"
                      />
                      <input
                        className="text-input"
                        style={{ height: 38, background: '#ffffff' }}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="头衔，如：首席头疗师"
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="primary-btn"
                      style={{ minHeight: 38, fontSize: 13 }}
                      disabled={submitting}
                      onClick={() => handleSaveEdit(tech.id)}
                    >
                      <Check size={15} /> 保存修改
                    </button>
                    <button
                      type="button"
                      className="secondary-btn"
                      style={{ minHeight: 38, width: 92, fontSize: 13 }}
                      onClick={() => setEditingId(null)}
                    >
                      取消
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div key={tech.id} className="tech-manage-row">
                <img src={tech.avatar} alt={tech.name} className="tech-avatar" />
                <div className="tech-info" style={{ textAlign: 'left' }}>
                  <div className="tech-name">{tech.name}</div>
                  <div className="tech-title">{tech.title}</div>
                </div>
                <button
                  type="button"
                  className="icon-action-btn"
                  onClick={() => startEdit(tech)}
                  aria-label={`编辑 ${tech.name}`}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  className="danger-icon-btn"
                  onClick={() => handleDelete(tech)}
                  disabled={submitting || technicians.length <= 1}
                  aria-label={`删除 ${tech.name}`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>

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
                border: '1.5px dashed #a87b4b',
                background: '#f5e9d8',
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

        {/* Store settings */}
        <form onSubmit={handleSaveStore} className="card" style={{ boxShadow: 'none' }}>
          <div className="card-title" style={{ marginBottom: 10 }}>
            <Store size={16} /> 门店品牌文字
          </div>
          <div className="field">
            <label>门店名称</label>
            <input
              className="text-input"
              style={{ width: '100%' }}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="例如：青丘"
            />
          </div>
          <div className="field">
            <label>品牌副标</label>
            <input
              className="text-input"
              style={{ width: '100%' }}
              value={storeSubtitle}
              onChange={(e) => setStoreSubtitle(e.target.value)}
              placeholder="例如：东方养生 · SPA · 采耳"
            />
          </div>
          <button className="secondary-btn" type="submit" disabled={submitting}>
            保存门店设置
          </button>
        </form>

        {/* PWA Install Tip */}
        <div
          className="card"
          style={{
            boxShadow: 'none',
            background: '#f5ece0',
            borderColor: 'rgba(168, 123, 75, 0.32)',
            fontSize: 12,
            lineHeight: 1.65,
            color: '#674e36',
          }}
        >
          <strong style={{ display: 'block', marginBottom: 4, color: '#3c2612', fontSize: 13 }}>
            添加到手机桌面（免下载、离线可用）
          </strong>
          • <strong>iPhone (Safari)</strong>：点底部「分享」图标 →「添加到主屏幕」
          <br />• <strong>安卓 (Chrome / Edge)</strong>：点右上角菜单 →「添加到主屏幕 / 安装应用」
          <br />• 数据保存在当前手机本地，建议定期在「记录 / 码表」页点击「备份」。
        </div>
      </div>
    </div>
  );
}
