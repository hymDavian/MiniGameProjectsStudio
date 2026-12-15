/**
 * game.json 补丁层（Vite alias）。默认透传 boot 注入的配置；
 * 按游戏改广告开关、渠道字段时只改本文件，勿改 Junction 里的业务 src。
 */
const raw = (typeof window !== 'undefined' && window.__PM_PROJECT_CONFIGS__
  && window.__PM_PROJECT_CONFIGS__['src/config/game.json']) || {};

export default { ...raw };