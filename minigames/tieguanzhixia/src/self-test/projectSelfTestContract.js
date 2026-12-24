import { registerPreviewSelfTestAdapter, } from "../runtime/selfTestAdapter.js";
import { getIronCrownStatus } from '../runtime/ironCrownStatus.js';
import { validateRegistry, listFactions } from '../config/factions/registry.js';
const NON_FATAL_CONTRACT_ERRORS = new Set([
    'invalid_self_test_capability_name',
    'duplicate_self_test_capability_name',
]);
/**
 * Project-owned preview test contract.
 *
 * Keep the platform bridge in runtime/selfTestAdapter.js unchanged. As each
 * gameplay slice is implemented, extend this file with adapters over public
 * game state, real input ports and stable UI targets. Do not duplicate the
 * game state machine or add test-only success paths here.
 */
export function createProjectSelfTestContract() {
    return {
        observations: {
            'app.ready': () => ({ ready: getIronCrownStatus().ready === true }),
            'faction.registry': () => {
                const report = validateRegistry();
                return {
                    factionCount: report.factionCount,
                    ok: report.ok,
                    issues: report.issues,
                    // 配置缺口（如缺少可选槽位/默认表）不阻断运行，但必须暴露给自检，不能静默忽略。
                    warnings: report.warnings || [],
                    warningCount: (report.warnings || []).length,
                    factions: listFactions().map(f => ({ id: f.id, name: f.name, playable: f.playable, locked: f.locked })),
                };
            },
            'drill.state': () => getIronCrownStatus(),
            'map.camera': () => getIronCrownStatus().camera || null,
            'campaign.state': () => getIronCrownStatus().campaign || null,
            'test.fixture': () => getIronCrownStatus().fixture || null,
            'random.state': () => getIronCrownStatus().random || null,
            'combat.state': () => {
                const status = getIronCrownStatus(), combat = status.combat || {};
                const hero = status.hero || {}, cooldowns = status.cooldowns || [];
                return {
                    phase: status.phase, health: hero.health, down: hero.down,
                    heroX: hero.x, heroY: hero.y, respawnRemaining: hero.respawnRemaining,
                    recallRemaining: hero.recallRemaining, stanceRemaining: hero.stanceRemaining || 0,
                    skill2Kind: hero.skill2Kind || '', skill2Name: hero.skill2Name || '',
                    skill3Kind: hero.skill3Kind || '', skill3Name: hero.skill3Name || '',
                    kills: combat.kills, goalKills: combat.goalKills, normalHits: combat.normalHits,
                    shieldHits: combat.shieldHits, damageDealt: combat.damageDealt,
                    damageTaken: combat.damageTaken, deaths: combat.deaths, revives: combat.revives,
                    recalls: combat.recalls, enemyCount: status.enemyCount,
                    aliveEnemies: status.aliveEnemies, enemyHealthTotal: status.enemyHealthTotal,
                    shieldCooldown: cooldowns[0], skill2Cooldown: cooldowns[1], skill3Cooldown: cooldowns[2] || 0, recallCooldown: status.recallCooldown || 0,
                    skill2Hits: status.skill2Hits || 0, skill2Healed: status.skill2Healed || 0, skill3Hits: status.skill3Hits || 0, skill3Healed: status.skill3Healed || 0,
                    complete: status.complete,
                };
            },
            'scene.integration': () => {
                const status = getIronCrownStatus();
                const visible = selector => Array.from(document.querySelectorAll(selector)).filter(el => {
                    const rect = el.getBoundingClientRect();
                    const style = getComputedStyle(el);
                    return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
                }).length;
                const codeCanvasRoots = visible('#iron-crown-world canvas');
                const scene = status.scene;
                return {
                    runtimeSceneId: scene ? scene.source.sceneId : null,
                    runtimeSceneRevision: scene ? scene.source.sceneRevision : null,
                    runtimeNodeCount: scene ? scene.source.nodeCount : null,
                    consumerSceneId: scene ? scene.consumer.sceneId : null,
                    consumerSceneRevision: scene ? scene.consumer.sceneRevision : null,
                    consumerNodeCount: scene ? scene.consumer.nodeCount : null,
                    handoffComplete: scene ? scene.handoffComplete : false,
                    previewPlaceholderVisibleCount: visible('[data-pm-preview-placeholder]'),
                    codeVisibleRootCount: visible('#iron-crown-world'),
                    visiblePresentationRootCount: visible('canvas:not(#map-mini):not([data-asset-preview])'),
                    sceneRuntimeVisibleRootCount: Math.max(0, visible('canvas:not(#map-mini):not([data-asset-preview])') - codeCanvasRoots),
                    visiblePrimaryActionCount: visible('#drill-start'),
                    viewportWidth: innerWidth,
                    viewportHeight: innerHeight,
                    manifestLandscape: scene ? scene.source.manifestLandscape : null,
                };
            },
        },
        targets: {
            'app.root': '#app',
            'drill.start': '#drill-start',
            'drill.stick': '#drill-stick',
            'drill.pause': '#drill-pause',
            'drill.resume': '#drill-resume',
            'drill.return': '#drill-return',
            'drill.shield': '#drill-shield',
            'interact.button': '#drill-interact',
            'interact.dialog': '#interact-equip',
            'interact.yes': '#interact-equip-yes',
            'interact.no': '#interact-equip-no',
            'campaign.open': '#campaign-open',
            'test.fixture_open': '#test-fixture-open',
            'campaign.begin': '#campaign-begin',
            'campaign.hud': '#campaign-hud',
            'campaign.dispatch_outer': '#campaign-dispatch-outer',
            'campaign.dispatch_note': '#campaign-dispatch-note',
            'campaign.mix_shield_high': '#campaign-mix-shield-3',
            'campaign.mix_shield_stop': '#campaign-mix-shield-0',
            'campaign.mix_archer_high': '#campaign-mix-archer-3',
            'campaign.mix_archer_stop': '#campaign-mix-archer-0',
            'campaign.training': '#campaign-training',
            'campaign.roles': '#campaign-roles',
            'campaign.eta': '#campaign-eta',
            'campaign.recent': '#campaign-recent',
            'campaign.coach': '#campaign-coach',
            'campaign.coach_step': '#campaign-coach-step',
            'campaign.coach_text': '#campaign-coach-text',
            'campaign.coach_skip': '#campaign-coach-skip',
            'campaign.hub_build': '#campaign-hub-build',
            'campaign.build_tower': '#campaign-build',
            'campaign.facilities': '#campaign-facilities',
            'campaign.facility_market': '[data-facility-action="market-buy"]',
            'campaign.facility_merc': '[data-facility-action="merc-hire"]',
            'campaign.vault': '#campaign-vault',
            'campaign.vault_pop': '#campaign-vault-pop',
            'campaign.vault_slider': '#campaign-vault-slider',
            'campaign.vault_ratio_20': 'button[data-vault-ratio="20"]',
            'campaign.vault_ratio_0': 'button[data-vault-ratio="0"]',
            'campaign.vault_reserve_tab': 'button[data-vault-tab="reserve"]',
            'campaign.reserve_gold': '#campaign-reserve-value-gold',
            'campaign.reserve_wood': '#campaign-reserve-value-wood',
            'campaign.reserve_pause': '#campaign-reserve-pause',
            'campaign.context_tip': '#campaign-context-tip',
            'campaign.context_tip_close': '#campaign-context-close',
            'campaign.point_build_bar': '[data-point-build-bar]',
            'campaign.mine_state': '#campaign-mine-state',
            'campaign.scout': '#campaign-scout',
            'campaign.growth': '#campaign-growth',
            'campaign.develop': '#campaign-develop',
            'campaign.plan_military': '#campaign-plan-military',
            'campaign.plan_economy': '#campaign-plan-economy',
            'campaign.plan_defense': '#campaign-plan-defense',
            'campaign.plan_balanced': '#campaign-plan-balanced',
            'campaign.rush': '#campaign-rush',
            'drill.skill2': '#drill-skill2',
            'drill.skill3': '#drill-skill3',
            'drill.recall': '#drill-recall',
            'campaign.recall': '#cc-recall-btn',
            'campaign.mix_shield': '#cc-unit-card-shield',
            'campaign.tech_tree': '#campaign-tech-tree',
            'combat.health': '#hero-health',
            'combat.progress': '#drill-progress',
            'combat.hero_state': '#hero-state',
            'map.zoom': '#map-zoom',
            'map.follow': '#drill-heading',
            'map.camera_follow': '#campaign-camera-follow',
            'map.mini': '#map-mini',
            'map.world': '#iron-crown-world canvas',
            'random.open': '#random-open',
            'random.hall': '#random-hall',
            'random.begin': '#random-begin',
            'random.enemies_2': '#random-enemies-2',
            'random.allies_1': '#random-allies-1',
            'random.hud': '#campaign-hud',
            'random.supply': '#campaign-res',
            'random.dock_order': '[data-hud-tab="order"]',
            'random.dock_military': '[data-hud-tab="military"]',
            'random.dock_intel': '[data-hud-tab="intel"]',
            'random.hub_army': '[data-hub-card="army"]',
            'random.hub_field': '[data-hub-card="field"]',
            'random.hub_ledger': '[data-hub-card="ledger"]',
            'random.hub_facilities': '[data-hub-card="facilities"]',
            'random.command_target': '#campaign-command-target',
            'random.command_state': '#campaign-command-state',
            'random.command_follow': '#campaign-command-follow',
            'random.command_attack': '#campaign-command-attack',
            'random.command_defend': '#campaign-command-defend',
            'random.command_regroup': '#campaign-command-regroup',
            'random.quota_slider': '#campaign-quota-slider',
            'random.mix_shield_high': '#campaign-mix-shield-3',
            'random.mix_archer_high': '#campaign-mix-archer-3',
            'random.recruit_shield': '#campaign-recruit-shield',
            'random.recruit_archer': '#campaign-recruit-archer',
            'random.recruit_rider': '#campaign-recruit-rider',
            'random.recruit_wader': '#campaign-recruit-wader',
            'random.recruit_medic': '#campaign-recruit-medic',
            'random.recruit_flyer': '#campaign-recruit-flyer',
            'random.mix_medic_high': '#campaign-mix-medic-3',
            'random.mix_flyer_high': '#campaign-mix-flyer-3',
            'random.mix_rider_high': '#campaign-mix-rider-3',
            'random.mix_wader_high': '#campaign-mix-wader-3',
            'random.wave': '#campaign-wave-status',
            'random.cancel_train': '#campaign-cancel-train',
            'random.build_tower': '#campaign-hub-build',
            'random.build_tower_army': '#campaign-build',
            'random.king_order': '#campaign-order',
            'random.training': '#campaign-training',
            'random.feedback': '#campaign-feedback',
            'random.result': '#random-result',
            'random.again': '#random-again',
            'random.return': '#random-return',
        },
    };
}
export function registerProjectSelfTestContract() {
    try {
        return registerPreviewSelfTestAdapter(createProjectSelfTestContract());
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!NON_FATAL_CONTRACT_ERRORS.has(message))
            throw error;
        console.warn(`[PM-SelfTest] project contract ignored: ${message}`);
        return false;
    }
}
