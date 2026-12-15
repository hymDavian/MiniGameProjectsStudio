/**
 * 工厂：生成 installSdkRuntime()，挂到 window.__PM_SDK_REQUIRE__。
 * @param {{ iaaKey: string, iapKey: string, onIaa: () => object | null, onIap: () => object | null }} spec
 */
export function createSdkRuntimeInstaller(spec) {
  function requireRuntime(key) {
    if (key === spec.iaaKey) return spec.onIaa();
    if (key === spec.iapKey) return spec.onIap();
    return null;
  }
  return function installSdkRuntime() {
    if (typeof window === 'undefined') return;
    if (typeof window.__PM_SDK_REQUIRE__ === 'function') return;
    window.__PM_SDK_REQUIRE__ = requireRuntime;
  };
}