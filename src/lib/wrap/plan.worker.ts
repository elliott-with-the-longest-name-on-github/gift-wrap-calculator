import type { Gift } from './pieces';
import { makePlan, type Settings } from './plan';

export interface PlanRequest {
	id: number;
	gifts: Gift[];
	settings: Settings;
}

self.onmessage = (event: MessageEvent<PlanRequest>) => {
	const { id, gifts, settings } = event.data;
	self.postMessage({ id, plan: makePlan(gifts, settings) });
};
