shader_type spatial;
render_mode shading_model_toon, outline, cull_back;

uniform vec4 toon_tint : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform vec3 toon_shadow_hsv = vec3(0.0, 0.5, 0.7);
uniform vec4 toon_rim_color = vec4(1.0, 1.0, 1.0, 6.0);

void fragment() {
    ALBEDO = toon_tint.rgb;
    TOON_RAMP = smoothstep(-0.025, 0.025, dot(NORMAL, MAIN_LIGHT_DIRECTION));
}
