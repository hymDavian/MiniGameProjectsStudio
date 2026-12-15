/**
 * GuideKit —— 事件门控的新手引导（替代"9 页一口气翻完的文字卡"）。
 *
 * 老做法：进游戏弹 9 条说明，玩家点"下一条"点完，什么也没记住。
 * 新做法：一次只出一条，**玩家真的做了那个动作才推进**；没做就一直等他做，
 * 但允许手动"下一条"和"跳过整段"，不会卡死。
 *
 * 这里是纯状态机（不碰 DOM），客户端只负责把 step 渲染到 #coach 面板、
 * 在实际动作发生时调 notify('moved' | 'attacked' | ...)。
 */

/** 步骤定义的唯一来源。signal 是该步的达成信号；hot 是要高亮的元素选择器 */
export const GUIDE_STEPS = [
  {
    id: 'move',
    title: '先走两步',
    text: '左下摇杆推一下，或直接点地面。英雄会自己寻路。',
    signal: 'moved',
    hot: '#stick-zone',
  },
  {
    id: 'attack',
    title: '打一只怪',
    text: '点敌人（或按「攻」），英雄会追上去平A。再点一次地面能取消追击。',
    signal: 'attacked',
    hot: '#btn-atk',
  },
  {
    id: 'skill',
    title: '放个技能',
    text: '右下四个键是技能。灰的是没学，升级后点亮；点住不放可以看范围再松手。',
    signal: 'skill',
    hot: '#combat',
  },
  {
    id: 'loot',
    title: '捡东西',
    text: '走过掉落物自动拾取，宝箱要站上去开。背包是队伍共用的。',
    signal: 'loot',
    hot: '#btn-bag',
  },
  {
    id: 'quest',
    title: '跟着任务走',
    text: '右侧是本章目标，小地图黄框是任务点。跟着金色光柱走不会迷路。',
    signal: 'map',
    hot: '#minimap-btn',
  },
];

export const GUIDE_VERSION_KEY = 'scarlet-oath-guide-v2';

export class GuideKit {
  /**
   * @param {object} opts
   * @param {Array} opts.steps 默认 GUIDE_STEPS
   * @param {(step, index) => void} opts.onStep
   * @param {() => void} opts.onFinish
   * @param {{get:Function,set:Function}} opts.storage 可选持久化
   */
  constructor(opts = {}) {
    this.steps = opts.steps || GUIDE_STEPS;
    this.onStep = opts.onStep || (() => {});
    this.onFinish = opts.onFinish || (() => {});
    this.storage = opts.storage || null;
    this.index = 0;
    this.active = false;
    this.completed = false;
    this.doneIds = [];
  }

  /** 已看过就不再自动弹（本次会话内也记住，storage 不可用时仍不重复弹） */
  seen() {
    if (this.completed) return true;
    if (!this.storage) return this.completed;
    try {
      const raw = this.storage.get(GUIDE_VERSION_KEY, null);
      return !!(raw && raw.done);
    } catch {
      return this.completed;
    }
  }

  persist() {
    if (!this.storage) return;
    try {
      this.storage.set(GUIDE_VERSION_KEY, { done: this.completed, at: this.index, seen: this.doneIds.slice() });
    } catch {}
  }

  /** 开始引导；force=true 时无视"已看过"（设置里"重看操作说明"用） */
  start(force = false) {
    if (!force && this.seen()) return false;
    if (!this.steps.length) return false;
    this.active = true;
    this.completed = false;
    this.index = 0;
    this.emit();
    return true;
  }

  get current() {
    return this.steps[this.index] || null;
  }

  emit() {
    const step = this.current;
    if (!step) {
      this.finish();
      return;
    }
    this.onStep(step, this.index, this.steps.length);
  }

  /** 收到游戏动作信号：只认当前步的 signal，其余忽略 */
  notify(signal, payload = {}) {
    if (!this.active) return false;
    const step = this.current;
    if (!step) return false;
    if (step.signal !== signal) return false;
    void payload;
    this.advance();
    return true;
  }

  advance() {
    const step = this.current;
    if (step) this.doneIds.push(step.id);
    this.index += 1;
    if (this.index >= this.steps.length) this.finish();
    else this.emit();
  }

  /** 手动下一步（玩家不想做也能过） */
  next() {
    if (!this.active) return;
    this.advance();
  }

  skip() {
    this.active = false;
    this.completed = true;
    this.persist();
    this.onFinish();
  }

  finish() {
    this.active = false;
    this.completed = true;
    this.persist();
    this.onFinish();
  }

  reset() {
    this.index = 0;
    this.completed = false;
    this.doneIds = [];
    this.persist();
  }

  progress() {
    return {
      index: this.index,
      total: this.steps.length,
      active: this.active,
      completed: this.completed,
      doneIds: this.doneIds.slice(),
    };
  }
}