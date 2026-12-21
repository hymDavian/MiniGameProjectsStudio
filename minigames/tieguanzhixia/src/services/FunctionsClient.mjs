// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("2e0ebf2897e81ddf6f587901be7d45c6998a94e89e7ce2cc67195c6ee1d06383");
export const FunctionError = runtime["FunctionError"];
export const createFunctionsService = runtime["createFunctionsService"];
