# HOLD: mobile-profile type, not mobile hardware

**Decision: do not promote the embedded-console candidate as a frame-time optimization.** Four fresh-process pairs on the same official Chrome 151 / SwiftShader canvas measured zero common exact stationary workload intervals (0 of 748 pooled intervals). Time of day was pinned in the throwaway A/B fixture only. Every run had the same measured daylight, native spawn, joystick direction, 863×360 CSS viewport, DPR 2.625 and 2265×672 actual game framebuffer. All eight native touch traces moved along +Z; median endpoint difference was 0.258 nodes. None of this is a physical-phone measurement or a deployment.

| Median of per-run values, A → B | Baseline | Candidate |
|---|---:|---:|
| Hidden console DOM RAF callbacks, 12 s stationary | 52 | 0 |
| Hidden console DOM RAF callbacks, 5 s motion hold | 76 | 0 |
| Stationary unpaired GL submit P50 / P95, ms | 102.8 / 252.1 | 112.3 / 267.3 |
| Moving unpaired GL submit P50 / P95, ms | 55.3 / 670.0 | 64.0 / 644.7 |
| Browser-tree PSS before / after, MiB | 1130.0 / 1071.3 | 1127.1 / 1075.9 |
| JS-observed shared WASM linear memory, MiB | 1920 | 1920 |

The DOM callback count measures work actually removed, not battery life or FPS. The raw submission metrics are descriptive only, not proof for or against a production speedup. Exact geometry/workload coverage was inadequate; do not loosen the frozen gate or publish a frame-time or memory gain. At the first pair's most frequent stationary sample both arms had 224 draws but 1,277,802 vs 1,277,526 submitted vertices/indices. Independent cloud mesh randomness is a hypothesis here, not a conclusion. Note that 5 s is the hold *after* all touch ramp acknowledgements; varying browser input backpressure changes the total time under touch.

Recompute: `python tests/mobile-perf/score.py tests/mobile-perf/results/2026-12-11` and compare to `result.json`. Check the input release tree with `sha256sum -c inputs.sha256` from that tree (pass the actual path to the checksum file). Each row retains all native frame timestamps, counts, actual position events and sampled process memory. All 8 rows have no page errors. This diagnostic feature branch has no runtime source changes.

The subsequent `program-protocol.json` is a separate optional diagnostic. Its cloud vertex and fragment signatures were found only in the official base pack's `cloud_shader` source (SHA-256 6f316a241f1749d06fdf0182a9fc64a77d9d91d37522ad1dbb7563d7d53c1c5b and 1cbc6c72bbd816a1b59df99417269517f50b85d961309ebdb1da0e111f7977c1). No per-program runs were launched before the project priority changed. The mismatch's cause therefore remains unconfirmed. The optional probe is not a ninth scored run and does not change this HOLD.
