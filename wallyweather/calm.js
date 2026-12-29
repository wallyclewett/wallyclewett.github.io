// Whether to hold everything still: because the device asks for less movement, or you turned it off in Options.
const asked = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = { get matches() { return asked.matches || document.documentElement.dataset.move === 'off'; } };
