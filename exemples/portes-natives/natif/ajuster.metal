#include <metal_stdlib>
using namespace metal;

kernel void principal(device const float *p [[buffer(0)]],
                      device const float *b0 [[buffer(1)]],
                      device float *sortie [[buffer(2)]],
                      uint i [[thread_position_in_grid]]) {
    if (i < uint(p[0])) {
        sortie[i] = b0[i] * p[2];
    }
}
