# NorthLunCultureCenter-LEDmatrix

北仑文化中心灯带视频映射工作台。上传本地视频，将画面映射到建筑真实竖向灯带；保留灯带间隙、横向构件和树木遮挡。

[在线体验](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/) · [源代码](https://github.com/pyw110001/NorthLunCultureCenter-LEDmatrix) · [部署状态](https://github.com/pyw110001/NorthLunCultureCenter-LEDmatrix/actions/workflows/deploy-pages.yml)

![GitHub Pages](https://github.com/pyw110001/NorthLunCultureCenter-LEDmatrix/actions/workflows/deploy-pages.yml/badge.svg)

![灯带映射工作台预览](docs/preview.png)

## 功能

| 功能 | 说明 |
| --- | --- |
| 精细灯带蒙版 | 基于5712×4284原图，逐条灯带Alpha与抗锯齿边缘，保留建筑遮挡 |
| 本地视频映射 | 浏览器解码，按比例覆盖立面，支持缩放、水平和垂直位置调整 |
| 灯光模拟 | 亮度、柔光与原灯压制独立调节 |
| 播放与声音 | 播放、暂停、跳转、循环、静音和0—100%音量；默认开启声音、80%音量 |
| 检查与导出 | 原图／效果／蒙版切换，蒙版放大和平移，5712×4284截图与透明PNG下载 |
| 极简桌面界面 | 黑灰配色、GSAP面板过渡与悬停反馈，可收起参数，全屏预览 |

推荐使用桌面Chrome／Edge，窗口宽度1280px及以上。视频文件仅通过浏览器Object URL读取，不发送到服务器；访问在线版会从GitHub Pages加载应用和建筑场景资产。

技术栈：React、TypeScript、Vite、Canvas 2D、GSAP；蒙版工具使用Python、Pillow、NumPy、OpenCV与SciPy。

## 启动

需要 Node.js **22.12+ 或 24+**，Windows Chrome / Edge。仅面向桌面端，推荐窗口宽度1280px及以上；窗口缩小后仍保持左右工作台布局。

```powershell
npm ci
npm run dev
```

打开 <http://127.0.0.1:4186>。也可以双击 `启动项目.cmd`；首次运行自动安装锁定的依赖。端口被占用时会明确退出，不会自动换端口。

生产构建与本地预览：

```powershell
npm run build
npm run preview
```

`npm run build` 生成的 `dist/` 是静态网站，可部署在静态HTTP服务的根目录。不要直接双击 `index.html`，浏览器需要从 HTTP 服务读取场景资源。本项目没有后端、外部字体、分析追踪或媒体上传接口。

## GitHub Pages部署

仓库的 `main` 分支推送会自动运行 `.github/workflows/deploy-pages.yml`：安装锁定依赖、校验场景资产、完成TypeScript检查、构建并部署到GitHub Pages。也可在Actions页面手动运行。

```powershell
npm run build:pages
```

Pages构建使用 `/NorthLunCultureCenter-LEDmatrix/` 作为资源路径，输出仍为 `dist/`；本地 `npm run dev` 继续使用根路径。部署地址：

<https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/>

若复用到其他仓库，需要修改 `build:pages` 中的仓库路径，并在仓库Settings → Pages中将Source设为GitHub Actions。部署仅需GitHub自动提供的 `GITHUB_TOKEN`，不需要配置个人令牌。

## 操作

1. 选择或拖入本地视频。推荐 H.264 MP4 或 WebM；MOV、HEVC 等格式是否支持取决于浏览器及系统解码器。不支持时会显示错误，可重新选择视频。
2. 视频读取后停在真实首帧，点击画面下方的播放键开始。可暂停、拖动进度、取消／开启循环。播放默认开启声音、音量80%；底部扬声器按钮切换静音，音量滑杆调节0—100%。静音后再次开启会恢复之前的音量，拖动音量滑杆也会开启声音。换片保留音量与静音设置，收起参数面板不影响声音。源视频需包含浏览器能够解码的音轨。
3. 用缩放、水平位置、垂直位置调整内容。默认保持视频比例，居中覆盖发光立面区域；超出的内容裁切。位置数值以立面宽高的百分比表示。缩小或移开视频后，未覆盖部分显示压暗后的立面。
4. 亮度控制视频发光强度；柔光只加入小半径低强度光晕，保留灯带间隙。原灯压制默认100%，可降低以保留更多照片原有灯光。重置映射仅重置视频的位置和缩放。
5. “原图”查看未修改照片；“蒙版检查”查看白色灯带与透明棋盘背景，支持滚轮／按钮缩放、拖动、“原始像素1:1”和适应画面。
6. “截图”始终导出当前视频帧与建筑的合成图，**5712×4284 PNG**，不包含界面或检查棋盘；无视频时导出原图。导出会暂时暂停视频，完成后恢复之前的播放状态。
7. “下载蒙版”导出 **5712×4284 RGBA PNG**，RGB为白色、Alpha为灯带覆盖率，其余区域透明，与原图直接对齐。

界面采用黑灰极简工作台：预览模式使用细线标签，视频导入和素材预览合并为一个区域，参数数值直接显示在滑杆上方。右上角可收起／展开参数面板，播放位置和当前素材会保留。侧栏使用GSAP约0.48秒的滑动淡入／淡出，预览与播放栏通过Flip同步过渡，连续点击会从当前画面反向衔接。模式下划线约0.3秒移动；按钮有轻微悬停、按压与键盘焦点反馈，素材框和滑杆也有悬停反馈。系统开启“减少动态效果”后跳过位移和缩放过渡。

全屏按钮显示完整桌面工作台，按 Esc 退出。画面与参数面板始终保持左右布局；较矮窗口中参数面板可独立滚动，不切换为手机布局。

## 资产与重建

`public/scene/original.jpg` 保存5712×4284原始夜景照片。其他资源均由原图确定性计算生成，不使用AI重绘建筑。

- `led-mask.png`：逐像素灯带Alpha，含抗锯齿边缘及真实间隙。
- `neutral.jpg`：针对原有发光像素及邻近光晕压暗的背景。浏览器只在建筑裁切区域内混合这一层，建筑以外仍使用原图。
- `facade-clip.png`：建筑边界／遮挡裁切层，限制背景修正与轻微柔光。
- `scene.json`：原图尺寸与视频映射范围。

安装Python图像依赖后，可完整重建：

```powershell
python -m pip install -r tools/requirements.txt
npm run assets
```

脚本 `tools/generate_assets.py` 配合 `tools/stripe_tracing.py` 使用局部优势亮线作种子，沿竖向中心线连接暗部，仅重建灯带发光核心。实际半高宽测量、分支反光剔除、亚像素抗锯齿与端点延伸避免把玻璃反光、光晕和整片格栅面选入。屋顶弯头另在原图的窄边缘带内识别；暗色横梁和前景树叶继续遮挡灯带。

`tools/mask-config.json` 保存人工描绘的建筑包络、横向接缝、遮挡校正与追踪参数，坐标基准为1824×1368，运行时转换到原图尺寸。改变生成参数后刷新网页；场景带内容版本号，预览和下载均按版本加载，避免复用旧蒙版。渲染范围自动包含修正后的端点。

其中 `manualCorrections` 保存用户标注的定点修正：中部和右侧两个暗部区域按上层与前层立面的实际灯带位置分别校准，共79条几何路径。后层小三角灯带按最新标注恢复（`roofTrim` 为 `null`）。`tools/manual_corrections.py` 按校准路径重建发光核心，保留透明间隙与横向构件，不再因拍摄时该处偏暗而产生缺口。

`edgeRefinements` 与 `tools/edge_refinements.py` 负责标注中的顶部圆角、右侧上沿和端头：外轮廓按原图重新描定，在窄边缘带中补足实际发光像素，同时单独压低原照片白边。这样视频颜色能够覆盖到边缘，而不是叠在原本发白的背景之上；右端两个墙面之间的真实空隙仍透明。

## 技术说明

React + TypeScript + Vite，Canvas 2D合成。预览使用缩小的背景资源和限定在立面区域的离屏画布；蒙版检查使用原尺寸蒙版。视频以 `requestVideoFrameCallback` 更新，旧浏览器退回 `requestAnimationFrame`。暂停、跳转和调整参数会重绘。截图使用同一合成器与原尺寸资产，并在点击时冻结源视频帧。

模拟基于一张已拍摄、已经曝光的照片。原灯压制无法恢复过曝像素的真实材质；照片中少量固定屋顶反光、建筑照明和室内亮部仍属于背景。它是照片效果预览，不是灯具布点／DMX控制或建筑曲面展开工具。

```powershell
npm run typecheck
npm run check:assets
npm run build
```

参考视频仅用于观察实体格栅效果；未把该视频或临时验收素材打包到应用。依赖缓存、构建产物和临时截图由 `.gitignore` 排除。本地版从本机服务、在线版从GitHub Pages读取静态资源；用户视频均通过Object URL本地解码，换片时会释放旧URL。

## 项目结构

```text
src/                     React组件、视频控制和Canvas合成器
public/scene/            原图、灯带蒙版、压暗背景、建筑裁切和版本元数据
tools/                   可重建蒙版的Python工具与人工校正数据
docs/preview.png         工作台截图
.github/workflows/       GitHub Pages自动校验与发布流程
启动项目.cmd              Windows一键启动
```

上传内容包含运行源码、锁文件、原始建筑照片、处理资产和生成工具。用户视频、参考视频、音频、依赖目录、构建产物、环境变量文件和本机测试缓存均排除在仓库外。截图中的视频仅用于展示交互，应用不捆绑该视频。
