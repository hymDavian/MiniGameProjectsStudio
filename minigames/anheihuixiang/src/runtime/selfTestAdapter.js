const SAFE_CAPABILITY_NAME = /^[a-z][a-z0-9_.-]{0,63}$/;
function normalizeCapabilityName(rawName) {
    const name = rawName.trim().toLowerCase();
    if (!SAFE_CAPABILITY_NAME.test(name))
        throw new Error('invalid_self_test_capability_name');
    return name;
}
function normalizeCapabilityRecord(record) {
    const normalized = {};
    for (const [rawName, value] of Object.entries(record)) {
        const name = normalizeCapabilityName(rawName);
        if (Object.prototype.hasOwnProperty.call(normalized, name)) {
            throw new Error('duplicate_self_test_capability_name');
        }
        normalized[name] = value;
    }
    return normalized;
}
/**
 * Register a closed-world Adapter only when the authenticated preview bridge
 * is present. Vite removes the call from release builds through
 * window.__PM_SELF_TEST_ENABLED__.
 */
export function registerPreviewSelfTestAdapter(options) {
    const bridge = window.__pmGameSelfTest;
    if (!bridge)
        return false;
    const actions = normalizeCapabilityRecord(options.actions ?? {});
    const observations = normalizeCapabilityRecord(options.observations ?? {});
    const fixtures = normalizeCapabilityRecord(options.fixtures ?? {});
    const events = (options.events ?? []).map(normalizeCapabilityName);
    const targets = normalizeCapabilityRecord(options.targets ?? {});
    bridge.register({
        version: options.version ?? '1',
        source_sha: options.sourceSha ?? '',
        capabilities: {
            actions: Object.keys(actions).map((name) => ({ name, side_effect: 'none' })),
            observations: Object.keys(observations),
            fixtures: Object.keys(fixtures),
            events,
            targets,
        },
        async act({ name, arguments: args }) {
            const action = actions[name];
            if (!action)
                throw new Error('action_not_declared');
            return await action(args ?? {});
        },
        async prepare({ fixture }) {
            const handler = fixtures[fixture];
            if (!handler)
                throw new Error('fixture_not_declared');
            return await handler();
        },
        async observe({ keys }) {
            const result = {};
            for (const key of keys) {
                const observation = observations[key];
                if (!observation)
                    throw new Error('observation_not_declared');
                result[key] = await observation();
            }
            return result;
        },
    });
    return true;
}
export function emitPreviewSelfTestEvent(name, payload) {
    return window.__pmGameSelfTest?.emit(name, payload) ?? false;
}
