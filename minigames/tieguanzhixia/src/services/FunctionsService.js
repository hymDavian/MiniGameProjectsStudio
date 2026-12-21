// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("fb98ebe35e0c051a482ab3277cd75fddb0af3838ecea81a401587bb67a354bec");
export const FunctionError = runtime["FunctionError"];
export const FunctionsService = runtime["FunctionsService"];
export const createFunctionsService = runtime["createFunctionsService"];
export const getFunctionsService = runtime["getFunctionsService"];
