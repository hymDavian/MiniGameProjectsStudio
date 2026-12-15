// SDK core is loaded by the pinned script in index.html.
const load = window.__PM_SDK_REQUIRE__;
if (!load) throw new Error('SDK_RUNTIME_NOT_LOADED');
const runtime = load("713bb91e0f9f0b145509d4b3a47cfbeec6765b87f6d7363045903dd420111c3f");
export const CloudSaveException = runtime["CloudSaveException"];
export const CloudSaveRateLimitedException = runtime["CloudSaveRateLimitedException"];
export const CloudSaveValidationException = runtime["CloudSaveValidationException"];
export const DefaultReadAccessClassOptions = runtime["DefaultReadAccessClassOptions"];
export const DefaultWriteAccessClassOptions = runtime["DefaultWriteAccessClassOptions"];
export const DeleteAllOptions = runtime["DeleteAllOptions"];
export const DeleteOptions = runtime["DeleteOptions"];
export const ListAllKeysOptions = runtime["ListAllKeysOptions"];
export const LoadOptions = runtime["LoadOptions"];
export const ProtectedReadAccessClassOptions = runtime["ProtectedReadAccessClassOptions"];
export const PublicReadAccessClassOptions = runtime["PublicReadAccessClassOptions"];
export const PublicWriteAccessClassOptions = runtime["PublicWriteAccessClassOptions"];
export const SaveItem = runtime["SaveItem"];
export const SaveOptions = runtime["SaveOptions"];
export const createCloudSaveService = runtime["createCloudSaveService"];
