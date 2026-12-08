# 云栖头疗 · 本地发券与扫码验券（免服务器 PWA 手机版）

支持 **iPhone (iOS)** 与 **安卓 (Android)** 通用的纯前端离线 PWA 应用：内置 300 条唯一密码表，数据持久化在手机本地浏览器，无需自建服务器、无需电脑开机，添加到手机主屏幕后断网也能发券和扫码核销。

## 10 秒上线到免费 HTTPS（手机直接打开并调用摄像头）

项目已构建打包好可直接上传的发布文件：
- **静态构建目录**：`dist/`
- **一键部署压缩包**：`release/头疗验券-PWA部署包.zip`

### 推荐方式 A：Netlify Drop（最简单，10 秒拿到免费 HTTPS 链接）
1. 电脑浏览器打开 https://app.netlify.com/drop
2. 直接把 `release/头疗验券-PWA部署包.zip`（或整个 `dist/` 文件夹）拖进页面
3. 上传完成立即获得一个 `https://xxx.netlify.app` 永久链接

### 推荐方式 B：Cloudflare Pages（国内访问更稳）
1. 登录 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Direct Upload**
2. 上传 `release/头疗验券-PWA部署包.zip` 或 `dist/` 文件夹即可获得免费 HTTPS 域名

### 推荐方式 C：阿里云 OSS / 腾讯云 COS / 自有 Nginx 服务器
- 将 `dist/` 目录内全部文件上传至静态网站根目录并开启 HTTPS 即可。

## 手机端安装到桌面（像原生 App 一样使用）
拿到 HTTPS 链接后，用手机自带浏览器打开：
- **iPhone**：用 **Safari** 打开 → 点击底部「分享」按钮 → 选择 **「添加到主屏幕」**
- **安卓**：用 **Chrome / Edge / 系统浏览器** 打开 → 点击菜单 → 选择 **「添加到主屏幕」** 或 **「安装应用」**

> 注意：请始终使用同一台手机的同一个桌面图标/浏览器打开，发券进度、300 码核销状态与新增技师会持久保存在本机。建议定期在 **「记录 / 码表」** 页点击 **「备份」** 导出 JSON 文件妥善保存。

## 本地重新构建与打包命令

```bash
# 本地开发预览
npm run dev

# 构建并重新生成 release/头疗验券-PWA部署包.zip
npm run package:pwa
```
