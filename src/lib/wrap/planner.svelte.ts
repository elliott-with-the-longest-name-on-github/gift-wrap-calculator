import type { Gift } from './pieces';
import { makePlan, type Plan, type Settings } from './plan';
import type { PlanRequest } from './plan.worker';
import PlanWorker from './plan.worker?worker';

// The optimizer can take a few hundred milliseconds on a phone, so it runs in a
// worker and only for the latest input once typing pauses.
export class Planner {
	plan = $state<Plan | null>(null);
	ready = $state(false);
	#worker: Worker | undefined;
	#latest = 0;

	request(gifts: Gift[], settings: Settings) {
		const id = ++this.#latest;
		const message: PlanRequest = { id, gifts, settings };
		if (typeof Worker === 'undefined') {
			this.#apply(id, makePlan(gifts, settings));
			return;
		}
		this.#worker ??= this.#start();
		this.#worker.postMessage(message);
	}

	destroy() {
		this.#worker?.terminate();
		this.#worker = undefined;
	}

	#start() {
		const worker = new PlanWorker();
		worker.onmessage = (event: MessageEvent<{ id: number; plan: Plan | null }>) =>
			this.#apply(event.data.id, event.data.plan);
		return worker;
	}

	#apply(id: number, plan: Plan | null) {
		if (id !== this.#latest) return;
		this.plan = plan;
		this.ready = true;
	}
}
