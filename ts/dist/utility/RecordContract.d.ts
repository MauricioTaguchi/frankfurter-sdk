import type { Context } from '../types';
type Row = Record<string, unknown>;
export declare function validRateDates({ date, from, to }: Row): boolean;
export declare function acceptsRecord(ctx: Context): (row: unknown) => boolean;
export {};
