// JSON placed inside a <script> element must not contain a raw "<": "</script" or "<!--" would end or change the element.
/** @param {unknown} value @returns {string} */
export const embedJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
