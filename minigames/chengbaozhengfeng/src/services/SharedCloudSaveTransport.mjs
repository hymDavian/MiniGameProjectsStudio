// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("f17e858eae9fe10db93811d61039a99996a9b9c4131c33ca235f9f2006bf5faa");
export const createSharedCloudSaveTransport = runtime["createSharedCloudSaveTransport"];
