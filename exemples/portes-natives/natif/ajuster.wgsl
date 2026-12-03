@group(0) @binding(0) var<storage, read> p: array<f32>;
@group(0) @binding(1) var<storage, read_write> b0: array<f32>;
@group(0) @binding(2) var<storage, read_write> sortie: array<f32>;

@compute @workgroup_size(64)
fn principal(@builtin(global_invocation_id) id: vec3<u32>) {
    let i = id.x + id.y * 4194240u;
    if (i < u32(p[0])) {
        sortie[i] = b0[i] * p[2];
    }
}
