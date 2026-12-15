shader_type spatial;
render_mode shading_model_toon, outline, cull_back;

uniform sampler2D fog_map : filter_linear, repeat_disable;
uniform sampler2D albedo_map : source_color, filter_linear, repeat_disable;

uniform vec4 albedo_tint = vec4(0.42, 0.62, 0.35, 1.0);
uniform vec4 rock_tint = vec4(0.55, 0.50, 0.44, 1.0);
uniform vec4 fog_color = vec4(0.02, 0.02, 0.03, 1.0);
uniform float height_scale = 7.0;

uniform vec4 fog_sources[16];
uniform int fog_source_count = 0;
uniform float fog_soft = 0.02;

uniform float debug_mode = 0.0;

varying vec3 v_world_pos;

void vertex() {
    // 地形节点在原点、无缩放，VERTEX 即世界坐标
    // （用 MODEL_MATRIX 在 CustomGeometry 上验证过拿不到正确值）
    v_world_pos = VERTEX;
}

void fragment() {
    float vis = 0.0;
    for (int i = 0; i < 16; i++) {
        if (i >= fog_source_count) break;
        vec4 s = fog_sources[i];
        if (s.w < 0.5) continue;
        float d = distance(UV, s.xy);
        vis = max(vis, 1.0 - smoothstep(s.z, s.z + fog_soft, d));
    }

    // 按世界高度做草 -> 岩石的渐变
    // 地形高度范围约 -4 ~ +7，映射到 0..1
    float h = clamp((v_world_pos.y + 8.0) / 24.0, 0.0, 1.0);
    vec3 ground = mix(albedo_tint.rgb, rock_tint.rgb, h);

    if (debug_mode > 0.5) {
        // 调试：R=UV.x, G=世界高度映射, B=UV.y
        float hdbg = clamp((v_world_pos.y + 8.0) / 24.0, 0.0, 1.0);
        ALBEDO = vec3(UV.x, hdbg, UV.y);
    } else {
        ALBEDO = mix(fog_color.rgb, ground, vis);
    }
    TOON_RAMP = smoothstep(-0.025, 0.025, dot(NORMAL, MAIN_LIGHT_DIRECTION));
}
