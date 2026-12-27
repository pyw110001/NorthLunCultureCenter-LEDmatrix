# 北仑文化中心 LED Matrix · 三维映射模拟器

[![GitHub Pages](https://github.com/pyw110001/NorthLunCultureCenter-LEDmatrix/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/pyw110001/NorthLunCultureCenter-LEDmatrix/actions/workflows/deploy-pages.yml)

**[打开三维模拟器](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/)**　·　[互动 STUDIO](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=field)　·　[实拍采样夜景](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?video=Onsite&view=street&night)　·　[鸟瞰全景](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?view=aerial)　·　[二维照片工作台](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?photo)

把视频、共享窗口或互动光效映射到北仑文化中心的 **1,749 根模拟灯带**上。拖动相机，从沿街正面转到露台、屋顶和背面，检查图案在弧形立面上的位置、接缝与遮挡。

[![潮汐光谱映射到北仑文化中心外立面，模拟器自由视角实截](docs/simulator.png)](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/)

## 第一次看效果

1. 打开[视频映射](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/)，默认播放“潮汐光谱”。左键拖动旋转，右键拖动平移，滚轮缩放。触屏用单指旋转、双指平移或缩放。
2. 按 **2** 看沿街正面，按 **3** 看鸟瞰，按 **7** 检查背面。打开“自动环视”可连续观看一圈。用环境菜单切换暮色和深夜，或单独隐藏树木、周边建筑。
3. 点击右上角的“项目对照与模型下载”，切到“现场视频”。暂停后点击 **在模型中查看此帧**，三维场景会跳到对应时刻。点击右栏“实拍对照”，可在现场原片和提取的灯幕之间切换。

<details>
<summary>查看实拍与三维模型的同步对照</summary>

![同一时刻的夜间三维模拟和实拍小窗](docs/onsite.png)

[现场灯幕](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?video=Onsite&view=street&night) 保留了原片 212 帧的时序和片尾的蓝色画面。采样来自单一街景机位，树冠与灯杆遮挡处局部留空。背面在正面投影模式下保持熄灭。

</details>

## VIDEO MAPPING

拖入本地视频，或点击“导入视频”。推荐使用 H.264 MP4 或 WebM。播放器支持暂停、定位、循环、倍速、静音与音量调整。内置演示片均无声。若新文件无法解码，上一段可播放的视频会保留。

| 映射方式 | 适用内容 | 核对方法 | 2038 × 800 透明模板 |
| --- | --- | --- | --- |
| 环绕展开 | 连续光带、整圈动画、互动效果 | 按弧长横向展开，分岔点对齐，按标高纵向采样。用环视检查接缝 | [环绕 PNG](docs/wrap-2038x800.png) |
| 正面投影 | 沿街画面、现场采样 | 从固定街景机位投射，剔除背向和被遮挡的灯带。旋转观察相机时图案位置不变 | [正投 PNG](docs/front-2038x800.png) |

- **内置片库**　[潮汐光谱](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?video=Tide)、[金龙贺岁](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?video=DragonV2)、[球类飞驰](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?video=FlightV2) 和 [光之上升](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?video=Rise) 默认环绕。现场灯幕和桌面捕获默认正投。
- **画面定位**　在右栏调整缩放、水平和垂直偏移、亮度及光晕。导入本地视频后，可选“铺满格栅”“等比覆盖”或“完整显示”。
- **模板制作**　白色表示立面可覆盖区域。换源或调整映射后，打开 **原画 → 映射范围**，点击下载按钮保存当前透明 PNG。长边上限 4096 像素。原画截图不包含引导蒙版。
- **桌面捕获**　经浏览器允许后选择独立的素材窗口或标签页。拖动白框或输入 X/Y，取景输出固定为 2038 × 800。来源尺寸不足时会按目标比例取最大区域并放大。切换到互动模式会停止共享。

## 互动 STUDIO

选择 **交互**，在三维幕墙、原画或右侧小窗操作。按 **C** 或点击 **旋转** 调整机位，再切回交互。六个实时效果沿用[上海国际体操中心项目](https://github.com/pyw110001/SHANGHAI-INTERNATIONAL-GYMNASTICS-CENTER/tree/a4adb1bded192171d3bb2c4b52ed72d202fb1924)的交互逻辑，重新适配北仑的曲面格栅和鼠标拾取坐标。

[![互动 STUDIO 实截，粒子流场的极光预设](docs/studio.png)](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=field)

| 在线效果 | 操作 |
| --- | --- |
| [粒子流场](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=field) | **漂流、旋涡、极光、星轨、原始** 五种预设。移动扰动，按住吸引。“原始”可拖动交互圆盘，双击或按 Home 回中 |
| [流光粒子](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=fluid) | 左键吸引，右键推散。可调色温、重力、黏度、粒径和数量 |
| [色彩粒子场](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=chroma) | 左键吸引，右键爆散。可拖入 25 MB 以内的 JPG、PNG、WebP 图片或导入本地音频，调整取色与音频响应 |
| [微光格栅](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=micro-slats) | 移动留下光迹，单击激起波纹 |
| [螺旋光轨](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=line-spiral) | 移动牵引光线，单击释放光波 |
| [辉光指针](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/?interactive=glow-cursor) | 移动绘光，单击绽放 |

推荐使用启用硬件加速并支持 WebGL 2 的桌面 Chrome 或 Edge。WebGPU 不可用时，流光粒子和粒子流场可使用 2D 兼容模式，密度和运动细节会有差异。画面不流畅时可先降低画质。用户导入的媒体和共享画面只在浏览器中处理，刷新后需重新选择。

## 演示快捷键

| 按键 | 功能 |
| --- | --- |
| `1` `2` `3` `4` | 自由视角、街景正面、鸟瞰全景、广场人视 |
| `5` `6` `7` `8` | 露台近景、东侧立面、建筑背面、屋顶俯视 |
| `R` / `N` | 恢复所选机位 / 切换暮色与深夜 |
| `C` / 空格 | 互动模式切换交互与旋转 / 画面获得焦点时播放或暂停 |
| `P` / `H` / `F` | 收放参数 / 隐藏界面 / 全屏演示 |

## 模型与精度

[Blender 工程](blender/Beilun.blend) · [网页 GLB](public/models/beilun.glb) · [格栅明细 CSV](blender/fins.csv) · [模型维护](docs/模型维护.md) · [照片工作台说明](docs/照片工作台.md)

建筑取自 `220513_北仑建筑模型.3dm`。按一根外层格栅对应一根虚拟灯带建模，上层闭环 608 根，中间开口段 371 根，下层闭环 770 根。格栅表保留 Rhino 对象索引、GUID、端点标高、法线、宽度与弧长。门厅、玻璃、台阶和景观独立着色。

需要导入 Blender 或其他三维软件时，可在模拟器右上角“项目对照与模型下载”选择 **通用 GLB**。网页 GLB 需要 Meshopt 解码器。视频、互动、环境着色及光晕由网页实时渲染。

**适用范围**　用于检查图案构图、连续性和多角度遮挡。街景机位依据照片与实拍估计，环境光、远景和部分绿化为演示模拟。现场投放前仍需核对实际灯位、像素走线、控制器地址和配光数据。

## 本机运行与离线使用

使用 Node.js 22.12+ 或 24。Windows 可双击 [启动项目.cmd](启动项目.cmd)，也可以在仓库根目录执行以下命令。

```powershell
npm.cmd ci
npm.cmd run dev
```

打开 [本机模拟器](http://127.0.0.1:4186/)。线上链接的查询参数也适用于本机，例如 [深夜街景](http://127.0.0.1:4186/?view=street&night)。运行现成模拟器无需 Rhino、Blender、Python 或 FFmpeg。

| 命令 | 输出或检查 |
| --- | --- |
| `npm.cmd run build` | 生成 `dist/` 静态站点，通过 HTTP 服务访问 |
| `npm.cmd run build:pages` | 为 `/NorthLunCultureCenter-LEDmatrix/` 子路径构建 |
| `npm.cmd run build:portable` | 生成可单独复制、双击打开的 `release/北仑文化中心-三维映射模拟器.html` |
| `npm.cmd run check:model` | 对照 CSV 验证 1,749 根灯带的位置、法线、UV 和接缝 |

**制作完整演示包**　先安装桌面 Chrome、Python 和下列依赖。打包命令会在断网的浏览器上下文中验证离线文件，导出两种模板和通用 GLB，再生成 `release/北仑文化中心-演示与模型.zip`。

```powershell
python -m pip install Pillow numpy playwright
npm.cmd run check:assets
npm.cmd run package:delivery
```

已有单文件版时可用 `npm.cmd run check:web -- --browser msedge` 验证 Edge。使用 `--no-webgpu` 测试兼容路径，或使用 `--url http://127.0.0.1:4186/` 检查本机服务。

`main` 分支推送后由 [GitHub Actions](https://github.com/pyw110001/NorthLunCultureCenter-LEDmatrix/actions/workflows/deploy-pages.yml) 校验照片资源与模型，构建并部署到 [GitHub Pages](https://pyw110001.github.io/NorthLunCultureCenter-LEDmatrix/)。原始 `input/`、本机测试媒体、依赖缓存及 `release/` 产物不在仓库中。重新从 Rhino 原件转换时需自行提供同版文件。模型生成、网页渲染与互动逻辑分别位于 [blender](blender/)、[src/scene](src/scene/) 和 [src/interactive](src/interactive/)。

[现场演示说明](docs/现场演示.txt) · [环境素材](docs/环境素材.md) · [素材来源和第三方声明](public/licenses/project.md)
