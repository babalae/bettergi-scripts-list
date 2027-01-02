export interface Fraction { n: bigint; d: bigint }

function gcd(a: bigint, b: bigint): bigint {
    while (b !== 0n) [a, b] = [b, a % b];
    return a < 0n ? -a : a;
}

export function frac(n: bigint | number, d: bigint | number = 1n): Fraction {
    let num = BigInt(n);
    let den = BigInt(d);
    if (den === 0n) throw new Error('分母为零');
    if (den < 0n) { num = -num; den = -den; }
    const g = gcd(num, den) || 1n;
    return { n: num / g, d: den / g };
}

export const add = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.n, a.d * b.d);
export const div = (a: Fraction, b: Fraction): Fraction => frac(a.n * b.d, a.d * b.n);
export function cmp(a: Fraction, b: Fraction): number {
    const value = a.n * b.d - b.n * a.d;
    return value < 0n ? -1 : value > 0n ? 1 : 0;
}
export const fractionText = (a: Fraction): string => a.d === 1n ? String(a.n) : `${a.n}/${a.d}`;
export function parseFraction(value: string): Fraction {
    if (value.includes('/')) {
        const [n, d] = value.split('/');
        return frac(BigInt(n), BigInt(d));
    }
    return frac(BigInt(value));
}
export function fractionFromNumber(value: number): Fraction {
    if (!Number.isFinite(value)) throw new Error(`非法数值 ${value}`);
    const raw = String(value);
    if (raw.includes('e-')) {
        const [m, e] = raw.split('e-');
        return frac(BigInt(m), 10n ** BigInt(e));
    }
    const dot = raw.indexOf('.');
    if (dot < 0) return frac(BigInt(raw));
    return frac(BigInt(raw.replace('.', '')), 10n ** BigInt(raw.length - dot - 1));
}

export function fractionToNumber(a: Fraction): number {
    return Number(a.n) / Number(a.d);
}
