const SERVER = '';

export const native = !!window.Capacitor?.isNativePlatform?.();
export const server = SERVER || (native ? '' : location.origin);
