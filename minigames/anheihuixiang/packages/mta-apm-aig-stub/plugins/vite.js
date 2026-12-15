/** No-op: release APM injection runs in 233 workshop / official CI. */
export function gameApmReleasePlugin() {
  return { name: "mta-apm-aig-stub" };
}