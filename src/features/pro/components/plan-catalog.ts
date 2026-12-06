import { PlanCatalog } from '../models/plan';

/** One catalog for the app, so a plan is the same object on every render. */
export const planCatalog = new PlanCatalog();
