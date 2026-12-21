// Shared read-only observation handle. Business writes remain in launch/controller.
export const launchState = { ready:false, assets:null, controller:null, entered:false, error:'' };
export function getEmberState() { return launchState; }
