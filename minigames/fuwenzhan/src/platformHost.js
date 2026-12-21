import { createMemoryHost } from '../vendor/platform/hosts.js';

// 233 工具链装进本目录、并读完 .233-agent/233-skill.md 之后，
// 把这里换成 createLeyuanHost，绑定该项目自己的 SDK。
export const host = createMemoryHost({ id: '233', iap: true });
