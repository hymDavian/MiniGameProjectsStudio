let read = null;
export function bindIronCrownStatus(reader) {
    read = reader;
    return () => { if (read === reader) read = null; };
}
export function getIronCrownStatus() {
    return read ? read() : { ready: false, phase: 'loading' };
}
