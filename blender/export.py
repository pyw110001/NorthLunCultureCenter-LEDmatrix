"""Export the *saved* model, including the dedicated projection UV and optics."""
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[1]


def export():
    scene = bpy.context.scene
    assert scene.get("model_id") == "Beilun_220513", "Open the Beilun file before exporting."
    leds = [o for o in scene.objects if o.get("videoSurface")]
    assert {o.name for o in leds} == {"LED_Crown", "LED_Terrace", "LED_Base"}
    for o in leds:
        assert [a.name for a in o.data.uv_layers][:2] == ["LED_Unwrap", "LED_Optics"]
    target = ROOT / ".cache" / "beilun-raw.glb"
    target.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(target), export_format="GLB", export_extras=True,
        export_cameras=True, export_lights=False, export_animations=False,
        export_yup=True, export_normals=True, export_texcoords=True,
        export_materials="EXPORT", export_image_format="AUTO", export_apply=True,
        export_all_vertex_colors=False, export_unused_textures=True,
    )
    print(f"Written {target} ({target.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    export()
