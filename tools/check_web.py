"""Smoke-test the compiled simulator in Chrome or Edge with Python Playwright.

Runs against the standalone offline file by default. With --export-guides, save
the two neutral 2038 x 800 masks through the same controls used by a designer.
"""
import argparse
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
RELEASE = ROOT / 'release'
HTML = RELEASE / '北仑文化中心-三维映射模拟器.html'
SHOWS = ['Tide', 'Onsite', 'DragonV2', 'FlightV2', 'Rise']
EFFECTS = ['流光粒子', '色彩粒子场', '粒子流场', '微光格栅', '螺旋光轨', '辉光指针']
CAMERAS = ['free', 'street', 'aerial', 'plaza', 'terrace', 'east', 'back', 'top']


def check(page, options):
    problems = []
    page.on('pageerror', lambda exc: problems.append(str(exc)))
    page.on('response', lambda r: problems.append(f'{r.status} {r.url[:120]}') if r.status >= 400 else None)
    page.on('console', lambda m: problems.append(m.text[:350]) if m.type == 'error' else None)
    if options.url.startswith('file:'):
        page.context.set_offline(True)
        page.on('request', lambda r: problems.append(r.url[:150]) if r.url.startswith('http') else None)
    if options.no_webgpu:
        page.add_init_script("Object.defineProperty(Navigator.prototype,'gpu',{get:()=>undefined})")

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def label(name):
        return page.get_by_label(name, exact=True)

    def save(name):
        with page.expect_download() as dl:
            button(name).click()
        return Path(dl.value.path()).read_bytes()

    def frame():
        data = page.locator('.stage canvas').screenshot()
        return Image.open(BytesIO(data)).convert('RGB')

    def assert_different(a, b):
        diff = ImageChops.difference(a, b)
        assert diff.getbbox() is not None, "Expected a visibly different stage"
        assert max(c[1] for c in diff.getextrema()) >= 8

    page.set_default_timeout(15000)
    page.goto(options.url)
    page.locator('.stage canvas[data-ready=true]').wait_for(timeout=30000)
    button('暂停').click()
    picker = label('视频片库')
    assert picker.locator('option').evaluate_all('e=>e.map(i=>i.value)') == SHOWS
    assert label('机位').locator('option').evaluate_all('e=>e.map(i=>i.value)') == CAMERAS
    model_view = frame()
    label('机位').select_option('aerial')
    page.wait_for_timeout(200)
    assert_different(model_view, frame())
    label('机位').select_option('free')

    button('原画').click()
    raw = save('截图')
    button('映射范围').click()
    expect(label('映射范围蒙版')).to_be_visible()
    assert save('截图') == raw, 'The guide changed the captured media'
    masks = []
    for method in ['环绕展开', '正面投影']:
        button(method).click()
        page.wait_for_timeout(160)
        data = save('下载映射范围 PNG 模板')
        guide = Image.open(BytesIO(data))
        assert guide.size == (2038, 800) and guide.mode == 'RGBA'
        alpha = guide.getchannel('A')
        area = sum(alpha.histogram()[128:]) / (2038 * 800)
        assert .63 < area < .74, f'{method} unexpected mask area {area}'
        print(f'{method}  {guide.size}  {area:.2%}', flush=True)
        masks.append(alpha)
        if options.export_guides:
            dest = RELEASE / '模板'
            dest.mkdir(exist_ok=True, parents=True)
            (dest / (method + '-2038x800.png')).write_bytes(data)
    assert ImageChops.difference(*masks).getbbox()
    button('3D 场景').click()
    for key in SHOWS[1:]:
        picker.select_option(key)
        expect(picker).to_have_value(key)
        expect(button('暂停')).to_be_visible(timeout=15000)
        button('暂停').click()
        expect(button('正面投影' if key == 'Onsite' else '环绕展开')).to_have_attribute('aria-pressed', 'true')

    button('项目对照与模型下载').click()
    with page.expect_download() as dl:
        page.get_by_role('link', name='网页 GLB', exact=True).click()
    assert Path(dl.value.path()).read_bytes() == (ROOT / 'public/models/beilun.glb').read_bytes()
    with page.expect_download() as dl:
        button('通用 GLB').click()
    interchange = Path(dl.value.path()).read_bytes()
    assert interchange[:4] == b'glTF' and b'EXT_meshopt_compression' not in interchange[:90000]
    if options.export_guides:
        (RELEASE / '北仑文化中心-通用.glb').write_bytes(interchange)
    print('网页 GLB 与源文件一致，通用 GLB 已展开', flush=True)
    button('现场视频').click()
    record = label('北仑文化中心现场记录')
    record.evaluate("""v=>new Promise(r=>{
      v.pause(); v.addEventListener('seeked',r,{once:true}); v.currentTime=3.25
    })""")
    button('在模型中查看此帧').click()
    expect(picker).to_have_value('Onsite')
    expect(label('机位')).to_have_value('street')
    expect(button('播放')).to_be_visible()
    page.wait_for_function("""()=>{const v=document.querySelector('.site-reference')
       return v && v.readyState>=2 && Math.abs(v.currentTime-3.25)<.02}""")
    assert abs(float(label('播放进度').input_value()) - 3.25) < .02
    page.wait_for_timeout(300)
    front = frame()
    label('灯带开关').click()
    page.wait_for_timeout(200)
    assert_different(front, frame())
    label('机位').select_option('back')
    page.wait_for_timeout(300)
    back = frame()
    label('灯带开关').click()
    page.wait_for_timeout(300)
    assert ImageChops.difference(back, frame()).getbbox() is None, "Front projection leaks to rear"
    label('机位').select_option('free')
    print("5 组影片，实拍定位及正投背面检查通过", flush=True)

    button('互动 STUDIO').click()
    panel = page.locator('.studio-panel')
    expect(panel.locator('.effects button')).to_have_text(EFFECTS)
    for preset in ['漂流', '旋涡', '极光', '星轨', '原始']:
        panel.get_by_text(preset, exact=True).first.click()
    for effect in EFFECTS:
        panel.locator('.effects').get_by_text(effect, exact=True).click()
        page.wait_for_timeout(180)
        panel.locator('.spin').wait_for(state='hidden')
        page.wait_for_timeout(980)
        assert not page.locator('.status-error').count(), page.locator('.status-error').all_text_contents()
        start = frame()
        # The same pointer coordinates are resolved on the LED mesh, not the background.
        page.mouse.move(525, 440)
        page.mouse.down()
        page.mouse.move(751, 485, steps=15)
        page.mouse.up()
        page.wait_for_timeout(260)
        assert_different(start, frame())
        button('暂停').click()
        page.wait_for_timeout(550)
        frozen = frame()
        page.wait_for_timeout(200)
        assert ImageChops.difference(frozen, frame()).getbbox() is None, f'{effect} did not pause'
        button('播放').click()
        print(f'{effect}  运行与暂停通过', flush=True)

    page.set_viewport_size({'width': 390, 'height': 844})
    button('展开参数 (P)').click()
    expect(panel).to_be_visible()
    assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth')
    button('关闭参数').click(position={'x': 5, 'y': 30})
    expect(button('展开参数 (P)')).to_be_visible()
    assert not problems, '\n'.join(problems)
    print('移动抽屉检查通过，无页面错误', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default=HTML.as_uri())
    parser.add_argument('--browser', choices=('chrome', 'msedge', 'chromium'), default='chrome')
    parser.add_argument('--no-webgpu', action='store_true')
    parser.add_argument('--export-guides', action='store_true')
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel=args.browser, headless=True, args=['--enable-gpu', '--ignore-gpu-blocklist'])
        try:
            check(browser.new_page(viewport={'width': 1568, 'height': 1003}, device_scale_factor=1), args)
        finally:
            browser.close()
