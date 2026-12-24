/** Reject common UTF-8 decoding corruption, replacement characters and invalid surrogates. */
export function assertTextIntegrity(text:string):void {
 if (/[\uFFFD\uFFFE\uFFFF]|\u00c3[\u0080-\u00bf]|\u00c2[\u0080-\u00bf]|\u00e2[\u0080-\u00bf\u2018\u2019\u20ac]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(text)) throw Error('Invalid or corrupted text encoding');
}
