/**
 * 皮肤注册表：按世界 skinId 取皮肤实例；缺失回退默认皮肤。
 * 新增世界只需在此登记对应 Skin 包，不改引擎与通用骨架。
 */
import { DefaultSkin } from "./default/default-skin.js";
import { BakerySkin } from "./bakery/bakery-skin.js";
import { NeonSkin } from "./neon/neon-skin.js";
import { DaoSkin } from "./dao/dao-skin.js";

const SKINS = {
  [DefaultSkin.id]: DefaultSkin,
  [BakerySkin.id]: BakerySkin,
  [NeonSkin.id]: NeonSkin,
  [DaoSkin.id]: DaoSkin,
};

export function getSkin(world) {
  const SkinClass = SKINS[world?.skinId] || DefaultSkin;
  return new SkinClass();
}

export { DefaultSkin, BakerySkin, NeonSkin, DaoSkin };
