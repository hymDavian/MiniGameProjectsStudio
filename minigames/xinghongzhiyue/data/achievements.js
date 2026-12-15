/**
 * 成就与徽章 —— 薄壳。
 * 真源：data/achievements.json（物编「成就」页签）。
 * 这里只做改名导出，禁止再往这里写内容，否则会和物编漂移。
 */
import { achievements as A } from './gameData.js';

export const BADGES = A.badges || {};
export const ACHIEVEMENTS = A.achievements || {};
export const ACHIEVEMENT_LIST = Object.values(ACHIEVEMENTS);