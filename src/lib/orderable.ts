import type { Product } from './products';

/** One rule for the buy button and the Worker: listed, and either sample-approved or opened for made-to-order sales. */
export const canOrder = (p: Product) => !!p.listed && (!!p.productionReady || (p.type === 'made-to-order' && !!p.acceptMadeToOrder));
