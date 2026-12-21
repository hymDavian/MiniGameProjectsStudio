/**
 * 与 assetRegistry 相同入口，便于按规范文档路径引用。
 */
export { registerAsset, getAsset, clearAssets, markAssetUsed, listUsedAssets, listRegisteredAssets, } from "./assetRegistry.js";
export { manifestPathToUrl, publicAsset } from "../ui/publicAsset.js";
export { injectPublicImage, injectPublicSvg, inferPublicImageKind, } from "../ui/injectPublicImage.js";
export { assetsReady, assetUrl, renderAssetInto, markAssetsReady, } from "./renderAsset.js";
